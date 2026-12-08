import { compileNetlist, type TopologyNetlist } from '../compiler/netlist';
import { electricalKey } from '../domain/document';
import type { CircuitDocument } from '../domain/types';
import { DC_MODELS } from './models';
import { ADVANCED_KINDS } from './advanced';
import { solveOperatingPoint } from './transient';
import { createAssembly } from './assembly';
import { finite, NumericalError, solveLinear } from './linear';
import type { DCEquation, DCResult, DCTrace, DCTolerances, DCUnknown, EngineDiagnostic, NetlistElement } from './types';

export const DC_TOLERANCES: Readonly<DCTolerances> = Object.freeze({ absoluteVoltage: 1e-8, absoluteCurrent: 1e-10, relative: 1e-7 });
export const ENGINE_VERSION = 'dc-mna-1';
export const MAX_DC_UNKNOWNS = 512;

function validate(netlist: TopologyNetlist): EngineDiagnostic[] {
  const errors: EngineDiagnostic[] = netlist.diagnostics.filter(d => d.code !== 'model-unavailable').map(d => ({ ...d }));
  const nodes = new Set(netlist.nodes.map(node => node.id));
  if (netlist.referenceNodeId === null || !nodes.has(netlist.referenceNodeId)) {
    if (!errors.some(e => e.code === 'missing-ground')) errors.push({ code: 'missing-ground', message: 'Devrede geçerli toprak referansı yok.' });
  }
  if (!netlist.elements.length) errors.push({ code: 'empty-circuit', message: 'Çözülecek komponent yok.' });
  const ids = new Set<string>();
  for (const element of netlist.elements) {
    if (ids.has(element.id)) errors.push({ code: 'invalid-netlist', componentId: element.id, message: 'Komponent kimliği yineleniyor.' });
    ids.add(element.id);
    const model = DC_MODELS.get(element.kind);
    if (!model || model.modelId !== element.modelId || model.version !== element.modelVersion) {
      errors.push({ code: 'unsupported-component', componentId: element.id, message: `${element.label}: ${element.kind} / ${element.modelId} v${element.modelVersion} DC modeli desteklenmiyor.` });
      continue;
    }
    if (!nodes.has(element.terminals.a) || !nodes.has(element.terminals.b) || Object.keys(element.terminals).length !== 2) errors.push({ code: 'invalid-netlist', componentId: element.id, message: `${element.label}: geçersiz terminal/düğüm eşlemesi.` });
    for (const message of model.validate(element)) errors.push({ code: 'invalid-parameter', componentId: element.id, message: `${element.label}: ${message}` });
  }
  if (errors.length) return errors;

  // Current sources and open switches do not anchor the DC common-mode voltage.
  const adjacency = new Map(netlist.nodes.map(node => [node.id, new Set<string>()]));
  for (const e of netlist.elements) if (DC_MODELS.get(e.kind)!.providesVoltagePath(e)) {
    adjacency.get(e.terminals.a)!.add(e.terminals.b); adjacency.get(e.terminals.b)!.add(e.terminals.a);
  }
  const reached = new Set<string>([netlist.referenceNodeId!]), queue = [netlist.referenceNodeId!];
  for (let k = 0; k < queue.length; k++) for (const other of adjacency.get(queue[k])!) if (!reached.has(other)) { reached.add(other); queue.push(other); }
  for (const node of netlist.nodes) if (!reached.has(node.id)) errors.push({ code: 'floating-node', nodeId: node.id, message: `${node.id}: toprağa DC gerilim yolu olmayan yüzen düğüm.` });

  // Voltage constraints are checked separately from singularity: unequal sources
  // contradict; redundant equal sources leave their branch currents undetermined.
  const constraints = new Map<string, { to: string; delta: number; element: NetlistElement }[]>(netlist.nodes.map(n => [n.id, []]));
  for (const element of netlist.elements) {
    const voltage = DC_MODELS.get(element.kind)!.voltageConstraint?.(element);
    if (voltage === undefined || voltage === null) continue;
    constraints.get(element.terminals.a)!.push({ to: element.terminals.b, delta: -voltage, element });
    constraints.get(element.terminals.b)!.push({ to: element.terminals.a, delta: voltage, element });
  }
  const potential = new Map<string, number>();
  for (const start of netlist.nodes) {
    if (potential.has(start.id)) continue;
    potential.set(start.id, 0); const pending = [start.id];
    for (let i = 0; i < pending.length; i++) for (const edge of constraints.get(pending[i])!) {
      const proposed = finite(potential.get(pending[i])! + edge.delta);
      const known = potential.get(edge.to);
      if (known === undefined) { potential.set(edge.to, proposed); pending.push(edge.to); }
      else {
        const difference = finite(known - proposed);
        const tolerance = 128 * Number.EPSILON * Math.max(1, Math.abs(known), Math.abs(proposed), Math.abs(edge.delta));
        if (Math.abs(difference) > tolerance && !errors.some(e => e.code === 'conflicting-voltage-sources' && e.componentId === edge.element.id)) errors.push({ code: 'conflicting-voltage-sources', componentId: edge.element.id, message: `${edge.element.label}: çelişkili ideal gerilim kısıtı (${difference} V fark). Kaynak polaritesini ve kısa devre bağlantılarını kontrol edin.` });
      }
    }
  }
  return errors;
}

/** One general DC path for every editable circuit, independent of template IDs. */
export function solveDC(netlist: TopologyNetlist): DCResult {
  if (netlist.elements.some(e => ADVANCED_KINDS.has(e.kind) || e.kind === 'polarized-capacitor')) return solveOperatingPoint(netlist);
  const base = { documentId: netlist.documentId, simulationRevision: netlist.simulationRevision };
  let partial: Partial<DCTrace> | undefined;
  try {
    const diagnostics = validate(netlist);
    if (diagnostics.length) return { ...base, status: 'failed', diagnostics };
    const reference = netlist.referenceNodeId!;
    const unknowns: DCUnknown[] = netlist.nodes.filter(n => n.id !== reference).map((node, index) => ({ index, name: `V(${node.id})`, kind: 'voltage', unit: 'V', nodeId: node.id }));
    const nodeIndices = new Map(unknowns.map(u => [u.nodeId!, u.index]));
    const branchIndices = new Map<string, number>();
    for (const element of netlist.elements) if (DC_MODELS.get(element.kind)!.branchUnknown(element)) {
      const index = unknowns.length; branchIndices.set(element.id, index);
      unknowns.push({ index, name: `I(${element.id})`, kind: 'current', unit: 'A', componentId: element.id });
    }
    if (unknowns.length > MAX_DC_UNKNOWNS) return { ...base, status: 'failed', diagnostics: [{ code: 'size-limit', message: `Yoğun DC çözücü en fazla ${MAX_DC_UNKNOWNS} bilinmeyen destekler.` }] };
    const nodeIndex = (nodeId: string): number | null => nodeId === reference ? null : nodeIndices.get(nodeId)!;
    const system = createAssembly(unknowns.length, nodeIndex, id => branchIndices.get(id)!);
    const { A, b, stamps } = system;
    for (const element of netlist.elements) {
      const model = DC_MODELS.get(element.kind)!;
      system.stamp(element, model.equation(element), model.sourceId, context => model.stamp(element, context));
    }
    const equations: DCEquation[] = unknowns.map((unknown, index) => ({
      id: unknown.kind === 'voltage' ? `kcl:${unknown.nodeId}` : `constraint:${unknown.componentId}`,
      kind: unknown.kind === 'voltage' ? 'kcl' : 'constraint', unit: unknown.kind === 'voltage' ? 'A' : 'V',
      ...(unknown.kind === 'voltage' ? { nodeId: unknown.nodeId } : { componentId: unknown.componentId }),
      coefficients: [...A[index]], rhs: b[index],
      expression: `${A[index].map((value, j) => value === 0 ? '' : `${value}·${unknowns[j].name}`).filter(Boolean).join(' + ') || '0'} = ${b[index]} ${unknown.kind === 'voltage' ? 'A' : 'V'}`,
    }));
    partial = {
      engineVersion: ENGINE_VERSION, method: 'row-column-equilibrated-partial-pivot-gaussian', analysis: 'dc', netlistVersion: netlist.version,
      ...base, unknowns, stamps, componentEquations: stamps.map(s => ({ componentId: s.componentId, equation: s.equation })), equations, A, b,
      modelVersions: netlist.elements.map(e => ({ componentId: e.id, modelId: e.modelId, modelVersion: e.modelVersion })),
      nodeMapping: netlist.nodes.map(n => ({ nodeId: n.id, terminals: [...n.terminals], reference: n.id === reference, unknownIndex: nodeIndex(n.id) })),
      tolerances: { ...DC_TOLERANCES },
    };
    const { x, ...solver } = solveLinear(A, b);
    const rows = A.map((row, i) => {
      let ax = 0, scale = Math.abs(b[i]);
      row.forEach((value, j) => { const product = finite(value * x[j]); ax = finite(ax + product); scale = finite(scale + Math.abs(product)); });
      const value = finite(ax - b[i]), unit = equations[i].unit;
      const tolerance = finite((unit === 'A' ? DC_TOLERANCES.absoluteCurrent : DC_TOLERANCES.absoluteVoltage) + finite(DC_TOLERANCES.relative * scale));
      return { index: i, unit, value, tolerance, scaled: finite(Math.abs(value) / tolerance) };
    });
    const residual = {
      rows, maxAbsolute: Math.max(0, ...rows.map(r => Math.abs(r.value))), maxScaled: Math.max(0, ...rows.map(r => r.scaled)),
      maxKCL: Math.max(0, ...rows.filter(r => r.unit === 'A').map(r => Math.abs(r.value))), maxConstraint: Math.max(0, ...rows.filter(r => r.unit === 'V').map(r => Math.abs(r.value))),
    };
    partial = { ...partial, x, residual, solver };
    if (residual.maxScaled > 1) return { ...base, status: 'failed', diagnostics: [{ code: 'residual-too-large', message: 'Çözüm artığı birimli mutlak/bağıl hata sınırını aşıyor.' }], trace: partial };
    const nodeVoltages: Record<string, number> = Object.fromEntries(netlist.nodes.map(node => [node.id, node.id === reference ? 0 : x[nodeIndices.get(node.id)!]]));
    const components = netlist.elements.map(element => {
      const voltage = finite(nodeVoltages[element.terminals.a] - nodeVoltages[element.terminals.b]);
      const index = branchIndices.get(element.id);
      const current = finite(DC_MODELS.get(element.kind)!.current(element, voltage, index === undefined ? undefined : x[index]));
      return { componentId: element.id, label: element.label, kind: element.kind, nodeA: element.terminals.a, nodeB: element.terminals.b, voltage, current, power: finite(voltage * current) };
    });
    const kcl: Record<string, number> = Object.fromEntries(netlist.nodes.map(n => [n.id, 0]));
    const nodeCurrentScales: Record<string, number> = Object.fromEntries(netlist.nodes.map(n => [n.id, 0]));
    let powerSum = 0, absolutePower = 0;
    for (const component of components) {
      kcl[component.nodeA] = finite(kcl[component.nodeA] + component.current);
      kcl[component.nodeB] = finite(kcl[component.nodeB] - component.current);
      nodeCurrentScales[component.nodeA] = finite(nodeCurrentScales[component.nodeA] + Math.abs(component.current));
      nodeCurrentScales[component.nodeB] = finite(nodeCurrentScales[component.nodeB] + Math.abs(component.current));
      powerSum = finite(powerSum + component.power); absolutePower = finite(absolutePower + Math.abs(component.power));
    }
    // Matrix products may lose a small differential current between very large
    // common-mode voltages. Independently check the actual reported terminal
    // currents, with a current-only scale; voltage and power scales cannot hide it.
    const kclTolerances: Record<string, number> = Object.fromEntries(netlist.nodes.map(n => [n.id, finite(DC_TOLERANCES.absoluteCurrent + finite(DC_TOLERANCES.relative * nodeCurrentScales[n.id]))]));
    const kclScaled: Record<string, number> = Object.fromEntries(netlist.nodes.map(n => [n.id, finite(Math.abs(kcl[n.id]) / kclTolerances[n.id])]));
    const checks = {
      kcl, kclTolerances, kclScaled, maxKCL: Math.max(0, ...Object.values(kcl).map(Math.abs)),
      maxKCLScaled: Math.max(0, ...Object.values(kclScaled)), powerSum, powerTolerance: finite(1e-10 + DC_TOLERANCES.relative * absolutePower),
    };
    const trace = { ...partial, checks } as DCTrace;
    if (checks.maxKCLScaled > 1) return { ...base, status: 'failed', diagnostics: [{ code: 'kcl-balance-error', message: 'Hesaplanan komponent akımları Kirchhoff akım dengesi toleransını aşıyor. Gerilim ve eleman değerlerinin sayısal ölçeklerini kontrol edin.' }], trace };
    if (Math.abs(powerSum) > checks.powerTolerance) return { ...base, status: 'failed', diagnostics: [{ code: 'power-balance-error', message: 'Sonuçta güç dengesi toleransı aşıldı.' }], trace };
    return { ...base, status: 'success', diagnostics: [], nodeVoltages, components, trace };
  } catch (error) {
    return { ...base, status: 'failed', diagnostics: [{ code: error instanceof NumericalError ? error.code : 'invalid-netlist', message: error instanceof Error ? error.message : 'Bilinmeyen simülasyon hatası.' }], ...(partial ? { trace: partial } : {}) };
  }
}

export function simulateDC(document: CircuitDocument): DCResult {
  let simulationRevision = '';
  try { simulationRevision = electricalKey(document); return solveDC(compileNetlist(document)); }
  catch (error) {
    return { status: 'failed', documentId: document?.id ?? '', simulationRevision, diagnostics: [{ code: 'invalid-document', message: error instanceof Error ? error.message : 'Devre derlenemedi.' }] };
  }
}
