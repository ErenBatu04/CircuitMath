import { describe, expect, it } from 'vitest';
import { ADVANCED_TEMPLATES, PHASE7_TEMPLATES, TEMPLATES, instantiateTemplate } from '../src/library';
import { compileNetlist } from '../src/compiler/netlist';
import { addComponent, connect, createDocument, electricalKey, parseDocument, pinEndpoint, serializeDocument, updateParameters } from '../src/domain/document';
import type { CircuitDocument } from '../src/domain/types';
import { simulateDC, simulateTransient, type DCResult, type TransientResult } from '../src/engine';
import { createSignals, measure } from '../src/instruments/scope';
import { buildExplanation } from '../src/explanation/model';

type Result = DCResult | TransientResult;
const cache = new Map<string, { doc: CircuitDocument; result: Result }>();
function run(id: string) {
  if (cache.has(id)) return cache.get(id)!;
  const doc = instantiateTemplate(id);
  const result = doc.analysisSettings.type === 'dc' ? simulateDC(doc) : simulateTransient(doc);
  const failure = 'analysis' in result && result.status !== 'success' ? { lastAccepted: result.times.at(-1), failedTime: result.trace.failure?.time, iterations: result.trace.failure?.iterations.slice(-3) } : undefined;
  expect(result.status, `${id}: ${JSON.stringify({ diagnostics: result.diagnostics, failure })}`).toBe('success');
  const solved = { doc, result }; cache.set(id, solved); return solved;
}
function transient(id: string) {
  const solved = run(id);
  if (!('analysis' in solved.result)) throw new Error('Transient expected');
  return { doc: solved.doc, result: solved.result };
}
function values(id: string, label: string, quantity: 'voltage' | 'current' = 'voltage') {
  const solved = transient(id), component = solved.doc.components.find(c => c.label === label)!;
  return { ...solved, component, data: quantity === 'voltage' ? solved.result.componentVoltages[component.id] : solved.result.componentCurrents[component.id] };
}
const near = (actual: number, reference: number, absolute = 1e-7) => expect(Math.abs(actual - reference)).toBeLessThanOrEqual(absolute);
const bisect = (fn: (x: number) => number, lo: number, hi: number) => { for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (fn(mid) > 0) hi = mid; else lo = mid; } return (lo + hi) / 2; };
function output(id: string, timeIndex = 0) {
  const { doc, result } = run(id);
  return createSignals(doc, result).get(doc.channels.find(ch => ch.name === 'Vout')?.id ?? doc.channels.at(-1)!.id)!.valueAtIndex(timeIndex);
}

describe('Phase 8A verified editable library', () => {
  it('adds 30 verified circuits including both relay examples while retaining all previous 50', () => {
    const relays = ADVANCED_TEMPLATES.filter(t => t.document.components.some(c => String(c.kind) === 'relay'));
    expect(relays.map(t => t.id).sort()).toEqual(['relay-control', 'transistor-relay']);
    expect(ADVANCED_TEMPLATES).toHaveLength(30); expect(PHASE7_TEMPLATES).toHaveLength(50); expect(TEMPLATES).toHaveLength(80);
    expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(80);
    expect(ADVANCED_TEMPLATES.reduce<Record<string, number>>((counts, t) => ({ ...counts, [t.category]: (counts[t.category] ?? 0) + 1 }), {})).toEqual({ 'BJT devreleri': 6, 'MOSFET devreleri': 5, 'Op-amp devreleri': 10, 'Transformatör devreleri': 4, 'Ölçüm ve ek devreler': 5 });
    // A static finite-gain opamp cannot promise stable hysteresis through its unstable middle equilibrium.
    expect(TEMPLATES.some(t => t.id === 'opamp-schmitt')).toBe(false);
  });
  it.each(ADVANCED_TEMPLATES)('$id solves through the common engine with finite terminal data, genuine differential probes and balanced KCL/power', template => {
    const { doc, result } = run(template.id), netlist = compileNetlist(doc);
    expect(netlist.simulationReady, JSON.stringify(netlist.diagnostics)).toBe(true);
    expect(parseDocument(serializeDocument(doc))).toEqual(doc);
    expect(Object.isFrozen(template.document)).toBe(true);
    const signals = createSignals(doc, result);
    expect(signals.size).toBe(doc.channels.length); expect(signals.size).toBeGreaterThan(0);
    for (const signal of signals.values()) expect(Number.isFinite(measure(signal)!.rms)).toBe(true);
    const explanation = buildExplanation(doc, result);
    expect(explanation.status).toBe('valid');
    for (const equation of explanation.kcl) if (equation.residual !== undefined) near(equation.residual, 0, 1e-7);
    if (result.status !== 'success') return;
    const count = 'analysis' in result ? result.times.length : 1;
    const indexById = new Map(netlist.elements.map(e => [e.id, e]));
    let maxKclScaled = 0, maxPowerScaled = 0, maxComponentPowerScaled = 0;
    for (let i = 0; i < count; i++) {
      const currents: Record<string, number> = {}, scales: Record<string, number> = {};
      let power = 0, powerScale = 0;
      for (const component of result.components) {
        const id = component.componentId, element = indexById.get(id)!;
        const dcComponent = !('analysis' in result) ? result.components.find(c => c.componentId === id)! : null;
        const terminals = 'analysis' in result ? Object.fromEntries(Object.entries(result.terminalCurrents![id]).map(([pin, series]) => [pin, series[i]])) : dcComponent!.terminalCurrents!;
        if (i === 0) expect(Object.keys(terminals)).toHaveLength(Object.keys(element.terminals).length);
        let componentPower = 0;
        for (const [pin, current] of Object.entries(terminals)) {
          const node = element.terminals[pin], voltage = 'analysis' in result ? result.nodeVoltages[node][i] : result.nodeVoltages[node];
          if (!Number.isFinite(current) || !Number.isFinite(voltage)) throw new Error(`${template.id}: nonfinite ${id}.${pin}`);
          currents[node] = (currents[node] ?? 0) + current; scales[node] = (scales[node] ?? 0) + Math.abs(current);
          componentPower += voltage * current;
        }
        const reported = 'analysis' in result ? result.componentPowers![id][i] : dcComponent!.power;
        maxComponentPowerScaled = Math.max(maxComponentPowerScaled, Math.abs(reported - componentPower) / (1e-9 + Math.abs(componentPower) * 1e-7));
        power += componentPower; powerScale += Math.abs(componentPower);
      }
      for (const node of Object.keys(currents)) maxKclScaled = Math.max(maxKclScaled, Math.abs(currents[node]) / (1e-10 + 1e-7 * scales[node]));
      maxPowerScaled = Math.max(maxPowerScaled, Math.abs(power) / (1e-10 + 1e-7 * powerScale));
    }
    expect(maxKclScaled).toBeLessThanOrEqual(1); expect(maxPowerScaled).toBeLessThanOrEqual(1); expect(maxComponentPowerScaled).toBeLessThanOrEqual(1);
  });
  it.each(ADVANCED_TEMPLATES)('$id clones every identity, can be edited and solved without changing its original', template => {
    const original = serializeDocument(template.document), a = instantiateTemplate(template.id), b = instantiateTemplate(template.id);
    const identities = (doc: CircuitDocument) => [doc.id, ...doc.components.map(c => c.id), ...doc.wires.map(w => w.id), ...doc.junctions.map(j => j.id), ...doc.channels.map(c => c.id)];
    expect(new Set(identities(a)).size).toBe(identities(a).length);
    expect(identities(a).some(id => identities(b).includes(id))).toBe(false);
    const resistor = a.components.find(c => c.kind === 'resistor')!;
    const changed = updateParameters(a, resistor.id, { ...resistor.parameters, resistance: resistor.parameters.resistance * 1.01 });
    expect(electricalKey(changed)).not.toBe(electricalKey(a));
    const result = changed.analysisSettings.type === 'dc' ? simulateDC(changed) : simulateTransient(changed);
    expect(result.status, `${template.id}: ${JSON.stringify(result.diagnostics)}`).toBe('success');
    expect(serializeDocument(template.document)).toBe(original);
  });
});

describe('Phase 8A independent physical references', () => {
  it.each(['npn-switch', 'pnp-switch'])('%s enters both cutoff and saturation with mirrored transistor terminal signs', id => {
    const { doc, result } = transient(id), q = doc.components.find(c => c.label === 'Q1')!;
    const regions = result.componentRegions![q.id];
    expect(regions).toContain('saturation');
    const high = result.times.findIndex(t => Math.abs(t - .0025) < 1e-10), low = result.times.findIndex(t => Math.abs(t - .0075) < 1e-10);
    const off = id === 'npn-switch' ? low : high, on = id === 'npn-switch' ? high : low;
    const ic = result.terminalCurrents![q.id].c;
    expect(Math.abs(ic[off])).toBeLessThan(1e-9); expect((id === 'npn-switch' ? 1 : -1) * ic[on]).toBeGreaterThan(.004);
    expect(Math.abs(result.operatingPoints![q.id].vCE[on])).toBeLessThan(.3);
  });
  it('common-emitter gain and Ebers–Moll collector current agree with independent exponential derivative', () => {
    const { doc, result } = transient('common-emitter'), q = doc.components.find(c => c.label === 'Q1')!;
    const vbe = result.operatingPoints![q.id].vBE;
    const ic = result.terminalCurrents![q.id].c;
    for (let i = 0; i < result.times.length; i += 37) near(ic[i], 1e-14 * Math.expm1(vbe[i] / .02585) + 2e-14, 1e-10);
    const a = result.times.findIndex(t => Math.abs(t - .0025) < 1e-10), b = result.times.findIndex(t => Math.abs(t - .0075) < 1e-10);
    const gain = (output('common-emitter', a) - output('common-emitter', b)) / .004;
    near(gain, -2000 * 1e-14 * Math.exp(.65 / .02585) * Math.sinh(.002 / .02585) / .002, 1e-5);
  });
  it('emitter follower obeys the independent exponential emitter-load equation', () => {
    const { result } = transient('emitter-follower');
    for (let i = 0; i < result.times.length; i += 53) {
      const vin = 2 + .1 * Math.sin(2 * Math.PI * 100 * result.times[i]);
      const reference = bisect(e => e / 1000 - (1e-14 / (100 / 101)) * Math.expm1((vin - e) / .02585), 0, vin);
      near(output('emitter-follower', i), reference, 1e-7);
    }
  });
  it('loaded BJT divider bias matches independent one-dimensional base-current balance', () => {
    const { doc, result } = run('bjt-divider-bias');
    if ('analysis' in result || result.status !== 'success') throw new Error('DC expected');
    const q = doc.components.find(c => c.label === 'Q1')!, op = result.components.find(c => c.componentId === q.id)!;
    const ib = bisect(ib => { const vb = .02585 * Math.log(100 * ib / 1e-14) + 101 * ib * 1000; return ib - ((10 - vb) / 47000 - vb / 10000); }, 1e-12, .0001);
    near(op.terminalCurrents!.b, ib, 1e-10); near(op.terminalCurrents!.c, 100 * ib, 1e-9);
    near(op.operatingPoint!.vCE, 10 - 100 * ib * 2000 - 101 * ib * 1000, 1e-6);
  });
  it.each(['nmos-switch', 'pmos-switch'])('%s matches the loaded triode quadratic and cutoff', id => {
    const { doc, result } = transient(id), mos = doc.components.find(c => c.label === 'M1')!;
    const on = result.times.findIndex(t => Math.abs(t - (id === 'nmos-switch' ? .0025 : .0075)) < 1e-10);
    const off = result.times.findIndex(t => Math.abs(t - (id === 'nmos-switch' ? .0075 : .0025)) < 1e-10);
    const lowDrop = (.005 - Math.sqrt(.005 ** 2 - 4 * .0005 * .005)) / (.001);
    near(Math.abs(result.operatingPoints![mos.id].vDS[on]), lowDrop, 1e-7);
    near(result.terminalCurrents![mos.id].d[off], 0, 1e-10);
    expect(result.componentRegions![mos.id][on]).toBe('triode'); expect(result.componentRegions![mos.id][off]).toBe('cutoff');
  });
  it('common-source gain follows independent square law with zero channel modulation', () => {
    const { result } = transient('common-source');
    for (let i = 0; i < result.times.length; i += 19) {
      const vgs = 2 + .01 * Math.sin(2 * Math.PI * 100 * result.times[i]);
      near(output('common-source', i), 10 - 2000 * .001 / 2 * (vgs - 1) ** 2, 1e-7);
    }
  });
  it('CMOS inverter reaches the two static logic levels under its explicit 1 MΩ load', () => {
    const { result } = transient('cmos-inverter');
    const highInput = result.times.findIndex(t => Math.abs(t - .0025) < 1e-10), lowInput = result.times.findIndex(t => Math.abs(t - .0075) < 1e-10);
    near(output('cmos-inverter', highInput), 0, 1e-8);
    const drop = bisect(d => .001 * (4 * d - .5 * d * d) - (5 - d) / 1e6, 0, .01);
    near(output('cmos-inverter', lowInput), 5 - drop, 1e-7);
  });
  // Solve only the two analytic feedback-node equations; no engine/model function is used as reference.
  const feedback = (conductance: number, drive: number, p0: number, pm = 0) => {
    const A = 1e5, Ro = 10, Rip = 1e9, Rf = 20000, RL = 10000;
    const k = conductance + 1 / Rf + (1 - pm) / Rip, d = A * (1 - pm) / Ro - 1 / Rf, e = 1 / Ro + 1 / RL + 1 / Rf;
    const rhs1 = drive + p0 / Rip, rhs2 = A * p0 / Ro;
    return (k * rhs2 - d * rhs1) / (k * e + d / Rf);
  };
  it('inverting, noninverting and follower outputs match finite-A/Rin/Rout feedback references', () => {
    near(output('opamp-inverting'), feedback(1 / 10000, .5 / 10000, 0), 1e-7);
    near(output('opamp-noninverting'), feedback(1 / 10000, 0, .5), 1e-7);
    const exactFollower = 2 * (1e5 / 10 + 1 / 1e9) / ((1e5 + 1) / 10 + 1 / 10000 + 1 / 1e9);
    near(output('opamp-follower'), exactFollower, 1e-7);
  });
  it.each([['opamp-summer', -1.5], ['opamp-difference', .5]] as const)('%s stays within the analytically bounded finite-gain correction', (id, reference) => near(output(id), reference, .0001));
  it.each([['opamp-integrator', .1, 'integrator'], ['opamp-differentiator', .1, 'differentiator'], ['opamp-lowpass', 1, 'low'], ['opamp-highpass', 1, 'high']] as const)('%s has independent transfer magnitude and phase in the settled waveform', (id, amplitude, family) => {
    const { result } = transient(id), w = 2 * Math.PI * 100;
    let re: number, im: number;
    if (family === 'integrator') { const tau = 1, gain = -100; re = gain / (1 + (w * tau) ** 2); im = -gain * w * tau / (1 + (w * tau) ** 2); }
    else if (family === 'differentiator') { const a = w * .001, b = w * .0001; re = -a * b / (1 + b * b); im = -a / (1 + b * b); }
    else if (family === 'low') { const a = w * .001; re = 1 / (1 + a * a); im = -a / (1 + a * a); }
    else { const a = w * .001; re = a * a / (1 + a * a); im = a / (1 + a * a); }
    // Fit sine/cosine over the last full period, removing any DC operating offset.
    let sine = 0, cosine = 0, n = 0;
    for (let i = 0; i < result.times.length; i++) if (result.times[i] >= .05 - 1e-10 && result.times[i] < .06 - 1e-10) {
      const y = output(id, i), phase = w * result.times[i]; sine += y * Math.sin(phase); cosine += y * Math.cos(phase); n++;
    }
    const actualRe = 2 * sine / n / amplitude, actualIm = 2 * cosine / n / amplitude;
    // BE h=50µs: ωh≈.0314; 2% absolute transfer tolerance bounds time-discretization and finite-A errors.
    near(actualRe, re, .02); near(actualIm, im, .02);
  });
  it('comparator saturates at loaded supply rails with the correct input sign', () => {
    const { result } = transient('opamp-comparator'), high = result.times.findIndex(t => Math.abs(t - .0025) < 1e-10), low = result.times.findIndex(t => Math.abs(t - .0075) < 1e-10);
    near(output('opamp-comparator', high), 12 / (1 + 10 / 10000), 1e-7);
    near(output('opamp-comparator', low), -12 / (1 + 10 / 10000), 1e-7);
  });
  it.each([['transformer-stepup', .5], ['transformer-stepdown', 2]] as const)('%s preserves dotted polarity, voltage/current ratio and zero transformer power', (id, ratio) => {
    const { doc, result } = transient(id), transformer = doc.components.find(c => c.kind === 'transformer')!;
    for (let i = 0; i < result.times.length; i += 17) {
      const p = result.operatingPoints![transformer.id];
      near(p.primaryVoltage[i], 10 * Math.sin(2 * Math.PI * 50 * result.times[i]), 1e-8);
      near(p.primaryVoltage[i], ratio * p.secondaryVoltage[i], 1e-8);
      near(p.secondaryCurrent[i], -ratio * p.primaryCurrent[i], 1e-10);
      near(result.componentPowers![transformer.id][i], 0, 1e-9);
    }
  });
  it.each([['transformer-bridge', 1.4, 1000 / 1002], ['transformer-center-tap', .7, 1000 / 1001]] as const)('%s matches rectification of the ideal secondary with finite diode resistance', (id, drop, loadFactor) => {
    const { result } = transient(id);
    for (let i = 0; i < result.times.length; i += 13) near(output(id, i), Math.max(0, Math.abs(10 * Math.sin(2 * Math.PI * 50 * result.times[i])) - drop) * loadFactor, 2e-6);
  });
  it('loaded potentiometer and ideal meters agree with independent resistive references', () => {
    const lower = 1 / (1 / 5000 + 1 / 1e6);
    near(output('pot-divider'), 10 * lower / (5000 + lower), 1e-8);
    const { doc, result } = run('meters-example');
    if ('analysis' in result || result.status !== 'success') throw new Error('DC expected');
    const reading = (label: string) => result.components.find(c => c.componentId === doc.components.find(c => c.label === label)!.id)!;
    near(reading('AM1').current, .02, 1e-10); near(reading('VM1').voltage, 10, 1e-8); near(reading('VM1').current, 0, 1e-12); near(reading('LA1').power, .1, 1e-9);
  });
  it('flyback diode clamps off-state voltage and provides a passive path for stored coil current', () => {
    const { result, component, data } = values('flyback-coil', 'L1', 'current');
    const { doc } = run('flyback-coil'), drain = doc.components.find(c => c.label === 'M1')!;
    const edge = result.times.findIndex(t => Math.abs(t - .005) < 1e-10);
    // The on-state NMOS is saturated: β(VGS−VT)²/2=.001·4²/2=8mA, rather than an ideal short.
    near(data[edge], .001 * (5 - 1) ** 2 / 2, 1e-7); expect(data[edge + 1]).toBeLessThan(data[edge]);
    const vds = result.operatingPoints![drain.id].vDS;
    near(vds[edge + 1], 5.7 + data[edge + 1], 1e-6);
    expect(result.terminalCurrents![component.id].a.every(Number.isFinite)).toBe(true);
  });
  it.each(['relay-control', 'transistor-relay'])('%s changes the real contact only at pickup/dropout thresholds and preserves hysteresis', id => {
    const { doc, result } = transient(id), relay = doc.components.find(c => c.kind === 'relay')!;
    const current = result.terminalCurrents![relay.id].cp, closed = result.operatingPoints![relay.id].closed;
    expect(new Set(closed)).toEqual(new Set([0, 1]));
    expect(result.operatingPoints![relay.id].coilEnergy.every((energy, i) => Math.abs(energy - .5 * relay.parameters.coilInductance * current[i] ** 2) < 1e-12)).toBe(true);
    let transitions = 0;
    for (let i = 0; i < result.times.length; i++) {
      const expectedOutput = 5 * 1000 / (1000 + (closed[i] ? relay.parameters.onResistance : relay.parameters.offResistance));
      near(output(id, i), expectedOutput, 1e-7);
      if (i && closed[i] !== closed[i - 1]) {
        transitions++;
        if (closed[i]) expect(Math.abs(current[i])).toBeGreaterThanOrEqual(relay.parameters.pickupCurrent - 1e-9);
        else expect(Math.abs(current[i])).toBeLessThanOrEqual(relay.parameters.dropoutCurrent + 1e-9);
      }
      if (i && Math.abs(current[i]) > relay.parameters.dropoutCurrent + 1e-9 && Math.abs(current[i]) < relay.parameters.pickupCurrent - 1e-9) expect(closed[i]).toBe(closed[i - 1]);
    }
    expect(transitions).toBeGreaterThanOrEqual(3);
  });
  it('direct relay coil agrees with the independent BE RL recurrence, including source-edge current continuity', () => {
    const { doc, result } = transient('relay-control'), relay = doc.components.find(c => c.kind === 'relay')!;
    const coil = result.terminalCurrents![relay.id].cp, R = relay.parameters.coilResistance, L = relay.parameters.coilInductance;
    let reference = 5 / R;
    near(coil[0], reference, 1e-10);
    for (let i = 1; i < result.times.length; i++) {
      const h = result.times[i] - result.times[i - 1], leftInput = Math.floor((result.times[i] - 1e-12) / .01) % 2 === 0 ? 5 : 0;
      reference = (reference + h * leftInput / L) / (1 + h * R / L);
      near(coil[i], reference, 1e-9);
    }
  });
});

describe('Phase 8A measured performance and data budget', () => {
  it('reports all advanced template costs and actual large nonlinear circuit memory estimates', () => {
    const start = performance.now();
    for (const template of ADVANCED_TEMPLATES) run(template.id);
    let doc = createDocument();
    const add = (kind: Parameters<typeof addComponent>[1], label: string) => { doc = addComponent(doc, kind, { x: 100, y: 100 }); doc.components.at(-1)!.label = label; return doc.components.at(-1)!; };
    const gnd = add('ground', 'GND'), gate = add('dc-source', 'VG'), supply = add('dc-source', 'VDD'); gate.parameters.voltage = 2; supply.parameters.voltage = 5;
    const wire = (a: string, ap: string, b: string, bp: string) => { doc = connect(doc, pinEndpoint(a, ap), pinEndpoint(b, bp)); };
    wire(gate.id, 'b', gnd.id, 'ref'); wire(supply.id, 'b', gnd.id, 'ref');
    for (let n = 0; n < 96; n++) {
      const mos = add('nmos', `M${n}`), resistor = add('resistor', `R${n}`);
      wire(mos.id, 'g', gate.id, 'a'); wire(mos.id, 's', gnd.id, 'ref'); wire(mos.id, 'd', resistor.id, 'b'); wire(resistor.id, 'a', supply.id, 'a');
    }
    const memoryBefore = process.memoryUsage().heapUsed, durations: number[] = [];
    let result = simulateDC(doc);
    for (let i = 0; i < 5; i++) { const before = performance.now(); result = simulateDC(doc); durations.push(performance.now() - before); }
    const memoryDelta = process.memoryUsage().heapUsed - memoryBefore;
    expect(result.status, JSON.stringify(result.diagnostics)).toBe('success');
    if (result.status === 'success') {
      expect(result.trace.unknowns.length).toBeGreaterThan(97);
      const matrixCells = result.trace.A.length ** 2;
      const sorted = [...durations].sort((a, b) => a - b);
      console.info('PHASE8A_PERFORMANCE', JSON.stringify({ solvedTemplates: ADVANCED_TEMPLATES.length, cachedTemplateAccessMs: performance.now() - start, largeComponents: doc.components.length, largeUnknowns: result.trace.unknowns.length, dcDurationsMs: durations, dcMedianMs: sorted[2], dcP95Ms: sorted[4], heapDeltaWithoutGc: memoryDelta, matrixNumericBytes: matrixCells * 8, templateTransient: [...cache.entries()].filter(([, v]) => 'analysis' in v.result).map(([id, v]) => ({ id, ...('analysis' in v.result ? { samples: v.result.times.length, ms: v.result.summary.elapsedMs, estimatedBytes: v.result.summary.estimatedBytes } : {}) })) }));
    }
  });
});
