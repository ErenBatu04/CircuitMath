import { describe, expect, it } from 'vitest';
import { getDefinition } from '../src/domain/catalog';
import { createDocument } from '../src/domain/document';
import type { CircuitDocument, ComponentKind } from '../src/domain/types';
import { compileNetlist } from '../src/compiler/netlist';
import { simulateDC, simulateTransient } from '../src/engine';
import { nextRelayState } from '../src/engine/relay';

type Spec = { id: string; kind: ComponentKind; terminals: Record<string, string>; parameters?: Record<string, number> };
function circuit(specs: Spec[]): CircuitDocument {
  const doc = createDocument(), ground = { id: 'G', kind: 'ground' as const, terminals: { ref: '0' } };
  const nodeEndpoint = new Map<string, { type: 'pin'; componentId: string; pinId: string }>();
  for (const spec of [ground, ...specs] as Spec[]) {
    const d = getDefinition(spec.kind);
    doc.components.push({ id: spec.id, kind: spec.kind, label: spec.id, modelId: d.modelId, modelVersion: 1, rotation: 0, position: { x: 0, y: 0 }, parameters: { ...Object.fromEntries(d.parameters.map(p => [p.key, p.defaultValue])), ...('parameters' in spec ? spec.parameters : {}) } });
    for (const pin of d.pins) {
      const node = spec.terminals[pin.id]; if (node === undefined) throw new Error('missing test pin');
      const endpoint = { type: 'pin' as const, componentId: spec.id, pinId: pin.id }, previous = nodeEndpoint.get(node);
      if (previous) doc.wires.push({ id: `w${doc.wires.length}`, from: previous, to: endpoint, waypoints: [] }); else nodeEndpoint.set(node, endpoint);
    }
  }
  return doc;
}
const V = (id: string, a: string, b: string, voltage: number): Spec => ({ id, kind: 'dc-source', terminals: { a, b }, parameters: { voltage } });
const R = (id: string, a: string, b: string, resistance: number): Spec => ({ id, kind: 'resistor', terminals: { a, b }, parameters: { resistance } });
function dc(doc: CircuitDocument) { const r = simulateDC(doc); expect(r.status, JSON.stringify(r.diagnostics)).toBe('success'); if (r.status !== 'success') throw new Error('failed'); return r; }
const near = (actual: number, expected: number, absolute = 1e-8, relative = 1e-7) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(absolute + relative * Math.abs(expected));
function node(doc: CircuitDocument, id: string, pin: string) { return compileNetlist(doc).elements.find(e => e.id === id)!.terminals[pin]; }
function check(doc: CircuitDocument, r: ReturnType<typeof dc>) {
  const net = compileNetlist(doc), sums: Record<string, number> = {}, scales: Record<string, number> = {};
  let power = 0, pscale = 0;
  for (const c of r.components) {
    const e = net.elements.find(e => e.id === c.componentId)!;
    for (const [pin, current] of Object.entries(c.terminalCurrents!)) { const n = e.terminals[pin]; sums[n] = (sums[n] ?? 0) + current; scales[n] = (scales[n] ?? 0) + Math.abs(current); }
    near(c.power, Object.entries(c.terminalCurrents!).reduce((sum, [pin, i]) => sum + r.nodeVoltages[e.terminals[pin]] * i, 0));
    power += c.power; pscale += Math.abs(c.power);
  }
  for (const [n, sum] of Object.entries(sums)) expect(Math.abs(sum)).toBeLessThanOrEqual(1e-10 + 1e-7 * scales[n]);
  expect(Math.abs(power)).toBeLessThanOrEqual(1e-10 + 1e-7 * pscale);
}
describe('Phase8A general engine, independent circuit references', () => {
  it.each(['npn', 'pnp'] as const)('%s loaded transistor switch and active amplifier operating points', kind => {
    const s = kind === 'npn' ? 1 : -1;
    const doc = circuit([V('Vs', 'supply', '0', s * 5), V('Vb', 'base', '0', s * .65), R('Rc', 'supply', 'collector', 1000), { id: 'Q', kind, terminals: { b: 'base', c: 'collector', e: '0' } }]);
    const r = dc(doc), q = r.components.find(c => c.componentId === 'Q')!;
    const expectedI = s * 1e-14 * Math.expm1(.65 / .02585) + s * 2e-14;
    near(q.current, expectedI); near(r.nodeVoltages[node(doc, 'Q', 'c')], s * 5 - 1000 * expectedI); expect(q.region).toBe('forward-active'); check(doc, r);
    doc.components.find(c => c.id === 'Vb')!.parameters.voltage = s * .8;
    const sat = dc(doc); expect(sat.components.find(c => c.componentId === 'Q')!.region).toBe('saturation'); expect(Math.abs(sat.nodeVoltages[node(doc, 'Q', 'c')])).toBeLessThan(.3); check(doc, sat);
  });
  it.each(['nmos', 'pmos'] as const)('%s resistor loaded switch agrees with independent triode root', kind => {
    const s = kind === 'nmos' ? 1 : -1;
    const doc = circuit([V('Vs', 'supply', '0', s * 5), V('Vg', 'gate', '0', s * 3), R('Rd', 'supply', 'drain', 1000), { id: 'M', kind, terminals: { g: 'gate', d: 'drain', s: '0' } }]);
    const r = dc(doc);
    // At β=.001 and overdrive2 V, saturation current=.002 A, load gives 3 V ≥2 V.
    near(r.nodeVoltages[node(doc, 'M', 'd')], s * 3); check(doc, r);
    doc.components.find(c => c.id === 'M')!.parameters.conductionCoefficient = .01;
    const triode = dc(doc); const root = (21 - Math.sqrt(341)) / 10; // .005v²−.021v+.005=0
    near(triode.nodeVoltages[node(doc, 'M', 'd')], s * root); expect(triode.components.find(c => c.componentId === 'M')!.region).toBe('triode'); check(doc, triode);
  });
  it('CMOS inverter solves with source-informed initial guesses and zero gate current', () => {
    for (const input of [0, 5]) {
      const doc = circuit([V('Vs', 'vdd', '0', 5), V('Vi', 'input', '0', input), { id: 'N', kind: 'nmos', terminals: { g: 'input', d: 'out', s: '0' } }, { id: 'P', kind: 'pmos', terminals: { g: 'input', d: 'out', s: 'vdd' } }]);
      const r = dc(doc); near(r.nodeVoltages[node(doc, 'N', 'd')], input === 0 ? 5 : 0); check(doc, r);
    }
  });
  const op = (): Spec => ({ id: 'U', kind: 'opamp', terminals: { plus: 'plus', minus: 'minus', out: 'out', vp: 'vp', vn: 'vn' } });
  const rails = () => [V('Vpos', 'vp', '0', 15), V('Vneg', 'vn', '0', -15)];
  it.each([false, true])('finite-gain opamp %s feedback gain, supply currents and power', inverting => {
    const specs: Spec[] = [...rails(), V('Vi', 'input', '0', .1), R('Rf', 'out', 'minus', 10000), R('Rl', 'out', '0', 10000), op()];
    if (inverting) { specs.push(R('Ri', 'input', 'minus', 1000), V('Vref', 'plus', '0', 0)); }
    else { specs.push(V('Vref', 'plus', 'input', 0), R('Rg', 'minus', '0', 1000)); }
    const doc = circuit(specs), r = dc(doc); near(r.nodeVoltages[node(doc, 'U', 'out')], inverting ? -1 : 1.1, .0002); check(doc, r);
  });
  it.each([1, -1])('opamp open loop saturation %s respects finite output resistance', sign => {
    const doc = circuit([...rails(), V('Vi', 'plus', '0', sign * .1), V('Vz', 'minus', '0', 0), R('Rl', 'out', '0', 1000), op()]);
    const r = dc(doc); near(r.nodeVoltages[node(doc, 'U', 'out')], sign * 15 * 1000 / 1010); expect(r.components.find(c => c.componentId === 'U')!.region).toBe(sign > 0 ? 'positive-saturation' : 'negative-saturation'); check(doc, r);
  });
  it.each([.5, 2, 4])('ideal transformer n=%s preserves dot polarity, ratios and power', turnsRatio => {
    const doc = circuit([V('Vp', 'p', '0', 10), { id: 'T', kind: 'transformer', terminals: { p1: 'p', p2: '0', s1: 's', s2: '0' }, parameters: { turnsRatio } }, R('Load', 's', '0', 100)]);
    const r = dc(doc), t = r.components.find(c => c.componentId === 'T')!;
    near(r.nodeVoltages[node(doc, 'T', 's1')], 10 / turnsRatio); near(t.terminalCurrents!.s1, -turnsRatio * t.terminalCurrents!.p1); near(t.power, 0); check(doc, r); expect(r.diagnostics.some(d => d.code === 'ideal-transformer-dc')).toBe(true);
  });
  it.each([0, .25, .5, 1])('potentiometer position %s finite endpoint model', position => {
    const doc = circuit([V('Vs', 'a', '0', 10), { id: 'P', kind: 'potentiometer', terminals: { a: 'a', w: 'w', b: '0' }, parameters: { position } }, { id: 'VM', kind: 'voltmeter', terminals: { a: 'w', b: '0' } }]);
    const r = dc(doc), upper = Math.max(.001, 10000 * position), lower = Math.max(.001, 10000 * (1 - position));
    near(r.nodeVoltages[node(doc, 'P', 'w')], 10 * lower / (upper + lower)); check(doc, r);
  });
  it('series ammeter and ideal voltmeter measure signed values without voltmeter loading', () => {
    const doc = circuit([V('Vs', 'p', '0', 10), { id: 'A', kind: 'ammeter', terminals: { a: 'p', b: 'r' } }, { id: 'L', kind: 'lamp', terminals: { a: 'r', b: '0' }, parameters: { resistance: 100 } }, { id: 'VM', kind: 'voltmeter', terminals: { a: '0', b: 'r' } }]);
    const r = dc(doc); near(r.components.find(c => c.componentId === 'A')!.current, .1); near(r.components.find(c => c.componentId === 'VM')!.voltage, -10); near(r.components.find(c => c.componentId === 'VM')!.current, 0); near(r.components.find(c => c.componentId === 'L')!.power, 1); check(doc, r);
  });
  it('floating ideal voltmeter and floating isolated secondary are rejected', () => {
    for (const specs of [
      [V('V', 'p', '0', 5), { id: 'M', kind: 'voltmeter' as const, terminals: { a: 'p', b: 'floating' } }],
      [V('V', 'p', '0', 5), { id: 'T', kind: 'transformer' as const, terminals: { p1: 'p', p2: '0', s1: 's1', s2: 's2' } }, R('Load', 's1', 's2', 100)],
    ]) { const r = simulateDC(circuit(specs)); expect(r.status).toBe('failed'); }
  });
  it('parallel ammeter voltage-source short is rejected, invalid parameters and invalid rails fail', () => {
    const short = simulateDC(circuit([V('V', 'p', '0', 5), { id: 'A', kind: 'ammeter', terminals: { a: 'p', b: '0' } }])); expect(short.status).toBe('failed');
    const invalid = circuit([V('V', 'p', '0', 5), { id: 'L', kind: 'lamp', terminals: { a: 'p', b: '0' }, parameters: { resistance: -1 } }]); expect(simulateDC(invalid).status).toBe('failed');
  });
  it.each(['backward-euler', 'trapezoidal'] as const)('polarized capacitor %s follows RC equation and warns on reversal', method => {
    const doc = circuit([V('V', 'p', '0', -1), R('R', 'p', 'n', 1000), { id: 'C', kind: 'polarized-capacitor', terminals: { a: 'n', b: '0' } }]);
    const r = simulateTransient(doc, { endTime: .001, timeStep: .000005, initialization: 'user', method });
    expect(r.status, JSON.stringify(r.diagnostics)).toBe('success'); near(r.componentVoltages.C.at(-1)!, -(1 - Math.exp(-1)), method === 'backward-euler' ? .001 : .000001); expect(r.diagnostics.some(d => d.code === 'reverse-polarity')).toBe(true);
    expect(r.terminalCurrents!.C.a).toHaveLength(r.times.length); expect(r.componentPowers!.C).toHaveLength(r.times.length);
  });
  const relay = (parameters: Record<string, number> = {}): Spec => ({ id: 'K', kind: 'relay', terminals: { cp: 'coil', cn: '0', com: 'supply', no: 'out' }, parameters });
  it('relay hysteresis retains history in the threshold band, and both current polarities actuate', () => {
    const doc = circuit([V('Vc', 'coil', '0', 1.5), V('Vs', 'supply', '0', 5), R('Load', 'out', '0', 1000), relay()]);
    const element = compileNetlist(doc).elements.find(e => e.id === 'K')!;
    expect(nextRelayState(element, false, .019)).toBe(false); expect(nextRelayState(element, false, .02)).toBe(true);
    expect(nextRelayState(element, true, .015)).toBe(true); expect(nextRelayState(element, true, .01)).toBe(false);
    expect(nextRelayState(element, false, -.02)).toBe(true);
    const open = dc(doc); expect(open.components.find(c => c.componentId === 'K')!.region).toBe('open'); check(doc, open);
    doc.components.find(c => c.id === 'K')!.parameters.initialClosed = 1;
    const closed = dc(doc); expect(closed.components.find(c => c.componentId === 'K')!.region).toBe('closed'); check(doc, closed);
    near(closed.nodeVoltages[node(doc, 'K', 'no')], 5 * 1000 / 1000.1);
  });
  it.each(['backward-euler', 'trapezoidal'] as const)('relay RL coil %s and sampled pickup/dropout preserve states, energy and constitutive histories', method => {
    const doc = circuit([{ id: 'Vc', kind: 'ac-source', terminals: { a: 'coil', b: '0' }, parameters: { amplitude: 2.5, offset: 2.5, frequency: 50, waveform: 1 } }, V('Vs', 'supply', '0', 5), R('Load', 'out', '0', 1000), relay()]);
    const h = .000025, r = simulateTransient(doc, { endTime: .02, timeStep: h, method, initialization: 'user', traceEvery: 1, maxTraceSteps: 32 });
    expect(r.status, JSON.stringify(r.diagnostics)).toBe('success');
    const points = r.operatingPoints!.K, currents = points.coilCurrent, firstPickup = points.closed.findIndex(q => q === 1);
    expect(firstPickup).toBeGreaterThan(0); expect(currents[firstPickup]).toBeGreaterThanOrEqual(.02); expect(currents[firstPickup - 1]).toBeLessThan(.02);
    near(currents[40], .05 * (1 - Math.exp(-1)), method === 'backward-euler' ? .00024 : .000002);
    const sourceOff = r.times.findIndex(t => Math.abs(t - .01) < 1e-12), firstDrop = points.closed.findIndex((q, i) => i > sourceOff && q === 0);
    expect(firstDrop).toBeGreaterThan(sourceOff); expect(currents[firstDrop]).toBeLessThanOrEqual(.01); expect(currents[firstDrop - 1]).toBeGreaterThan(.01);
    near(currents[sourceOff], currents[sourceOff - 1], 1e-6);
    for (let i = 1; i < sourceOff; i++) {
      const inductiveNow = points.coilVoltage[i] - 100 * currents[i], inductiveBefore = points.coilVoltage[i - 1] - 100 * currents[i - 1];
      near(.1 * (currents[i] - currents[i - 1]) / (r.times[i] - r.times[i - 1]), method === 'backward-euler' ? inductiveNow : .5 * (inductiveNow + inductiveBefore), 1e-8);
      near(points.coilEnergy[i], .05 * currents[i] ** 2);
      near(r.terminalCurrents!.K.cp[i] + r.terminalCurrents!.K.cn[i] + r.terminalCurrents!.K.com[i] + r.terminalCurrents!.K.no[i], 0);
    }
    expect(r.diagnostics.some(d => d.code === 'relay-grid-events')).toBe(true);
    expect(r.trace.steps.some(s => s.eventRestart?.relayStates?.K === true)).toBe(true);
  });
  it('relay invalid hysteresis and inconsistent self-oscillating DC contact feedback are rejected', () => {
    const doc = circuit([V('Vc', 'coil', '0', 5), V('Vs', 'supply', '0', 5), R('Load', 'out', '0', 1000), relay({ pickupCurrent: .01, dropoutCurrent: .02 })]);
    expect(simulateDC(doc).status).toBe('failed');
    const unstable = circuit([V('Vs', 'supply', '0', 5), R('Rfeed', 'supply', 'coil', 100), { id: 'K', kind: 'relay', terminals: { cp: 'coil', cn: '0', com: 'coil', no: '0' } }]);
    const r = simulateDC(unstable); expect(r.status).toBe('failed'); expect(r.diagnostics.some(d => d.code === 'relay-state-nonconvergence')).toBe(true);
  });
});
