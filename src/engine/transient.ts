import { compileNetlist, type TopologyNetlist } from '../compiler/netlist';
import { getDefinition, validateParameters } from '../domain/catalog';
import { electricalKey } from '../domain/document';
import type { CircuitDocument } from '../domain/types';
import { createAssembly } from './assembly';
import { finite, NumericalError, solveLinear } from './linear';
import { DC_MODELS } from './models';
import { DIODE_KINDS, diodeEquation, diodeIV, diodeParameters } from './nonlinear';
import { ADVANCED_KINDS, NONLINEAR_ADVANCED, advancedEvaluation, advancedEquation, primaryTerminals, stampAdvanced, voltagePaths } from './advanced';
import { nextSourceEvent, sourceValue } from './waveforms';
import { nextRelayState } from './relay';
import type { DCResult, DCTrace, DCUnknown, NetlistElement, StampContext } from './types';
import type { AlgebraicTrace, DAESystem, FailedAlgebraicTrace, NewtonIterationTrace, TransientAsyncOptions, TransientResult, TransientSettings, TransientStepTrace } from './transient-types';

export const DEFAULT_TRANSIENT_SETTINGS: Readonly<TransientSettings> = Object.freeze({ startTime: 0, endTime: .02, timeStep: .0001, method: 'backward-euler', initialization: 'operating-point', maxIterations: 80, absoluteVoltage: 1e-8, absoluteCurrent: 1e-10, relative: 1e-7, traceEvery: 100, maxTraceSteps: 8 });
export const TRANSIENT_LIMITS = Object.freeze({ unknowns: 128, samples: 20001, seriesCells: 2_000_000, traceCells: 2_000_000, traceSteps: 32, iterationLogs: 16 });
type Stage = 'operating-point' | 'user' | 'step';
interface History { voltage: number; current: number }
interface Layout {
  netlist: TopologyNetlist; elements: NetlistElement[]; unknowns: DCUnknown[];
  nodeIndex: (node: string) => number | null; branchIndex: (id: string) => number;
  diodes: NetlistElement[]; nonlinear: NetlistElement[]; relayStates: Map<string, boolean>;
}
class TransientError extends Error { constructor(public readonly code: string, message: string, public details?: FailedAlgebraicTrace) { super(message); } }
const fail = (code: string, message: string): never => { throw new TransientError(code, message); };
const checkCancellation = (signal?: AbortSignal) => { if (signal?.aborted) fail('cancelled', 'Simülasyon kullanıcı tarafından durduruldu. Yalnız kabul edilmiş örnekler korunur.'); };
const terminalNodes = primaryTerminals;
const isCapacitor = (e: NetlistElement) => e.kind === 'capacitor' || e.kind === 'polarized-capacitor';
const isVoltage = (e: NetlistElement) => e.kind === 'dc-source' || e.kind === 'ac-source';
const isCurrent = (e: NetlistElement) => e.kind === 'current-source' || e.kind === 'ac-current-source';
const isBranch = (e: NetlistElement) => isVoltage(e) || isCapacitor(e) || e.kind === 'inductor' || e.kind === 'relay' || e.kind === 'ammeter' || e.kind === 'transformer' || (e.kind === 'switch' && e.parameters.closed === 1);

function settingsFor(document: CircuitDocument, overrides?: Partial<TransientSettings>): TransientSettings {
  const source = { ...DEFAULT_TRANSIENT_SETTINGS, ...(document?.analysisSettings?.type === 'transient' ? document.analysisSettings : {}), ...overrides };
  return Object.fromEntries(Object.keys(DEFAULT_TRANSIENT_SETTINGS).map(key => [key, source[key as keyof TransientSettings]])) as unknown as TransientSettings;
}
function validateSettings(s: TransientSettings) {
  for (const key of ['startTime', 'endTime', 'timeStep', 'maxIterations', 'absoluteVoltage', 'absoluteCurrent', 'relative', 'traceEvery', 'maxTraceSteps'] as const) if (!Number.isFinite(s[key])) fail('invalid-settings', `${key}: sonlu sayısal değer gerekir.`);
  if (s.startTime < 0 || s.endTime <= s.startTime || s.timeStep <= 0 || s.startTime + s.timeStep === s.startTime) fail('invalid-time-step', 'Başlangıç ≥0, bitiş > başlangıç ve temsil edilebilir pozitif zaman adımı gerekir.');
  if (!['backward-euler', 'trapezoidal'].includes(s.method) || !['operating-point', 'user'].includes(s.initialization)) fail('invalid-settings', 'Bilinmeyen integrasyon veya başlangıç yöntemi.');
  if (s.absoluteVoltage <= 0 || s.absoluteCurrent <= 0 || s.relative <= 0 || s.relative >= 1) fail('invalid-settings', 'Mutlak toleranslar pozitif; bağıl tolerans 0 ile 1 arasında olmalıdır.');
  if (!Number.isInteger(s.maxIterations) || s.maxIterations < 1 || s.maxIterations > 200 || !Number.isInteger(s.traceEvery) || s.traceEvery < 1 || !Number.isInteger(s.maxTraceSteps) || s.maxTraceSteps < 0 || s.maxTraceSteps > TRANSIENT_LIMITS.traceSteps) fail('invalid-settings', 'İterasyon 1–200, iz aralığı ≥1 ve kayıtlı iz sayısı 0–32 tam sayı olmalıdır.');
  if (Math.ceil((s.endTime - s.startTime) / s.timeStep) + 1 > TRANSIENT_LIMITS.samples) fail('sample-limit', `En fazla ${TRANSIENT_LIMITS.samples} zaman örneği desteklenir; adımı büyütün veya süreyi kısaltın.`);
}
function layoutFor(document: CircuitDocument, compiled?: TopologyNetlist): Layout {
  const netlist = compiled ?? compileNetlist(document);
  const topologyError = netlist.diagnostics.find(d => d.code !== 'model-unavailable');
  if (topologyError) fail(topologyError.code, topologyError.message);
  if (!netlist.referenceNodeId) fail('missing-ground', 'Devrede toprak referansı yok.');
  if (!netlist.elements.length) fail('empty-circuit', 'Çözülecek komponent yok.');
  const supported = new Set([...DC_MODELS.keys(), 'capacitor', 'polarized-capacitor', 'inductor', 'ac-source', 'ac-current-source', ...DIODE_KINDS, ...ADVANCED_KINDS]);
  const elementIds = new Set<string>();
  if (new Set(netlist.nodes.map(n => n.id)).size !== netlist.nodes.length) fail('invalid-netlist', 'Düğüm kimlikleri yineleniyor.');
  const elements = netlist.elements.map(element => {
    if (elementIds.has(element.id)) fail('invalid-netlist', `${element.label}: komponent kimliği yineleniyor.`);
    elementIds.add(element.id);
    if (!supported.has(element.kind) || element.modelId !== `${element.kind}.ideal` || element.modelVersion !== 1) fail('unsupported-component', `${element.label}: ${element.kind} / ${element.modelId} v${element.modelVersion} transient modeli desteklenmiyor.`);
    const definition = getDefinition(element.kind as Parameters<typeof getDefinition>[0]);
    if (Object.keys(element.terminals).length !== definition.pins.length || definition.pins.some(pin => typeof element.terminals[pin.id] !== 'string')) fail('invalid-netlist', `${element.label}: modelin kararlı pin kimlikleriyle terminal eşlemesi uyuşmuyor.`);
    const errors = validateParameters(definition.kind, element.parameters);
    if (errors.length) fail('invalid-parameter', `${element.label}: ${errors.join('; ')}`);
    const parameters = { ...Object.fromEntries(definition.parameters.map(p => [p.key, p.defaultValue])), ...element.parameters };
    if (DIODE_KINDS.has(element.kind)) {
      const p = diodeParameters({ ...element, parameters });
      if (![0, 1].includes(p.model) || p.ron <= 0 || p.Is <= 0 || p.vt <= 0 || p.n <= 0 || p.goff < 0 || !Object.values(p).every(Number.isFinite)) fail('invalid-parameter', `${element.label}: geçersiz diyot model parametresi.`);
    }
    return { ...element, parameters };
  });
  const reference = netlist.referenceNodeId!;
  const unknowns: DCUnknown[] = netlist.nodes.filter(node => node.id !== reference).map((node, index) => ({ index, name: `V(${node.id})`, kind: 'voltage', unit: 'V', nodeId: node.id }));
  const nodeIndices = new Map(unknowns.map(u => [u.nodeId!, u.index])), branchIndices = new Map<string, number>();
  for (const element of elements) if (isBranch(element)) { const index = unknowns.length; branchIndices.set(element.id, index); unknowns.push({ index, name: `I(${element.id})`, kind: 'current', unit: 'A', componentId: element.id }); }
  if (unknowns.length > TRANSIENT_LIMITS.unknowns) fail('size-limit', `Transient yoğun MNA en fazla ${TRANSIENT_LIMITS.unknowns} bilinmeyen destekler.`);
  const nodes = new Set(netlist.nodes.map(n => n.id));
  const adjacency = new Map(netlist.nodes.map(n => [n.id, new Set<string>()]));
  for (const e of elements) {
    const [a, b] = terminalNodes(e);
    if (Object.values(e.terminals).some(node => !nodes.has(node))) fail('invalid-netlist', `${e.label}: geçersiz pin/düğüm eşlemesi.`);
    for (const [pathA, pathB] of voltagePaths(e)) { adjacency.get(pathA)!.add(pathB); adjacency.get(pathB)!.add(pathA); }
  }
  const reached = new Set([reference]), pending = [reference];
  for (let i = 0; i < pending.length; i++) for (const other of adjacency.get(pending[i])!) if (!reached.has(other)) { reached.add(other); pending.push(other); }
  const floating = netlist.nodes.find(n => !reached.has(n.id));
  if (floating) fail('floating-node', `${floating.id}: referansa bağlı olmayan transient alt ağı.`);
  return { netlist, elements, unknowns, relayStates: new Map(elements.filter(e => e.kind === 'relay').map(e => [e.id, e.parameters.initialClosed === 1])), diodes: elements.filter(e => DIODE_KINDS.has(e.kind)), nonlinear: elements.filter(e => DIODE_KINDS.has(e.kind) || NONLINEAR_ADVANCED.has(e.kind)), nodeIndex: node => node === reference ? null : nodeIndices.get(node)!, branchIndex: id => branchIndices.get(id)! };
}
const nodeVoltage = (layout: Layout, x: number[], node: string) => { const i = layout.nodeIndex(node); return i === null ? 0 : x[i]; };
const pinVoltages = (layout: Layout, x: number[], e: NetlistElement): Record<string, number> => Object.fromEntries(Object.entries(e.terminals).map(([pin, node]) => [pin, nodeVoltage(layout, x, node)]));
const voltage = (layout: Layout, x: number[], element: NetlistElement) => { const [a, b] = terminalNodes(element); return finite(nodeVoltage(layout, x, a) - nodeVoltage(layout, x, b)); };
const dynamicElements = (layout: Layout) => layout.elements.filter(e => isCapacitor(e) || e.kind === 'inductor' || e.kind === 'relay');
const historyFor = (layout: Layout, x: number[]): Map<string, History> => new Map(dynamicElements(layout).map(e => {
  const current = x[layout.branchIndex(e.id)];
  return [e.id, { voltage: finite(voltage(layout, x, e) - (e.kind === 'relay' ? e.parameters.coilResistance * current : 0)), current }];
}));
function conductanceStamp(c: StampContext, a: string, b: string, g: number, offset = 0) {
  const ia = c.nodeIndex(a), ib = c.nodeIndex(b);
  c.matrix(ia, ia, g); c.matrix(ib, ib, g); c.matrix(ia, ib, -g); c.matrix(ib, ia, -g);
  c.rhs(ia, -offset); c.rhs(ib, offset);
}
function branchStamp(c: StampContext, element: NetlistElement) {
  const [a, b] = terminalNodes(element), ia = c.nodeIndex(a), ib = c.nodeIndex(b), k = c.branchIndex(element.id);
  c.matrix(ia, k, 1); c.matrix(ib, k, -1);
}
function elementEquation(e: NetlistElement): string {
  if (ADVANCED_KINDS.has(e.kind)) return advancedEquation(e);
  if (DIODE_KINDS.has(e.kind)) return diodeEquation(e);
  if (isCapacitor(e)) return `i(${e.id}) = ${e.parameters.capacitance}·d(Va−Vb)/dt A${e.kind === 'polarized-capacitor' ? '; reverse polarity warning only, no physical damage model' : ''}`;
  if (e.kind === 'inductor') return `Va−Vb = ${e.parameters.inductance}·di(${e.id})/dt V`;
  if (e.kind === 'ac-source' || e.kind === 'ac-current-source') return `${isVoltage(e) ? 'Va−Vb' : 'i(a→b)'} = offset(${e.parameters.offset}) + amplitude(${e.parameters.amplitude})·waveform(${e.parameters.waveform ?? 0}, f=${e.parameters.frequency} Hz, phase=${e.parameters.phase} rad, duty=${e.parameters.duty ?? .5}, t)`;
  return DC_MODELS.get(e.kind)!.equation(e);
}
function assemble(layout: Layout, stage: Stage, time: number, h: number, settings: TransientSettings, history: Map<string, History>, guess: number[], nonlinear = true) {
  const system = createAssembly(layout.unknowns.length, layout.nodeIndex, layout.branchIndex);
  const rowUnits: ('A' | 'V')[] = layout.unknowns.map(u => u.kind === 'voltage' ? 'A' : 'V');
  for (const e of layout.elements) {
    const [a, b] = terminalNodes(e);
    if (e.kind === 'relay') {
      const closed = layout.relayStates.get(e.id)!;
      system.stamp(e, `${elementEquation(e)}; frozen q=${closed ? 1 : 0}`, 'src/engine/transient.ts#assemble', c => {
        branchStamp(c, e); const k = c.branchIndex(e.id), ia = c.nodeIndex(a), ib = c.nodeIndex(b);
        conductanceStamp(c, e.terminals.com, e.terminals.no, 1 / (closed ? e.parameters.onResistance : e.parameters.offResistance));
        if (stage === 'user') { c.matrix(k, k, 1); c.rhs(k, history.get(e.id)?.current ?? e.parameters.initialCurrent ?? 0); rowUnits[k] = 'A'; }
        else {
          c.matrix(k, ia, 1); c.matrix(k, ib, -1); let resistance = e.parameters.coilResistance;
          if (stage === 'step') {
            const previous = history.get(e.id)!, alpha = settings.method === 'trapezoidal' ? 2 : 1, companion = finite(alpha * e.parameters.coilInductance / h);
            resistance = finite(resistance + companion); c.rhs(k, finite(-companion * previous.current - (alpha === 2 ? previous.voltage : 0)));
          }
          c.matrix(k, k, -resistance);
        }
      });
    } else if (e.kind === 'transformer') {
      system.stamp(e, elementEquation(e), 'src/engine/transient.ts#assemble', c => {
        const k = c.branchIndex(e.id), n = e.parameters.turnsRatio;
        for (const [pin, coefficient] of [['p1', 1], ['p2', -1], ['s1', -n], ['s2', n]] as const) {
          const index = c.nodeIndex(e.terminals[pin]); c.matrix(index, k, coefficient); c.matrix(k, index, coefficient);
        }
      });
    } else if (e.kind === 'ammeter') {
      system.stamp(e, elementEquation(e), 'src/engine/transient.ts#assemble', c => { branchStamp(c, e); const k = c.branchIndex(e.id); c.matrix(k, c.nodeIndex(a), 1); c.matrix(k, c.nodeIndex(b), -1); });
    } else if (ADVANCED_KINDS.has(e.kind)) {
      if (nonlinear || !NONLINEAR_ADVANCED.has(e.kind)) {
        const v = pinVoltages(layout, guess, e), evaluation = advancedEvaluation(e, v);
        system.stamp(e, elementEquation(e), 'src/engine/advanced.ts#advancedEvaluation', c => stampAdvanced(e, evaluation, v, c));
      }
    } else if (DIODE_KINDS.has(e.kind)) {
      if (nonlinear) {
        const v = voltage(layout, guess, e), { current, conductance } = diodeIV(e, v), offset = finite(current - finite(conductance * v));
        system.stamp(e, elementEquation(e), 'src/engine/nonlinear.ts#diodeIV', c => conductanceStamp(c, a, b, conductance, offset));
      }
    } else if (isCapacitor(e) || e.kind === 'inductor') {
      let equation = elementEquation(e);
      system.stamp(e, equation, 'src/engine/transient.ts#assemble', c => {
        branchStamp(c, e); const k = c.branchIndex(e.id), ia = c.nodeIndex(a), ib = c.nodeIndex(b);
        if (isCapacitor(e)) {
          if (stage === 'operating-point') { c.matrix(k, k, 1); rowUnits[k] = 'A'; equation += '; DC i=0'; }
          else {
            if (stage === 'user') { c.matrix(k, ia, 1); c.matrix(k, ib, -1); c.rhs(k, history.get(e.id)?.voltage ?? e.parameters.initialVoltage ?? 0); equation += '; v(t0)=IC'; }
            else {
              const previous = history.get(e.id)!, alpha = settings.method === 'trapezoidal' ? 2 : 1;
              const conductance = finite(alpha * e.parameters.capacitance / h);
              c.matrix(k, ia, conductance); c.matrix(k, ib, -conductance); c.matrix(k, k, -1);
              c.rhs(k, finite(conductance * previous.voltage + (alpha === 2 ? previous.current : 0))); rowUnits[k] = 'A';
              equation += `; (${conductance})(v_n−${previous.voltage})−i_n=${alpha === 2 ? previous.current : 0} A`;
            }
          }
        } else {
          if (stage === 'user') { c.matrix(k, k, 1); c.rhs(k, history.get(e.id)?.current ?? e.parameters.initialCurrent ?? 0); rowUnits[k] = 'A'; equation += '; i(t0)=IC'; }
          else {
            c.matrix(k, ia, 1); c.matrix(k, ib, -1);
            if (stage === 'step') {
              const previous = history.get(e.id)!, alpha = settings.method === 'trapezoidal' ? 2 : 1;
              const resistance = finite(alpha * e.parameters.inductance / h);
              c.matrix(k, k, -resistance); c.rhs(k, finite(-resistance * previous.current - (alpha === 2 ? previous.voltage : 0)));
              equation += `; v_n−(${resistance})i_n=−(${resistance})·${previous.current}${alpha === 2 ? `−${previous.voltage}` : ''}`;
            } else equation += '; DC v=0';
          }
        }
      });
      system.stamps[system.stamps.length - 1].equation = equation;
    } else if (e.kind === 'ac-source' || e.kind === 'ac-current-source') {
      const value = sourceValue(e, time), model = DC_MODELS.get(isVoltage(e) ? 'dc-source' : 'current-source')!;
      const evaluated: NetlistElement = { ...e, parameters: isVoltage(e) ? { voltage: value } : { current: value } };
      system.stamp(e, `${elementEquation(e)}; u(${time})=${value}`, 'src/engine/waveforms.ts#sourceValue', c => model.stamp(evaluated, c));
    } else {
      const model = DC_MODELS.get(e.kind)!;
      system.stamp(e, model.equation(e), model.sourceId, c => model.stamp(e, c));
    }
  }
  return { ...system, rowUnits };
}
function residualRows(layout: Layout, base: ReturnType<typeof assemble>, x: number[]) {
  const residual = base.A.map((row, i) => {
    let value = -base.b[i], scale = Math.abs(base.b[i]);
    row.forEach((entry, j) => { const product = finite(entry * x[j]); value = finite(value + product); scale = finite(scale + Math.abs(product)); });
    return { value, scale };
  });
  for (const diode of layout.diodes) {
    const current = diodeIV(diode, voltage(layout, x, diode)).current, [a, b] = terminalNodes(diode);
    for (const [node, sign] of [[a, 1], [b, -1]] as const) { const index = layout.nodeIndex(node); if (index !== null) { residual[index].value = finite(residual[index].value + sign * current); residual[index].scale = finite(residual[index].scale + Math.abs(current)); } }
  }
  for (const e of layout.nonlinear.filter(e => NONLINEAR_ADVANCED.has(e.kind))) {
    const evaluation = advancedEvaluation(e, pinVoltages(layout, x, e));
    for (const [pin, current] of Object.entries(evaluation.currents)) {
      const index = layout.nodeIndex(e.terminals[pin]);
      if (index !== null) { residual[index].value = finite(residual[index].value + current); residual[index].scale = finite(residual[index].scale + Math.abs(current)); }
    }
  }
  return residual;
}
function scaledResidual(layout: Layout, base: ReturnType<typeof assemble>, x: number[], settings: TransientSettings) {
  const residual = residualRows(layout, base, x);
  return Math.max(0, ...residual.map((r, i) => finite(Math.abs(r.value) / finite((base.rowUnits[i] === 'A' ? settings.absoluteCurrent : settings.absoluteVoltage) + settings.relative * r.scale))));
}
function currents(layout: Layout, x: number[], time: number) {
  return layout.elements.map(e => {
    const v = voltage(layout, x, e), terminalVoltages = pinVoltages(layout, x, e);
    let terminalCurrents: Record<string, number>, region: string | undefined, operatingPoint: Record<string, number> = {};
    let i: number;
    if (e.kind === 'relay') {
      i = x[layout.branchIndex(e.id)]; const closed = layout.relayStates.get(e.id)!, contactVoltage = terminalVoltages.com - terminalVoltages.no;
      const contactCurrent = finite(contactVoltage / (closed ? e.parameters.onResistance : e.parameters.offResistance));
      terminalCurrents = { cp: i, cn: -i, com: contactCurrent, no: -contactCurrent };
      region = closed ? 'closed' : 'open'; operatingPoint = { coilCurrent: i, coilVoltage: v, contactCurrent, contactVoltage, closed: closed ? 1 : 0, coilEnergy: finite(.5 * e.parameters.coilInductance * i * i) };
    } else if (e.kind === 'transformer') {
      i = x[layout.branchIndex(e.id)]; const secondary = -e.parameters.turnsRatio * i;
      terminalCurrents = { p1: i, p2: -i, s1: secondary, s2: -secondary };
      operatingPoint = { primaryVoltage: terminalVoltages.p1 - terminalVoltages.p2, secondaryVoltage: terminalVoltages.s1 - terminalVoltages.s2, primaryCurrent: i, secondaryCurrent: secondary, turnsRatio: e.parameters.turnsRatio };
    } else if (ADVANCED_KINDS.has(e.kind) && e.kind !== 'ammeter') {
      const evaluation = advancedEvaluation(e, terminalVoltages); terminalCurrents = evaluation.currents; region = evaluation.region; operatingPoint = evaluation.operatingPoint;
      const first = e.kind === 'npn' || e.kind === 'pnp' ? 'c' : e.kind === 'nmos' || e.kind === 'pmos' ? 'd' : e.kind === 'opamp' ? 'out' : 'a'; i = terminalCurrents[first];
    } else {
    if (DIODE_KINDS.has(e.kind)) i = diodeIV(e, v).current;
    else if (isBranch(e)) i = x[layout.branchIndex(e.id)];
    else if (isCurrent(e)) i = sourceValue(e, time);
    else i = DC_MODELS.get(e.kind)!.current(e, v, undefined);
    const pins = Object.keys(e.terminals); terminalCurrents = { [pins[0]]: i, [pins[1]]: -i };
    }
    const power = Object.entries(terminalCurrents).reduce((sum, [pin, current]) => finite(sum + finite(terminalVoltages[pin] * current)), 0);
    return { element: e, voltage: v, current: finite(i), power, terminalCurrents, terminalVoltages, region, operatingPoint };
  });
}
function physicalChecks(layout: Layout, x: number[], time: number, settings: TransientSettings) {
  const kcl = new Map(layout.netlist.nodes.map(n => [n.id, 0])), scale = new Map(layout.netlist.nodes.map(n => [n.id, 0]));
  let powerSum = 0, powerScale = 0;
  const values = currents(layout, x, time);
  for (const value of values) {
    for (const [pin, current] of Object.entries(value.terminalCurrents)) {
      const node = value.element.terminals[pin]; kcl.set(node, finite(kcl.get(node)! + current)); scale.set(node, finite(scale.get(node)! + Math.abs(current)));
    }
    powerSum = finite(powerSum + value.power); powerScale = finite(powerScale + Math.abs(value.power));
  }
  const scaled = Math.max(0, ...[...kcl].map(([node, v]) => finite(Math.abs(v) / (settings.absoluteCurrent + settings.relative * scale.get(node)!))));
  if (scaled > 1) fail('kcl-balance-error', 'Hesaplanan terminal akımları fiziksel Kirchhoff dengesini sağlamıyor; adım/değer ölçeklerini kontrol edin.');
  if (Math.abs(powerSum) > 1e-10 + settings.relative * powerScale) fail('power-balance-error', 'Anlık komponent güç dengesi toleransı aşıldı.');
  return { maxKCL: Math.max(0, ...[...kcl.values()].map(Math.abs)), powerSum, values };
}

function solveFixedStage(layout: Layout, stage: Stage, time: number, h: number, settings: TransientSettings, history: Map<string, History>, seed: number[], signal?: AbortSignal): AlgebraicTrace {
  if (stage === 'user' && layout.elements.some(e => ADVANCED_KINDS.has(e.kind))) {
    // At a source discontinuity recompute only the initial guess. C/L histories
    // remain exact constraints of the user/restart stage and are not reset.
    seed = initialSeed(layout, time);
    for (const e of layout.elements.filter(e => e.kind === 'inductor' || e.kind === 'relay')) {
      const current = history.get(e.id)?.current ?? e.parameters.initialCurrent ?? 0;
      if (Math.abs(current) <= settings.absoluteCurrent) continue;
      const [coilA, coilB] = terminalNodes(e), exit = current > 0 ? coilB : coilA;
      const onChannel = layout.elements.some(m => {
        if ((m.kind !== 'nmos' && m.kind !== 'pmos') || (m.terminals.d !== exit && m.terminals.s !== exit)) return false;
        const v = pinVoltages(layout, seed, m), polarity = m.kind === 'nmos' ? 1 : -1;
        return polarity * v.g - Math.min(polarity * v.d, polarity * v.s) > m.parameters.thresholdVoltage;
      });
      if (onChannel) continue;
      for (const diode of layout.diodes.filter(d => d.terminals.anode === exit)) {
        const ia = layout.nodeIndex(diode.terminals.anode), ib = layout.nodeIndex(diode.terminals.cathode);
        if (ia !== null && !layout.elements.some(v => isVoltage(v) && (v.terminals.a === exit || v.terminals.b === exit))) seed[ia] = (ib === null ? 0 : seed[ib]) + diodeParameters(diode).vf + .001;
      }
    }
  }
  const base = assemble(layout, stage, time, h, settings, history, seed, false);
  let x = [...seed], linearSolution = [...seed], linearizationPoint = [...seed];
  let finalSystem = base, residual = Infinity;
  const iterations: NewtonIterationTrace[] = []; let omittedIterations = 0;
  const count = layout.nonlinear.length ? settings.maxIterations : 1;
  const failureDetails = (): FailedAlgebraicTrace => ({ A: finalSystem.A, b: finalSystem.b, x, linearSolution, linearizationPoint, stamps: finalSystem.stamps, iterations, omittedIterations, residual: Number.isFinite(residual) ? residual : null });
  try {
  for (let iteration = 1; iteration <= count; iteration++) {
    checkCancellation(signal);
    const system = layout.nonlinear.length ? assemble(layout, stage, time, h, settings, history, x) : base;
    finalSystem = system; linearizationPoint = [...x];
    const solved = solveLinear(system.A, system.b);
    const delta = solved.x.map((v, i) => finite(v - x[i]));
    let damping = 1, voltageLimited = false;
    for (const diode of layout.diodes) {
      if (diodeParameters(diode).model !== 1) continue;
      const dv = voltage(layout, delta, diode);
      // Only exponential-growth directions need voltage limiting. Reverse-biased
      // ordinary Shockley and finite-slope PWL elements use residual damping alone.
      const growth = dv > .2 ? dv : diode.kind === 'zener' && dv < -.2 ? -dv : 0;
      if (growth > 0) { damping = Math.min(damping, .2 / growth); voltageLimited = true; }
    }
    for (const e of layout.nonlinear.filter(e => e.kind === 'npn' || e.kind === 'pnp')) {
      const sign = e.kind === 'npn' ? 1 : -1, dv = pinVoltages(layout, delta, e);
      for (const end of ['c', 'e']) {
        const growth = sign * (dv.b - dv[end]);
        if (growth > .2) { damping = Math.min(damping, .2 / growth); voltageLimited = true; }
      }
    }
    let previousMerit: number;
    try { previousMerit = scaledResidual(layout, base, x, settings); } catch { previousMerit = Infinity; }
    let candidate = [...x], candidateResidual = Infinity, candidateMerit = Infinity;
    for (let backtrack = 0; backtrack < 24; backtrack++) {
      candidate = x.map((v, i) => finite(v + damping * delta[i]));
      try { candidateResidual = scaledResidual(layout, base, candidate, settings); candidateMerit = candidateResidual; } catch (error) { if (!(error instanceof NumericalError)) throw error; candidateResidual = Infinity; candidateMerit = Infinity; }
      if (!layout.nonlinear.length || candidateResidual <= 1 || candidateMerit < previousMerit * (1 - 1e-4 * damping)) break;
      damping *= .5;
    }
    if (!Number.isFinite(candidateResidual) || (layout.nonlinear.length && candidateResidual > 1 && candidateMerit >= previousMerit)) fail('newton-stalled', 'Newton-Raphson sönümlemesi fiziksel artığı azaltamadı. Adımı küçültün veya model/IC değerlerini kontrol edin.');
    const update = Math.max(0, ...candidate.map((value, i) => finite(Math.abs(value - x[i]) / ((layout.unknowns[i].unit === 'V' ? settings.absoluteVoltage : settings.absoluteCurrent) + settings.relative * Math.max(Math.abs(value), Math.abs(x[i]))))));
    let linearResidual = 0;
    system.A.forEach((row, i) => { let value = -system.b[i]; row.forEach((entry, j) => { value = finite(value + finite(entry * solved.x[j])); }); linearResidual = Math.max(linearResidual, Math.abs(value)); });
    iterations.push({ iteration, residual: candidateResidual, update, damping, voltageLimited, linearResidual });
    if (iterations.length > TRANSIENT_LIMITS.iterationLogs) { iterations.shift(); omittedIterations++; }
    linearizationPoint = x; linearSolution = solved.x; x = candidate; residual = candidateResidual; finalSystem = system;
    if (residual <= 1 && (!layout.nonlinear.length || update <= 1)) {
      const checks = physicalChecks(layout, x, time, settings);
      return { A: finalSystem.A, b: finalSystem.b, stamps: finalSystem.stamps, x, linearSolution, linearizationPoint, iterations, omittedIterations, residual, maxKCL: checks.maxKCL, powerSum: checks.powerSum, ...(layout.relayStates.size ? { relayStates: Object.fromEntries(layout.relayStates) } : {}) };
    }
  }
  return fail('newton-nonconvergence', `Newton-Raphson ${settings.maxIterations} iterasyonda yakınsamadı; son ölçekli artık ${residual}. Başarısız adım sonuçlara eklenmedi.`);
  } catch (error) {
    if (error instanceof TransientError) { error.details = failureDetails(); throw error; }
    throw new TransientError(error instanceof NumericalError ? error.code : 'numerical-error', error instanceof Error ? error.message : 'MNA adımı çözülemedi.', failureDetails());
  }
}

function relayChanges(layout: Layout, x: number[]) {
  return layout.elements.filter(e => e.kind === 'relay').flatMap(e => {
    const current = layout.relayStates.get(e.id)!, next = nextRelayState(e, current, x[layout.branchIndex(e.id)]);
    return current === next ? [] : [{ id: e.id, next }];
  });
}
function solveStage(layout: Layout, stage: Stage, time: number, h: number, settings: TransientSettings, history: Map<string, History>, seed: number[], signal?: AbortSignal): AlgebraicTrace {
  const previousStates = new Map(layout.relayStates);
  try {
    let solution = solveFixedStage(layout, stage, time, h, settings, history, seed, signal);
    if (stage === 'step') return solution; // no switching during an uncommitted integration trial
    for (let pass = 0; pass < 16; pass++) {
      const changes = relayChanges(layout, solution.x); if (!changes.length) return solution;
      changes.forEach(change => layout.relayStates.set(change.id, change.next));
      solution = solveFixedStage(layout, stage, time, h, settings, history, solution.x, signal);
    }
    return fail('relay-state-nonconvergence', 'Röle kontak/bobin geri beslemesi 16 durum denemesinde kararlı DC/algebraik durum bulamadı. Son durum kabul edilmedi.');
  } catch (error) { layout.relayStates = previousStates; throw error; }
}

function daeFor(layout: Layout, settings: TransientSettings): DAESystem {
  const zeros = layout.unknowns.map(() => 0), history = new Map<string, History>();
  const system = assemble(layout, 'operating-point', settings.startTime, 0, settings, history, zeros, false);
  const E = zeros.map(() => zeros.map(() => 0)), G = system.A;
  const rowUnits = [...system.rowUnits];
  for (const element of layout.elements) {
    const [a, b] = terminalNodes(element), ia = layout.nodeIndex(a), ib = layout.nodeIndex(b);
    if (isCapacitor(element)) { const k = layout.branchIndex(element.id); G[k][k] = -1; rowUnits[k] = 'A'; if (ia !== null) E[k][ia] += element.parameters.capacitance; if (ib !== null) E[k][ib] -= element.parameters.capacitance; }
    if (element.kind === 'inductor' || element.kind === 'relay') E[layout.branchIndex(element.id)][layout.branchIndex(element.id)] = -(element.kind === 'relay' ? element.parameters.coilInductance : element.parameters.inductance);
  }
  return { description: `E·dx/dt + G·x + f(x) = s(t); KCL + source/inductor constraints + C·d(Va−Vb)/dt−iC=0. source is s(startTime); waveform equations specify s(t).${layout.relayStates.size ? ' Relay G is the reference G(qref) at initialClosed; actual system includes [G(q)−G(qref)]x. q changes only at accepted grid boundaries; inspect actual frozen q stamps/eventRestart.' : ''}`, E, G, source: system.b, rowUnits, ...(layout.relayStates.size ? { relayReferenceStates: Object.fromEntries(layout.relayStates) } : {}),
    nonlinear: layout.nonlinear.map(e => { const [nodeA, nodeB] = terminalNodes(e); return { componentId: e.id, nodeA, nodeB, equation: elementEquation(e), ...(NONLINEAR_ADVANCED.has(e.kind) ? { terminals: { ...e.terminals } } : {}) }; }),
    componentEquations: layout.elements.map(e => ({ componentId: e.id, equation: elementEquation(e) })),
  };
}

/** Propagate prescribed source potentials for an electrical initial guess, without adding conductance. */
function initialSeed(layout: Layout, time: number): number[] {
  const known = new Map<string, number>([[layout.netlist.referenceNodeId!, 0]]);
  for (let pass = 0; pass < (layout.elements.some(e => ADVANCED_KINDS.has(e.kind)) ? layout.elements.length : 0); pass++) {
    let changed = false;
    for (const e of layout.elements.filter(isVoltage)) {
      const [a, b] = terminalNodes(e), value = sourceValue(e, time);
      if (known.has(a) && !known.has(b)) { known.set(b, known.get(a)! - value); changed = true; }
      else if (known.has(b) && !known.has(a)) { known.set(a, known.get(b)! + value); changed = true; }
    }
    if (!changed) break;
  }
  const guess = new Map(known);
  for (let pass = 0; pass < layout.elements.length; pass++) {
    let changed = false;
    for (const e of layout.elements.filter(e => e.kind === 'resistor' || e.kind === 'lamp')) {
      const [a, b] = terminalNodes(e);
      if (guess.has(a) && !guess.has(b)) { guess.set(b, guess.get(a)!); changed = true; }
      else if (guess.has(b) && !guess.has(a)) { guess.set(a, guess.get(b)!); changed = true; }
    }
    if (!changed) break;
  }
  for (const e of layout.elements.filter(e => e.kind === 'npn' || e.kind === 'pnp')) {
    const sign = e.kind === 'npn' ? 1 : -1, b = e.terminals.b, emitter = e.terminals.e;
    const vb = known.get(b), ve = known.get(emitter);
    if (vb !== undefined && ve === undefined) guess.set(emitter, vb - sign * .65);
    else if (vb === undefined) {
      const guessedEmitter = ve ?? guess.get(emitter) ?? 0;
      const proposed = guess.get(b) ?? guessedEmitter + sign * .65;
      guess.set(b, guessedEmitter + sign * Math.min(.65, sign * (proposed - guessedEmitter)));
    }
  }
  // An on-channel at VDS=0 has a finite triode slope. This avoids a singular
  // initial saturated-channel Jacobian without adding a fictitious leakage.
  for (const e of layout.elements.filter(e => e.kind === 'nmos' || e.kind === 'pmos')) {
    const polarity = e.kind === 'nmos' ? 1 : -1, g = known.get(e.terminals.g);
    if (g === undefined) continue;
    for (const [source, drain] of [['s', 'd'], ['d', 's']]) {
      const sourceVoltage = known.get(e.terminals[source]);
      if (sourceVoltage !== undefined && !known.has(e.terminals[drain]) && polarity * (g - sourceVoltage) > e.parameters.thresholdVoltage) guess.set(e.terminals[drain], sourceVoltage);
    }
  }
  return layout.unknowns.map(u => u.kind === 'voltage' ? guess.get(u.nodeId!) ?? 0 : 0);
}

/** DC uses the very same algebraic stage, Newton iteration, stamps and physical checks as transient. */
export function solveOperatingPoint(netlist: TopologyNetlist): DCResult {
  const base = { documentId: netlist.documentId, simulationRevision: netlist.simulationRevision };
  let failedLayout: Layout | undefined;
  try {
    const layout = layoutFor(undefined as unknown as CircuitDocument, netlist); failedLayout = layout; const settings = { ...DEFAULT_TRANSIENT_SETTINGS };
    const seed = initialSeed(layout, 0), history = new Map<string, History>();
    const solution = solveStage(layout, 'operating-point', 0, 0, settings, history, seed);
    const staticSystem = assemble(layout, 'operating-point', 0, 0, settings, history, seed, false);
    const units = staticSystem.rowUnits;
    const rows = residualRows(layout, staticSystem, solution.x).map((r, index) => {
      const tolerance = (units[index] === 'A' ? settings.absoluteCurrent : settings.absoluteVoltage) + settings.relative * r.scale;
      return { index, unit: units[index], value: r.value, tolerance, scaled: Math.abs(r.value) / tolerance };
    });
    const values = currents(layout, solution.x, 0), kcl: Record<string, number> = {}, scales: Record<string, number> = {};
    for (const n of netlist.nodes) { kcl[n.id] = 0; scales[n.id] = 0; }
    for (const value of values) for (const [pin, current] of Object.entries(value.terminalCurrents)) {
      const node = value.element.terminals[pin]; kcl[node] += current; scales[node] += Math.abs(current);
    }
    const kclTolerances = Object.fromEntries(netlist.nodes.map(n => [n.id, settings.absoluteCurrent + settings.relative * scales[n.id]]));
    const kclScaled = Object.fromEntries(netlist.nodes.map(n => [n.id, Math.abs(kcl[n.id]) / kclTolerances[n.id]]));
    const powerSum = values.reduce((sum, v) => sum + v.power, 0), powerTolerance = 1e-10 + settings.relative * values.reduce((sum, v) => sum + Math.abs(v.power), 0);
    const { x: _linearX, ...solver } = solveLinear(solution.A, solution.b);
    const trace: DCTrace = {
      engineVersion: 'general-mna-8a', method: 'newton-raphson-row-column-equilibrated-partial-pivot-gaussian', analysis: 'dc', netlistVersion: netlist.version, ...base,
      modelVersions: layout.elements.map(e => ({ componentId: e.id, modelId: e.modelId, modelVersion: e.modelVersion })),
      nodeMapping: netlist.nodes.map(n => ({ nodeId: n.id, terminals: n.terminals, reference: n.id === netlist.referenceNodeId, unknownIndex: layout.nodeIndex(n.id) })),
      unknowns: layout.unknowns, stamps: solution.stamps, componentEquations: layout.elements.map(e => ({ componentId: e.id, equation: elementEquation(e) })),
      equations: layout.unknowns.map((u, i) => ({ id: `${u.kind === 'voltage' ? 'kcl' : 'constraint'}:${u.nodeId ?? u.componentId}`, kind: u.kind === 'voltage' ? 'kcl' : 'constraint', unit: units[i], nodeId: u.nodeId, componentId: u.componentId, coefficients: solution.A[i], rhs: solution.b[i], expression: `${solution.A[i].map((a, j) => a ? `${a}·${layout.unknowns[j].name}` : '').filter(Boolean).join(' + ')} = ${solution.b[i]} ${units[i]} (final linearization)` })),
      A: solution.A, b: solution.b, x: solution.x,
      residual: { rows, maxAbsolute: Math.max(0, ...rows.map(r => Math.abs(r.value))), maxScaled: Math.max(0, ...rows.map(r => r.scaled)), maxKCL: Math.max(0, ...rows.filter(r => r.unit === 'A').map(r => Math.abs(r.value))), maxConstraint: Math.max(0, ...rows.filter(r => r.unit === 'V').map(r => Math.abs(r.value))) },
      tolerances: { absoluteVoltage: settings.absoluteVoltage, absoluteCurrent: settings.absoluteCurrent, relative: settings.relative }, solver,
      nonlinear: { linearSolution: solution.linearSolution, linearizationPoint: solution.linearizationPoint, iterations: solution.iterations, omittedIterations: solution.omittedIterations },
      checks: { kcl, kclTolerances, kclScaled, maxKCL: Math.max(0, ...Object.values(kcl).map(Math.abs)), maxKCLScaled: Math.max(0, ...Object.values(kclScaled)), powerSum, powerTolerance },
    };
    return { ...base, status: 'success', nodeVoltages: Object.fromEntries(netlist.nodes.map(n => [n.id, nodeVoltage(layout, solution.x, n.id)])), components: values.map(v => ({ componentId: v.element.id, label: v.element.label, kind: v.element.kind, nodeA: terminalNodes(v.element)[0], nodeB: terminalNodes(v.element)[1], voltage: v.voltage, current: v.current, power: v.power, terminalCurrents: v.terminalCurrents, terminalVoltages: v.terminalVoltages, region: v.region, operatingPoint: v.operatingPoint })), trace,
      diagnostics: layout.elements.filter(e => e.kind === 'transformer').map(e => ({ code: 'ideal-transformer-dc', componentId: e.id, message: 'DC cebirsel ideal sarım oranı çözülür; bu fiziksel manyetik transformatörün DC davranışı değildir. Çekirdek/manyetizasyon modeli yoktur.' })),
    };
  } catch (error) {
    const details = error instanceof TransientError ? error.details : undefined;
    const trace: Partial<DCTrace> | undefined = details && failedLayout ? { ...base, analysis: 'dc', engineVersion: 'general-mna-8a', method: 'newton-raphson-failed', unknowns: failedLayout.unknowns,
      A: details.A, b: details.b, x: details.x, stamps: details.stamps, componentEquations: details.stamps.map(s => ({ componentId: s.componentId, equation: s.equation })),
      nonlinear: { linearSolution: details.linearSolution, linearizationPoint: details.linearizationPoint, iterations: details.iterations, omittedIterations: details.omittedIterations },
      nodeMapping: netlist.nodes.map(n => ({ nodeId: n.id, terminals: n.terminals, reference: n.id === netlist.referenceNodeId, unknownIndex: failedLayout!.nodeIndex(n.id) })),
    } : undefined;
    return { ...base, status: 'failed', diagnostics: [{ code: error instanceof TransientError || error instanceof NumericalError ? error.code : 'invalid-netlist', message: error instanceof Error ? error.message : 'Çalışma noktası çözülemedi.' }], ...(trace ? { trace } : {}) };
  }
}

function blankResult(document: CircuitDocument, settings: TransientSettings): TransientResult {
  let revision = ''; try { revision = electricalKey(document); } catch { /* Invalid document is reported by the normal validation path. */ }
  return { analysis: 'transient', status: 'failed', documentId: document?.id ?? '', simulationRevision: revision, settings, times: [], nodeVoltages: {}, componentCurrents: {}, componentVoltages: {}, terminalCurrents: {}, componentPowers: {}, operatingPoints: {}, componentRegions: {}, components: [], diagnostics: [],
    trace: { engineVersion: 'mna-transient-1', analysis: 'transient', documentId: document?.id ?? '', simulationRevision: revision, unknowns: [], nodeMapping: [], dae: { description: 'No assembled system: validation has not completed.', E: [], G: [], source: [], rowUnits: [], nonlinear: [], componentEquations: [] }, steps: [], omittedSteps: 0, maxTraceSteps: settings.maxTraceSteps },
    summary: { acceptedSteps: 0, maxIterations: 0, maxResidual: 0, elapsedMs: 0, estimatedBytes: 0 } };
}

/** A generator commits history only after a converged, checked solve; the async adapter shares this exact path. */
function* runTransient(document: CircuitDocument, overrides?: Partial<TransientSettings>, signal?: AbortSignal): Generator<{ acceptedSteps: number; time: number }, TransientResult, unknown> {
  const started = performance.now(), settings = settingsFor(document, overrides), result = blankResult(document, settings);
  let attemptTime = settings.startTime, attemptH = 0, attemptMethod: string = settings.initialization;
  try {
    validateSettings(settings); checkCancellation(signal);
    const layout = layoutFor(document), size = layout.unknowns.length;
    const pointCount = (e: NetlistElement) => e.kind === 'npn' || e.kind === 'pnp' ? 10 : e.kind === 'nmos' || e.kind === 'pmos' ? 11 : e.kind === 'opamp' ? 8 : e.kind === 'transformer' ? 5 : e.kind === 'potentiometer' ? 3 : e.kind === 'lamp' ? 2 : e.kind === 'relay' ? 6 : 0;
    const channels = layout.netlist.nodes.length + 3 * layout.elements.length + layout.elements.reduce((sum, e) => sum + Object.keys(e.terminals).length + pointCount(e), 0);
    if (channels * (Math.ceil((settings.endTime - settings.startTime) / settings.timeStep) + 1) > TRANSIENT_LIMITS.seriesCells) fail('memory-limit', 'Zaman serisi bellek bütçesi aşılıyor; süreyi kısaltın veya adımı büyütün.');
    if ((settings.maxTraceSteps + 1) * (size * size + 8 * size + 40 * layout.elements.length) > TRANSIENT_LIMITS.traceCells) fail('trace-limit', 'Matris izi bellek bütçesi aşılıyor; kayıtlı iz sayısını azaltın.');
    result.trace.unknowns = layout.unknowns;
    result.trace.nodeMapping = layout.netlist.nodes.map(node => ({ nodeId: node.id, terminals: node.terminals, reference: node.id === layout.netlist.referenceNodeId, unknownIndex: layout.nodeIndex(node.id) }));
    result.trace.dae = daeFor(layout, settings);
    result.components = layout.elements.map(e => { const [nodeA, nodeB] = terminalNodes(e); return { componentId: e.id, label: e.label, kind: e.kind, nodeA, nodeB, terminals: { ...e.terminals } }; });
    result.nodeVoltages = Object.fromEntries(layout.netlist.nodes.map(n => [n.id, []]));
    result.componentCurrents = Object.fromEntries(layout.elements.map(e => [e.id, []]));
    result.componentVoltages = Object.fromEntries(layout.elements.map(e => [e.id, []]));
    result.terminalCurrents = Object.fromEntries(layout.elements.map(e => [e.id, Object.fromEntries(Object.keys(e.terminals).map(pin => [pin, []]))]));
    result.componentPowers = Object.fromEntries(layout.elements.map(e => [e.id, []]));
    result.operatingPoints = Object.fromEntries(layout.elements.map(e => [e.id, {}]));
    result.componentRegions = Object.fromEntries(layout.elements.map(e => [e.id, []]));
    let history = new Map<string, History>(), x = initialSeed(layout, settings.startTime), time = settings.startTime, nextGridIndex = 1;
    const append = (at: number, solution: AlgebraicTrace) => {
      result.times.push(at);
      for (const node of layout.netlist.nodes) result.nodeVoltages[node.id].push(nodeVoltage(layout, solution.x, node.id));
      for (const value of currents(layout, solution.x, at)) {
        const id = value.element.id;
        result.componentCurrents[id].push(value.current); result.componentVoltages[id].push(value.voltage);
        for (const [pin, current] of Object.entries(value.terminalCurrents)) result.terminalCurrents![id][pin].push(current);
        result.componentPowers![id].push(value.power); result.componentRegions![id].push(value.region ?? 'linear');
        for (const [name, number] of Object.entries(value.operatingPoint)) (result.operatingPoints![id][name] ??= []).push(number);
        if (value.element.kind === 'polarized-capacitor' && value.voltage < -settings.absoluteVoltage && !result.diagnostics.some(d => d.code === 'reverse-polarity' && d.componentId === id)) result.diagnostics.push({ code: 'reverse-polarity', componentId: id, message: `${value.element.label}: ters polarite (${value.voltage} V). İdeal C hesabı sürer; hasar davranışı modellenmez.` });
      }
      result.summary.maxIterations = Math.max(result.summary.maxIterations, ...solution.iterations.map(i => i.iteration));
      result.summary.maxResidual = Math.max(result.summary.maxResidual, solution.residual);
      history = historyFor(layout, solution.x);
      x = solution.x;
    };
    const record = (step: TransientStepTrace, index: number, force = false) => {
      if (force || index % settings.traceEvery === 0) {
        if (result.trace.steps.length < settings.maxTraceSteps) result.trace.steps.push(step);
        else if (settings.maxTraceSteps > 0 && force && index > 0) { result.trace.steps[result.trace.steps.length - 1] = step; result.trace.omittedSteps++; }
        else result.trace.omittedSteps++;
      } else result.trace.omittedSteps++;
    };
    let initial!: AlgebraicTrace;
    try { initial = solveStage(layout, settings.initialization, time, 0, settings, history, x, signal); }
    catch (error) { if (error instanceof TransientError && ['cancelled', 'newton-stalled', 'newton-nonconvergence'].includes(error.code)) throw error; throw new TransientError('initial-condition-error', `Başlangıç kısıtları/çalışma noktası çözülemedi: ${error instanceof Error ? error.message : error}. C gerilimi, L akımı ve ideal kaynak uyumunu kontrol edin; floating DC çalışma noktası için kullanıcı IC modunu seçin.`, error instanceof TransientError ? error.details : undefined); }
    append(time, initial); record({ ...initial, time, h: 0, method: settings.initialization, accepted: true }, 0, true);
    yield { acceptedSteps: 0, time };
    while (time < settings.endTime) {
      checkCancellation(signal);
      if (result.times.length >= TRANSIENT_LIMITS.samples || (result.times.length + 1) * channels > TRANSIENT_LIMITS.seriesCells) fail('sample-limit', 'Kaynak olayları dahil örnek/bellek sınırına ulaşıldı; son kabul edilen zamana kadar sonuçlar kısmi olarak korunur.');
      const event = nextSourceEvent(layout.elements, time, settings.endTime);
      // Multiplication on the nominal integer grid avoids cumulative t += h
      // roundoff and spurious tiny terminal steps. Source events only split it.
      const gridTime = finite(settings.startTime + nextGridIndex * settings.timeStep);
      let target = Math.min(settings.endTime, gridTime, event ?? Infinity);
      const gridTolerance = 8 * Number.EPSILON * Math.max(settings.endTime - settings.startTime, settings.timeStep);
      if (settings.endTime - target <= gridTolerance) target = settings.endTime;
      const h = finite(target - time);
      if (h <= 0 || target === time) fail('invalid-time-step', 'Zaman adımı makine duyarlılığında ilerlemiyor.');
      const isEvent = event !== null && Math.abs(target - event) <= 32 * Number.EPSILON * Math.max(Math.abs(target), settings.timeStep);
      // At a discontinuity integrate to its left limit, then restart the algebraic
      // variables with unchanged capacitor voltages and inductor currents.
      const epsilon = 128 * Number.EPSILON * Math.max(Math.abs(target), settings.timeStep);
      const solveTime = isEvent ? target - epsilon : target;
      attemptTime = target; attemptH = h; attemptMethod = settings.method;
      const integrated = solveStage(layout, 'step', solveTime, h, settings, history, x, signal);
      let accepted = integrated;
      const step: TransientStepTrace = { ...integrated, time: target, h, method: settings.method, accepted: true };
      if (isEvent) {
        const eventHistory = historyFor(layout, integrated.x);
        attemptH = 0; attemptMethod = 'event-restart';
        accepted = solveStage(layout, 'user', target, 0, settings, eventHistory, integrated.x, signal);
        step.eventRestart = accepted;
      }
      const changes = relayChanges(layout, accepted.x);
      if (changes.length) {
        const previousStates = new Map(layout.relayStates);
        try {
          changes.forEach(change => layout.relayStates.set(change.id, change.next));
          attemptH = 0; attemptMethod = 'relay-grid-restart';
          accepted = solveStage(layout, 'user', target, 0, settings, historyFor(layout, accepted.x), accepted.x, signal);
          step.eventRestart = accepted;
        } catch (error) { layout.relayStates = previousStates; throw error; }
      }
      // Commit nothing from an iteration/step that did not pass all acceptance checks.
      result.summary.maxIterations = Math.max(result.summary.maxIterations, ...integrated.iterations.map(i => i.iteration));
      result.summary.maxResidual = Math.max(result.summary.maxResidual, integrated.residual);
      append(target, accepted); time = target; result.summary.acceptedSteps++;
      if (target >= gridTime - gridTolerance) nextGridIndex++;
      record(step, result.summary.acceptedSteps, time === settings.endTime);
      yield { acceptedSteps: result.summary.acceptedSteps, time };
    }
    result.status = 'success';
    if (layout.elements.some(e => e.kind === 'transformer')) result.diagnostics.push({ code: 'ideal-transformer-assumption', message: 'İdeal cebirsel transformatör kullanıldı: Vp=nVs, Is=−nIp. DC sonucu manyetik transformatörün DC davranışı değildir; manyetizasyon/çekirdek/kayıp modeli yoktur.' });
    if (layout.relayStates.size) result.diagnostics.push({ code: 'relay-grid-events', message: 'Röle histerezisi kabul edilmiş zaman ızgarasında örneklenir; kontak geçiş zamanı en fazla bir h adımı kadar nicemlenir. Kontak değişiminde bobin akımı ve C/L durumları korunur. Mekanik gecikme, sıçrama ve ark modellenmez.' });
    if (layout.elements.some(e => (e.kind === 'ac-source' || e.kind === 'ac-current-source') && settings.timeStep * e.parameters.frequency > .05)) result.diagnostics.push({ code: 'coarse-time-step', message: 'Adım, kaynak periyodunun 1/20 değerinden büyük; olay sınırları bölündü fakat dalga biçimi hatası h/2 testiyle kontrol edilmelidir.' });
  } catch (error) {
    const code = error instanceof TransientError || error instanceof NumericalError ? error.code : 'invalid-document';
    result.status = code === 'cancelled' ? 'cancelled' : 'failed';
    result.diagnostics.push({ code, message: error instanceof Error ? error.message : 'Bilinmeyen transient hatası.' });
    if (error instanceof TransientError && error.details) result.trace.failure = { ...error.details, time: attemptTime, h: attemptH, method: attemptMethod, accepted: false };
  }
  result.summary.elapsedMs = performance.now() - started;
  const scalarSeries = [result.nodeVoltages, result.componentCurrents, result.componentVoltages, result.componentPowers ?? {}, ...Object.values(result.terminalCurrents ?? {}), ...Object.values(result.operatingPoints ?? {})];
  result.summary.estimatedBytes = 8 * (result.times.length + scalarSeries.reduce((sum, map) => sum + Object.values(map).reduce((s, a) => s + a.length, 0), 0)) + JSON.stringify(result.trace).length * 2 + JSON.stringify(result.componentRegions).length * 2;
  return result;
}

export function simulateTransient(document: CircuitDocument, settings?: Partial<TransientSettings>): TransientResult {
  const runner = runTransient(document, settings); let next = runner.next();
  while (!next.done) next = runner.next();
  return next.value;
}
export async function simulateTransientAsync(document: CircuitDocument, settings?: Partial<TransientSettings>, options: TransientAsyncOptions = {}): Promise<TransientResult> {
  const runner = runTransient(document, settings, options.signal);
  let budgetStarted = performance.now(), next = runner.next();
  while (!next.done) {
    options.onProgress?.(next.value.acceptedSteps, next.value.time);
    if (performance.now() - budgetStarted >= 8) { await new Promise<void>(resolve => setTimeout(resolve, 0)); budgetStarted = performance.now(); }
    next = runner.next();
  }
  return next.value;
}
