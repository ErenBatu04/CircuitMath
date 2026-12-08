import { describe, expect, it } from 'vitest';
import { diodeIV, simulateTransient, simulateTransientAsync } from '../src/engine';
import type { CircuitDocument } from '../src/domain/types';
import { compileNetlist } from '../src/compiler/netlist';
import { ac, capacitor, diode, inductor, nodeFor, resistor, scalarBisection, transientDocument, voltage } from './transient-fixtures';

type Options = NonNullable<Parameters<typeof simulateTransient>[1]>;
function run(doc: CircuitDocument, settings: Options = {}) {
  const result = simulateTransient(doc, { startTime: 0, endTime: .003, timeStep: .00001, initialization: 'user', ...settings });
  expect(result.status, JSON.stringify(result.diagnostics)).toBe('success');
  if (result.status !== 'success') throw new Error(JSON.stringify(result.diagnostics));
  expect(result.times.length).toBeGreaterThan(1);
  result.times.forEach((time, index) => { expect(Number.isFinite(time)).toBe(true); if (index) expect(time).toBeGreaterThan(result.times[index - 1]); });
  for (const map of [result.nodeVoltages, result.componentCurrents, result.componentVoltages]) {
    for (const series of Object.values(map)) { expect(series).toHaveLength(result.times.length); expect(series.every(Number.isFinite)).toBe(true); }
  }
  return result;
}
type Success = ReturnType<typeof run>;
function near(actual: number, expected: number, absolute = 1e-8, relative = 1e-7) {
  expect(Number.isFinite(actual)).toBe(true);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(absolute + relative * Math.abs(expected));
}
const last = (series: number[]) => series[series.length - 1];
function at(result: Success, time: number): number {
  const index = result.times.findIndex(value => Math.abs(value - time) < 1e-10);
  expect(index, `sample at ${time}`).toBeGreaterThanOrEqual(0);
  return index;
}
function kcl(doc: CircuitDocument, result: Success) {
  const netlist = compileNetlist(doc);
  for (let sample = 0; sample < result.times.length; sample++) {
    const sums: Record<string, number> = {}, scales: Record<string, number> = {};
    let power = 0, absolutePower = 0;
    for (const component of netlist.elements) {
      const pins = Object.values(component.terminals), current = result.componentCurrents[component.id][sample];
      sums[pins[0]] = (sums[pins[0]] ?? 0) + current; sums[pins[1]] = (sums[pins[1]] ?? 0) - current;
      scales[pins[0]] = (scales[pins[0]] ?? 0) + Math.abs(current); scales[pins[1]] = (scales[pins[1]] ?? 0) + Math.abs(current);
      const p = current * result.componentVoltages[component.id][sample]; power += p; absolutePower += Math.abs(p);
    }
    for (const [node, sum] of Object.entries(sums)) expect(Math.abs(sum)).toBeLessThanOrEqual(1e-9 + 1e-6 * scales[node]);
    // Storage powers are included in the sum; they are not falsely forced to zero separately.
    expect(Math.abs(power)).toBeLessThanOrEqual(1e-8 + 1e-6 * absolutePower);
  }
}
const rc = (initial = 0, source = 1) => transientDocument([voltage('V1', 'p', '0', source), resistor('R1', 'p', 'n', 1000), capacitor('C1', 'n', '0', 1e-6, initial)]);

describe('Phase 4 analytic RC/RL/RLC transient references', () => {
  it.each(['backward-euler', 'trapezoidal'] as const)('RC charge follows 1−exp(−t/RC), %s', method => {
    const doc = rc(), result = run(doc, { method });
    near(result.componentVoltages.C1[0], 0);
    near(result.componentVoltages.C1[at(result, .001)], 1 - Math.exp(-1), method === 'backward-euler' ? .002 : .00002);
    near(last(result.componentVoltages.C1), 1 - Math.exp(-3), method === 'backward-euler' ? .001 : .00002);
    kcl(doc, result);
  });
  it('RC discharge preserves user capacitor voltage and follows exp(−t/RC)', () => {
    const doc = transientDocument([resistor('R1', 'n', '0', 1000), capacitor('C1', 'n', '0', 1e-6, 1)]);
    const result = run(doc, { method: 'trapezoidal' });
    near(result.componentVoltages.C1[0], 1); near(result.componentCurrents.C1[0], -.001, 1e-9);
    near(last(result.componentVoltages.C1), Math.exp(-3), .00001);
    kcl(doc, result);
  });
  it.each(['backward-euler', 'trapezoidal'] as const)('RL current follows (V/R)(1−exp(−Rt/L)), %s', method => {
    const doc = transientDocument([voltage('V1', 'p', '0', 1), resistor('R1', 'p', 'n', 1000), inductor('L1', 'n', '0', 1, 0)]);
    const result = run(doc, { method });
    near(result.componentCurrents.L1[0], 0, 1e-10);
    near(result.componentCurrents.L1[at(result, .001)], .001 * (1 - Math.exp(-1)), method === 'backward-euler' ? 2e-6 : 2e-8);
    kcl(doc, result);
  });
  it('user inductor current is retained in a source-free RL decay', () => {
    const doc = transientDocument([resistor('R1', 'n', '0', 1000), inductor('L1', 'n', '0', 1, .001)]);
    const result = run(doc, { method: 'trapezoidal' });
    near(result.componentCurrents.L1[0], .001, 1e-10);
    near(last(result.componentCurrents.L1), .001 * Math.exp(-3), 1e-8);
    kcl(doc, result);
  });
  it('series RLC underdamped capacitor response matches its independent second-order ODE', () => {
    const doc = transientDocument([voltage('V1', 'p', '0', 1), resistor('R1', 'p', 'm', 20), inductor('L1', 'm', 'n', .1), capacitor('C1', 'n', '0', 100e-6)]);
    const result = run(doc, { method: 'trapezoidal', endTime: .01, timeStep: .00002 });
    const expected = (t: number) => 1 - Math.exp(-100 * t) * (Math.cos(300 * t) + Math.sin(300 * t) / 3);
    near(result.componentVoltages.C1[at(result, .005)], expected(.005), .00005);
    near(last(result.componentVoltages.C1), expected(.01), .00005);
    kcl(doc, result);
  });
  it('parallel RLC natural response matches C v″+(1/R)v′+v/L=0', () => {
    const doc = transientDocument([resistor('R1', 'n', '0', 100), inductor('L1', 'n', '0', .1, 0), capacitor('C1', 'n', '0', 100e-6, 1)]);
    const result = run(doc, { method: 'trapezoidal', endTime: .01, timeStep: .00002 });
    const wd = Math.sqrt(100000 - 2500);
    const expected = (t: number) => Math.exp(-50 * t) * (Math.cos(wd * t) - 50 / wd * Math.sin(wd * t));
    near(result.componentVoltages.C1[0], 1);
    near(last(result.componentVoltages.C1), expected(.01), .00005);
    kcl(doc, result);
  });
  it('operating-point initialization gives a stationary charged RC at a DC input', () => {
    const result = run(rc(), { initialization: 'operating-point' });
    result.componentVoltages.C1.forEach(value => near(value, 1));
    result.componentCurrents.C1.forEach(value => near(value, 0, 1e-9));
  });
  it.each(['backward-euler', 'trapezoidal'] as const)('h refinement verifies the convergence order of %s', method => {
    const errors = [1e-4, 5e-5, 2.5e-5].map(timeStep => {
      const result = run(rc(), { method, endTime: .001, timeStep });
      return Math.abs(last(result.componentVoltages.C1) - (1 - Math.exp(-1)));
    });
    expect(errors[1]).toBeLessThan(errors[0]); expect(errors[2]).toBeLessThan(errors[1]);
    const ratio = errors[1] / errors[2];
    expect(ratio).toBeGreaterThan(method === 'backward-euler' ? 1.8 : 3.8);
    expect(ratio).toBeLessThan(method === 'backward-euler' ? 2.2 : 4.2);
  });
  it.each(['backward-euler', 'trapezoidal'] as const)('pure LC stored energy distinguishes physical conservation from %s numerical damping', method => {
    const result = run(transientDocument([inductor('L1', 'n', '0', 1), capacitor('C1', 'n', '0', 1, 1)]), { method, endTime: 2 * Math.PI, timeStep: .02 });
    const energies = result.times.map((_, i) => .5 * (result.componentVoltages.C1[i] ** 2 + result.componentCurrents.L1[i] ** 2));
    near(energies[0], .5);
    if (method === 'trapezoidal') energies.forEach(energy => near(energy, .5, 1e-7));
    else {
      energies.slice(1).forEach((energy, i) => expect(energy).toBeLessThanOrEqual(energies[i] + 1e-12));
      expect(last(energies)).toBeLessThan(.49);
    }
  });
  it('general linear DAE E xdot+G x=s is consistent with accepted Backward Euler steps', () => {
    const result = run(rc(), { endTime: .0002, timeStep: .0001, traceEvery: 1, maxTraceSteps: 8 });
    const { E, G, source, rowUnits } = result.trace.dae;
    expect(E).toHaveLength(result.trace.unknowns.length);
    for (let n = 1; n < result.trace.steps.length; n++) {
      const current = result.trace.steps[n], previous = result.trace.steps[n - 1];
      E.forEach((row, i) => {
        const residual = row.reduce((sum, coefficient, j) => sum + coefficient * (current.x[j] - previous.x[j]) / current.h, 0) + G[i].reduce((sum, coefficient, j) => sum + coefficient * current.x[j], 0) - source[i];
        near(residual, 0, rowUnits[i] === 'A' ? 1e-10 : 1e-8);
      });
    }
  });
});

describe('Phase 4 time-dependent sources', () => {
  it('sinusoidal source amplitude, offset, frequency and phase come from the document', () => {
    const doc = transientDocument([ac('V1', 'n', '0', 2, 100, Math.PI / 6, 1), resistor('R1', 'n', '0', 1000)]);
    const result = run(doc, { endTime: .01, timeStep: .00025 });
    result.times.forEach((t, i) => near(result.componentVoltages.R1[i], 1 + 2 * Math.sin(2 * Math.PI * 100 * t + Math.PI / 6)));
    kcl(doc, result);
  });
  it('time-dependent current source drives the resistor by the declared a→b direction', () => {
    const doc = transientDocument([{ id: 'I1', kind: 'ac-current-source', a: '0', b: 'n', parameters: { amplitude: .002, frequency: 100, phase: .4, offset: .001, waveform: 0, duty: .5 } }, resistor('R1', 'n', '0', 1000)]);
    const result = run(doc, { endTime: .005, timeStep: .0001 });
    result.times.forEach((t, i) => near(result.componentVoltages.R1[i], 1 + 2 * Math.sin(2 * Math.PI * 100 * t + .4)));
    kcl(doc, result);
  });
  it('square source records edge-aligned samples even when the requested h misses an edge', () => {
    const result = run(transientDocument([ac('V1', 'n', '0', 3, 100, 0, 1, 1), resistor('R1', 'n', '0', 1000)]), { endTime: .012, timeStep: .003 });
    expect(result.times.some(t => Math.abs(t - .005) < 1e-12)).toBe(true);
    expect(result.times.some(t => Math.abs(t - .01) < 1e-12)).toBe(true);
    result.componentVoltages.R1.forEach(value => expect(Math.min(Math.abs(value - 4), Math.abs(value + 2))).toBeLessThan(1e-8));
    expect(result.componentVoltages.R1.some(v => v > 0)).toBe(true); expect(result.componentVoltages.R1.some(v => v < 0)).toBe(true);
  });
  it('triangle source is bounded, has both slopes, and reaches its specified extrema', () => {
    const result = run(transientDocument([ac('V1', 'n', '0', 3, 100, 0, 1, 2), resistor('R1', 'n', '0', 1000)]), { endTime: .01, timeStep: .00025 });
    near(Math.max(...result.componentVoltages.R1), 4); near(Math.min(...result.componentVoltages.R1), -2);
    const slopes = result.componentVoltages.R1.slice(1).map((v, i) => (v - result.componentVoltages.R1[i]) / (result.times[i + 1] - result.times[i]));
    expect(slopes.some(v => v > 0)).toBe(true); expect(slopes.some(v => v < 0)).toBe(true);
    slopes.forEach(slope => near(Math.abs(slope), 1200, 1e-6));
  });
});

describe('Phase 4 independent nonlinear model references', () => {
  it.each([0, 1])('100 V reverse bias with diode model %s converges without an irrelevant forward-junction limiter', diodeModel => {
    const doc = transientDocument([voltage('V1', 'p', '0', -100), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'diode', { diodeModel, saturationCurrent: 1e-12, offConductance: 1e-12 })]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    const expectedV = (-100 + (diodeModel === 1 ? 1000e-12 : 0)) / (1 + 1000e-12);
    near(last(result.componentVoltages.D1), expectedV, 1e-8);
    near(last(result.componentCurrents.D1), 1e-12 * expectedV - (diodeModel === 1 ? 1e-12 : 0), 1e-12);
    kcl(doc, result);
  });
  it.each([['diode', .7], ['germanium-diode', .3], ['schottky-diode', .3], ['led', 2]] as const)('%s constant-drop educational model retains its explicit finite on-resistance', (kind, drop) => {
    const doc = transientDocument([voltage('V1', 'p', '0', 5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', kind)]);
    const result = run(doc, { endTime: .002, timeStep: .001, initialization: 'operating-point' });
    near(last(result.componentCurrents.D1), (5 - drop) / 1001, 1e-10);
    near(last(result.componentVoltages.D1), drop + (5 - drop) / 1001, 1e-8);
    kcl(doc, result);
  });
  it('reverse-biased constant-drop diode has only declared off-state conductance leakage', () => {
    const doc = transientDocument([voltage('V1', 'p', '0', -5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0')]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    near(last(result.componentVoltages.D1), -5); near(last(result.componentCurrents.D1), -5e-12, 1e-13);
    kcl(doc, result);
  });
  it('Shockley forward solution agrees with an independent monotone scalar root', () => {
    const Is = 1e-12, n = 1.2, vt = .02585, goff = 1e-12;
    const root = scalarBisection(v => v + 1000 * (Is * Math.expm1(v / (n * vt)) + goff * v) - 5, 0, 1);
    const doc = transientDocument([voltage('V1', 'p', '0', 5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'diode', { diodeModel: 1, saturationCurrent: Is, emissionCoefficient: n, thermalVoltage: vt, offConductance: goff })]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    near(last(result.componentVoltages.D1), root, 1e-7);
    near(last(result.componentCurrents.D1), (5 - root) / 1000, 1e-10);
    kcl(doc, result);
  });
  it.each([['germanium-diode', 1e-6, 1.3], ['schottky-diode', 1e-9, 1.05], ['led', 1e-20, 2]] as const)('%s Shockley defaults agree with an independent loaded-device scalar root', (kind, Is, n) => {
    const root = scalarBisection(v => v + 1000 * (Is * Math.expm1(v / (n * .02585)) + 1e-12 * v) - 5, 0, 3);
    const doc = transientDocument([voltage('V1', 'p', '0', 5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', kind, { diodeModel: 1 })]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    near(last(result.componentVoltages.D1), root, 1e-7); near(last(result.componentCurrents.D1), (5 - root) / 1000, 1e-10);
    kcl(doc, result);
  });
  it.each([['diode', .55], ['germanium-diode', .2], ['schottky-diode', .3], ['led', 1.6], ['zener', -5.1]] as const)('%s Shockley Jacobian matches a centered finite difference of its physical current', (kind, v) => {
    const doc = transientDocument([diode('D1', 'n', '0', kind, { diodeModel: 1 }), resistor('R1', 'n', '0', 1000)]);
    const element = compileNetlist(doc).elements.find(e => e.id === 'D1')!;
    const h = 1e-6, derivative = (diodeIV(element, v + h).current - diodeIV(element, v - h).current) / (2 * h);
    near(diodeIV(element, v).conductance, derivative, 1e-10, 1e-6);
  });
  it.each([.9, -.3, -5.3])('zener PWL Jacobian away from knees agrees with a centered difference at %s V', v => {
    const doc = transientDocument([diode('D1', 'n', '0', 'zener'), resistor('R1', 'n', '0', 1000)]);
    const element = compileNetlist(doc).elements.find(e => e.id === 'D1')!;
    const h = 1e-6, derivative = (diodeIV(element, v + h).current - diodeIV(element, v - h).current) / (2 * h);
    near(diodeIV(element, v).conductance, derivative, 1e-10, 1e-6);
  });
  it('Shockley reverse solution matches reverse saturation plus explicit off-state leakage', () => {
    const doc = transientDocument([voltage('V1', 'p', '0', -5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'diode', { diodeModel: 1, saturationCurrent: 1e-12, offConductance: 1e-12 })]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    near(last(result.componentCurrents.D1), -6e-12, 1e-13);
    kcl(doc, result);
  });
  it('Shockley zener reverse breakdown agrees with an independent scalar physical-model root', () => {
    const Is = 1e-12, n = 1, vt = .02585, vz = 5.1, iz = .001, goff = 1e-12;
    const current = (v: number) => goff * v + Is * Math.expm1(v / (n * vt)) - iz * (Math.exp((-v - vz) / (n * vt)) - Math.exp(-vz / (n * vt)));
    const root = scalarBisection(v => v + 1000 * current(v) + 10, -6, -4);
    const doc = transientDocument([voltage('V1', 'p', '0', -10), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'zener', { diodeModel: 1, breakdownVoltage: vz, breakdownCurrent: iz, saturationCurrent: Is, emissionCoefficient: n, thermalVoltage: vt, offConductance: goff })]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    near(last(result.componentVoltages.D1), root, 1e-7);
    near(last(result.componentCurrents.D1), (-10 - root) / 1000, 1e-10);
    kcl(doc, result);
  });
  it('zener constant-drop reverse breakdown has the declared Vz and Ron', () => {
    const doc = transientDocument([voltage('V1', 'p', '0', -10), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'zener', { breakdownVoltage: 5.1 })]);
    const result = run(doc, { endTime: .002, timeStep: .001 });
    near(last(result.componentCurrents.D1), (-10 + 5.1) / 1001, 1e-10);
    near(last(result.componentVoltages.D1), -5.1 + (-10 + 5.1) / 1001, 1e-8);
    kcl(doc, result);
  });
});

describe('Phase 4 clipper, clamper and rectifier topologies use the general engine', () => {
  it.each([1, -1])('%s series clipper has the independent PWL loaded-diode transfer', sign => {
    const doc = transientDocument([ac('V1', 'p', '0'), diode('D1', sign > 0 ? 'p' : 'n', sign > 0 ? 'n' : 'p'), resistor('R1', 'n', '0', 1000)]);
    const result = run(doc, { endTime: .02, timeStep: .0001 });
    result.times.forEach((t, i) => {
      const input = 5 * Math.sin(2 * Math.PI * 50 * t);
      near(result.componentVoltages.R1[i], sign * Math.max(sign * input - .7, 0) * 1000 / 1001, 1e-7);
    });
    kcl(doc, result);
  });
  it.each([1, -1])('%s parallel clipper clamps the corresponding polarity', sign => {
    const doc = transientDocument([ac('V1', 'p', '0'), resistor('R1', 'p', 'n', 1000), diode('D1', sign > 0 ? 'n' : '0', sign > 0 ? '0' : 'n')]);
    const result = run(doc, { endTime: .02, timeStep: .0001 });
    const values = result.nodeVoltages[nodeFor(doc, 'R1', 'b')];
    result.times.forEach((t, i) => {
      const input = 5 * Math.sin(2 * Math.PI * 50 * t);
      near(values[i], sign * input > .7 ? (input + sign * 700) / 1001 : input, 1e-7);
    });
    kcl(doc, result);
  });
  it('DC-biased parallel clipper shifts its positive threshold to Vbias+Vf', () => {
    const doc = transientDocument([ac('V1', 'p', '0'), voltage('VB', 'bias', '0', 2), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', 'bias')]);
    const result = run(doc, { endTime: .02, timeStep: .0001 });
    const values = result.nodeVoltages[nodeFor(doc, 'R1', 'b')];
    result.times.forEach((t, i) => { const input = 5 * Math.sin(2 * Math.PI * 50 * t); near(values[i], input > 2.7 ? (input + 2700) / 1001 : input, 1e-7); });
    kcl(doc, result);
  });
  it.each([1, -1])('%s clamper stores charge and shifts the output by the expected polarity', sign => {
    const doc = transientDocument([ac('V1', 'p', '0'), capacitor('C1', 'p', 'n', 1e-6), resistor('R1', 'n', '0', 1e6), diode('D1', sign > 0 ? '0' : 'n', sign > 0 ? 'n' : '0')]);
    const result = run(doc, { endTime: .06, timeStep: .00005 });
    const values = result.nodeVoltages[nodeFor(doc, 'R1')].filter((_, i) => result.times[i] >= .04);
    const shifted = values.map(value => sign * value);
    // RC=1s is much longer than the 20ms period; finite Ron and load cause bounded droop.
    near(Math.min(...shifted), -.7, .03);
    expect(Math.max(...shifted)).toBeGreaterThan(8.8); expect(Math.max(...shifted)).toBeLessThan(9.5);
    kcl(doc, result);
  });
  it('half-wave rectifier follows max(Vin−Vf,0) with its actual load and Ron', () => {
    const doc = transientDocument([ac('V1', 'p', '0', 10), diode('D1', 'p', 'n'), resistor('R1', 'n', '0', 1000)]);
    const result = run(doc, { endTime: .02, timeStep: .0001 });
    result.times.forEach((t, i) => near(result.componentVoltages.R1[i], Math.max(10 * Math.sin(2 * Math.PI * 50 * t) - .7, 0) * 1000 / 1001, 1e-7));
    kcl(doc, result);
  });
  it('bridge rectifier has two diode drops on either input polarity', () => {
    const doc = transientDocument([ac('V1', 'p', 'q', 10), diode('D1', 'p', 'n'), diode('D2', 'q', 'n'), diode('D3', '0', 'p'), diode('D4', '0', 'q'), resistor('R1', 'n', '0', 1000)]);
    const result = run(doc, { endTime: .02, timeStep: .0001 });
    result.times.forEach((t, i) => near(result.componentVoltages.R1[i], Math.max(Math.abs(10 * Math.sin(2 * Math.PI * 50 * t)) - 1.4, 0) * 1000 / 1002, 2e-7));
    kcl(doc, result);
  });
  it('capacitor-filtered rectifier holds its output between charging peaks', () => {
    const doc = transientDocument([ac('V1', 'p', '0', 10), diode('D1', 'p', 'n'), resistor('R1', 'n', '0', 10000), capacitor('C1', 'n', '0', 100e-6)]);
    const result = run(doc, { endTime: .06, timeStep: .00005 });
    const values = result.componentVoltages.C1.filter((_, i) => result.times[i] >= .04);
    expect(Math.max(...values)).toBeLessThan(9.31); expect(Math.max(...values)).toBeGreaterThan(9.1);
    expect(Math.min(...values)).toBeGreaterThan(8.9);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(.4);
    kcl(doc, result);
  });
});

describe('Phase 4 failure, state, trace and resource boundaries', () => {
  it.each([['R1', 'resistance'], ['C1', 'capacitance']] as const)('missing required %s.%s is rejected rather than silently replaced with a default', (id, parameter) => {
    const doc = rc(); delete doc.components.find(c => c.id === id)!.parameters[parameter];
    const result = simulateTransient(doc, { initialization: 'user' });
    expect(result.status).toBe('failed'); expect(result.diagnostics.some(d => d.code === 'invalid-parameter')).toBe(true);
  });
  it('missing AC source frequency is an invalid required parameter', () => {
    const doc = transientDocument([ac('V1', 'n', '0'), resistor('R1', 'n', '0', 1000)]);
    delete doc.components.find(c => c.id === 'V1')!.parameters.frequency;
    const result = simulateTransient(doc);
    expect(result.status).toBe('failed'); expect(result.diagnostics.some(d => d.code === 'invalid-parameter')).toBe(true);
  });
  it.each(['backward-euler', 'trapezoidal'] as const)('%s histories obey the actual capacitor and inductor constitutive equations', method => {
    const c = run(rc(), { method, timeStep: .00013, endTime: .001 });
    const l = run(transientDocument([voltage('V1', 'p', '0', 1), resistor('R1', 'p', 'n', 1000), inductor('L1', 'n', '0', 1)]), { method, timeStep: .00013, endTime: .001 });
    for (let i = 1; i < c.times.length; i++) {
      const h = c.times[i] - c.times[i - 1], factor = method === 'trapezoidal' ? 2 : 1;
      near(c.componentCurrents.C1[i], factor * 1e-6 / h * (c.componentVoltages.C1[i] - c.componentVoltages.C1[i - 1]) - (method === 'trapezoidal' ? c.componentCurrents.C1[i - 1] : 0), 1e-10);
      near(l.componentVoltages.L1[i], factor / h * (l.componentCurrents.L1[i] - l.componentCurrents.L1[i - 1]) - (method === 'trapezoidal' ? l.componentVoltages.L1[i - 1] : 0), 1e-8);
    }
  });
  it('inconsistent user capacitor voltage and ideal source fail rather than altering the IC', () => {
    const doc = transientDocument([voltage('V1', 'n', '0', 1), capacitor('C1', 'n', '0', 1e-6, 0)]);
    const result = simulateTransient(doc, { initialization: 'user', endTime: .001, timeStep: .0001 });
    expect(result.status).toBe('failed'); expect(result.diagnostics.length).toBeGreaterThan(0);
  });
  it.each([{ timeStep: 0 }, { timeStep: -1 }, { timeStep: NaN }, { endTime: Infinity }, { startTime: 1, endTime: 0 }, { maxIterations: 0 }])('invalid integration settings %j fail explicitly', settings => {
    const result = simulateTransient(rc(), settings);
    expect(result.status).toBe('failed'); expect(result.diagnostics.length).toBeGreaterThan(0);
  });
  it('finite iteration limit cannot turn an unconverged Shockley solve into success', () => {
    const doc = transientDocument([voltage('V1', 'p', '0', 5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'diode', { diodeModel: 1 })]);
    const result = simulateTransient(doc, { initialization: 'user', endTime: .001, timeStep: .0001, maxIterations: 1 });
    expect(result.status).toBe('failed'); expect(result.diagnostics.some(d => /converg|iteration|newton/i.test(d.code + d.message))).toBe(true);
  });
  it('a rejected nonlinear time step preserves only the previously accepted history and records failure', () => {
    const doc = transientDocument([ac('V1', 'p', '0', 5), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', '0', 'diode', { diodeModel: 1 })]);
    const result = simulateTransient(doc, { initialization: 'user', endTime: .01, timeStep: .001, maxIterations: 2, traceEvery: 1 });
    expect(result.status).toBe('failed');
    expect(result.times).toEqual([0]); expect(result.summary.acceptedSteps).toBe(0);
    expect(result.trace.failure?.accepted).toBe(false);
    expect(result.trace.failure?.time).toBeGreaterThan(last(result.times));
    expect(result.trace.failure?.iterations.length).toBeGreaterThan(0);
    for (const values of Object.values(result.componentCurrents)) expect(values).toHaveLength(1);
  });
  it('bounded trace records actual matrices and omits excess steps without omitting samples', () => {
    const result = run(rc(), { endTime: .001, timeStep: .00001, traceEvery: 1, maxTraceSteps: 3 });
    expect(result.times.length).toBeGreaterThan(90); expect(result.trace.steps.length).toBeLessThanOrEqual(3);
    expect(result.trace.omittedSteps).toBeGreaterThan(0);
    expect(result.trace.dae.E.length).toBeGreaterThan(0); expect(result.trace.dae.componentEquations.length).toBeGreaterThan(0);
    for (const step of result.trace.steps) {
      expect(step.accepted).toBe(true); expect(step.iterations.length).toBeGreaterThan(0);
      const A = step.A.map(row => row.map(() => 0)), b = step.b.map(() => 0);
      for (const stamp of step.stamps) { for (const entry of stamp.matrix) A[entry.row][entry.column] += entry.value; for (const entry of stamp.rhs) b[entry.row] += entry.value; }
      expect(A).toEqual(step.A); expect(b).toEqual(step.b);
      step.A.forEach((row, i) => near(row.reduce((sum, value, j) => sum + value * step.x[j], 0), step.b[i], 1e-8));
    }
  });
  it('time grid includes the requested final time with a shortened final step', () => {
    const result = run(rc(), { endTime: .001, timeStep: .0003 });
    near(last(result.times), .001, 1e-14);
    expect(result.times.every(time => time <= .001)).toBe(true);
  });
  it('nominal time grid does not append a tiny extra step from accumulated endpoint roundoff', () => {
    const result = run(rc(), { endTime: .1, timeStep: 1e-5 });
    expect(result.times).toHaveLength(10001); expect(result.summary.acceptedSteps).toBe(10000);
    expect(last(result.times)).toBe(.1);
    for (let i = 1; i < result.times.length; i++) expect(result.times[i] - result.times[i - 1]).toBeGreaterThan(.999999 * 1e-5);
  });
  it('oversized time series is rejected before allocating unbounded output', () => {
    const result = simulateTransient(rc(), { endTime: 100, timeStep: 1e-10 });
    expect(result.status).toBe('failed'); expect(result.diagnostics.length).toBeGreaterThan(0);
  });
  it('already-aborted asynchronous work returns cancelled without fabricating samples', async () => {
    const controller = new AbortController(); controller.abort();
    const result = await simulateTransientAsync(rc(), { endTime: .001 }, { signal: controller.signal });
    expect(result.status).toBe('cancelled'); expect(result.times).toHaveLength(0);
  });
  it('cancellation after accepted steps retains exactly their aligned time-series prefix', async () => {
    const controller = new AbortController();
    const result = await simulateTransientAsync(rc(), { initialization: 'user', endTime: .01, timeStep: .0001 }, { signal: controller.signal, onProgress: steps => { if (steps === 10) controller.abort(); } });
    expect(result.status).toBe('cancelled'); expect(result.summary.acceptedSteps).toBe(10);
    expect(result.times).toHaveLength(11); near(last(result.times), .001, 1e-14);
    for (const values of Object.values(result.componentCurrents)) expect(values).toHaveLength(11);
  });
  it('does not mutate the circuit snapshot or parameter history', () => {
    const doc = rc(), snapshot = structuredClone(doc); run(doc); expect(doc).toEqual(snapshot);
  });
});
