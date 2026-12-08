import { describe, expect, it, vi } from 'vitest';
import * as engine from '../src/engine';
import { createSignal, createSignals, measure, reduceSignal, sampleAt, type Signal } from '../src/instruments/scope';
import { addChannel, createDocument, deleteSelection, electricalKey, moveComponents, parseDocument, pinEndpoint, removeChannel, rotateComponents, serializeDocument, setProbe, updateChannel, updateParameters } from '../src/domain/document';
import type { CircuitDocument, ProbeTarget, ScopeChannel } from '../src/domain/types';
import { basicSpecs, dcDocument } from './dc-fixtures';
import { ac, capacitor, diode, inductor, resistor, transientDocument, voltage } from './transient-fixtures';

const junction = (name: string): ProbeTarget => ({ type: 'junction', junctionId: `net-${name}` });
const channel = (doc: CircuitDocument, positive = 'p', negative = '0', index = 0): ScopeChannel => ({ ...doc.channels[index], positive: junction(positive), negative: junction(negative) });
const near = (actual: number, expected: number, absolute = 1e-7) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(absolute);
function transient(doc: CircuitDocument, overrides: Parameters<typeof engine.simulateTransient>[1] = {}) {
  const result = engine.simulateTransient(doc, { startTime: 0, endTime: .06, timeStep: .0001, initialization: 'user', maxTraceSteps: 0, ...overrides });
  expect(result.status, JSON.stringify(result.diagnostics)).toBe('success');
  return result;
}
const rawSignal = (times: number[], values: number[]): Signal => ({ times, valueAtIndex: i => values[i], dc: false, positiveNodeId: 'p', negativeNodeId: '0' });

describe('Phase 5 real-engine differential measurements', () => {
  it('measures DC as a constant and produces |Vdc| RMS without frequency', () => {
    const doc = dcDocument(basicSpecs), result = engine.simulateDC(doc), signal = createSignal(doc, result, channel(doc))!;
    expect(signal.dc).toBe(true);
    const values = measure(signal)!;
    for (const value of [values.min, values.max, values.mean, values.rms]) near(value, 10);
    near(values.peakToPeak, 0); expect(values.frequency).toBeNull(); expect(values.period).toBeNull();
    near(sampleAt(signal, .37)!, 10);
  });

  it('measures two non-ground nodes, reverses polarity and gives zero for equal nodes', () => {
    const doc = dcDocument([voltage('V1', 'p', '0', 10), resistor('R1', 'p', 'm', 1000), resistor('R2', 'm', '0', 1000)]);
    const result = engine.simulateDC(doc);
    const forward = createSignal(doc, result, channel(doc, 'p', 'm'))!;
    const reverse = createSignal(doc, result, channel(doc, 'm', 'p'))!;
    const same = createSignal(doc, result, channel(doc, 'm', 'm'))!;
    near(forward.valueAtIndex(0), 5); near(reverse.valueAtIndex(0), -5); near(same.valueAtIndex(0), 0);
  });

  it('resolves pin, wire and junction probes to the same electrical node', () => {
    const doc = dcDocument(basicSpecs), result = engine.simulateDC(doc);
    const targets: ProbeTarget[] = [junction('p'), pinEndpoint('R1', 'a'), { type: 'wire', wireId: 'wire-R1-a' }];
    targets.forEach(positive => near(createSignal(doc, result, { ...channel(doc), positive })!.valueAtIndex(0), 10));
  });

  it('reuses successful results when probes or layout change but rejects electrical edits', () => {
    let doc = dcDocument(basicSpecs); const result = engine.simulateDC(doc), identity = electricalKey(doc);
    doc = setProbe(doc, doc.channels[0].id, 'positive', pinEndpoint('R1', 'a'));
    doc = setProbe(doc, doc.channels[0].id, 'negative', pinEndpoint('R1', 'b'));
    doc = rotateComponents(moveComponents(doc, ['R1'], { x: 20, y: 40 }), ['R1']);
    expect(electricalKey(doc)).toBe(identity);
    near(createSignal(doc, result, doc.channels[0])!.valueAtIndex(0), 10);
    doc = updateParameters(doc, 'V1', { voltage: 11 });
    expect(createSignal(doc, result, doc.channels[0])).toBeNull();
    expect(createSignal({ ...dcDocument(basicSpecs), id: 'other-document' }, result, channel(doc))).toBeNull();
  });

  it('rejects missing/deleted probes and failed/cancelled/partial results instead of drawing zero', () => {
    const doc = dcDocument(basicSpecs), result = engine.simulateDC(doc);
    expect(createSignal(doc, result, doc.channels[0])).toBeNull();
    expect(createSignal(doc, null, channel(doc))).toBeNull();
    expect(createSignal(doc, result, { ...channel(doc), positive: pinEndpoint('missing', 'a') })).toBeNull();
    expect(createSignal(doc, { ...result, status: 'failed' }, channel(doc))).toBeNull();
    const dynamic = transientDocument([ac('V1', 'p', '0'), resistor('R1', 'p', '0', 1000)]), solved = transient(dynamic);
    expect(createSignal(dynamic, { ...solved, status: 'cancelled' }, channel(dynamic))).toBeNull();
    expect(createSignal(dynamic, { ...solved, status: 'failed' }, channel(dynamic))).toBeNull();
  });

  it('sinusoidal measurements agree with independent analytical peak/RMS/mean/period references', () => {
    const doc = transientDocument([ac('V1', 'p', '0', 5, 50, .2, 2), resistor('R1', 'p', '0', 1000)]), result = transient(doc, { endTime: .1, timeStep: .00005 });
    const signal = createSignal(doc, result, channel(doc))!, values = measure(signal)!;
    near(values.min, -3, .0002); near(values.max, 7, .0002); near(values.peakToPeak, 10, .0004);
    near(values.mean, 2, 1e-8); near(values.rms, Math.sqrt(4 + 12.5), .0002);
    near(values.frequency!, 50, .001); near(values.period!, .02, 1e-6);
    const time = .014123;
    near(sampleAt(signal, time)!, 2 + 5 * Math.sin(2 * Math.PI * 50 * time + .2), .0002);
    expect(sampleAt(signal, -.01)).toBeNull(); expect(sampleAt(signal, .11)).toBeNull();
  });

  it.each([4, 8, 32, 128])('%s independent channels share one engine result and the original time array', count => {
    let doc = transientDocument([ac('V1', 'p', '0'), resistor('R1', 'p', '0', 1000)]);
    while (doc.channels.length < count) doc = addChannel(doc);
    doc.channels = doc.channels.map((c, i) => ({ ...c, positive: junction(i % 2 ? '0' : 'p'), negative: junction(i % 2 ? 'p' : '0') }));
    const result = transient(doc), snapshot = structuredClone(result), solveSpy = vi.spyOn(engine, 'simulateTransient');
    const signals = createSignals(doc, result);
    expect(signals.size).toBe(count); expect(solveSpy).not.toHaveBeenCalled(); solveSpy.mockRestore();
    const sample = 50;
    doc.channels.forEach((c, i) => { const signal = signals.get(c.id)!; expect(signal.times).toBe(result.times); near(signal.valueAtIndex(sample), (i % 2 ? -1 : 1) * 5); });
    expect(result).toEqual(snapshot);
  });
});

describe('Phase 5 dynamic channel and probe lifetime', () => {
  it('creates two channels, allocates monotonic names/IDs/colors and keeps other channels stable on removal', () => {
    let doc = createDocument(); expect(doc.channels.map(c => c.name)).toEqual(['CH1', 'CH2']);
    const first = structuredClone(doc.channels[0]), second = structuredClone(doc.channels[1]);
    doc = addChannel(doc); const third = structuredClone(doc.channels[2]);
    expect(third.name).toBe('CH3'); expect(new Set(doc.channels.map(c => c.id)).size).toBe(3);
    expect(new Set(doc.channels.map(c => c.color)).size).toBe(3);
    doc = removeChannel(doc, second.id); doc = addChannel(doc);
    expect(doc.channels[0]).toEqual(first); expect(doc.channels[1]).toEqual(third); expect(doc.channels[2].name).toBe('CH4');
    expect(doc.channels.some(c => c.id === second.id)).toBe(false);
  });

  it('allows channel rename/color/style/visibility/scale editing without changing identity or circuit revision key', () => {
    const doc = createDocument(), original = doc.channels[0];
    const updated = updateChannel(doc, original.id, { name: 'Vout', color: '#123456', visible: false, lineStyle: 'dashed', voltsPerDiv: .2, offset: -3, id: 'forbidden', ordinal: 999 });
    expect(updated.channels[0]).toMatchObject({ id: original.id, ordinal: original.ordinal, name: 'Vout', color: '#123456', visible: false, lineStyle: 'dashed', voltsPerDiv: .2, offset: -3 });
    expect(updated.channels[1]).toEqual(doc.channels[1]); expect(electricalKey(updated)).toBe(electricalKey(doc));
    expect(parseDocument(serializeDocument(updated))).toEqual(updated);
  });

  it('can remove every channel and add again without a fixed channel count', () => {
    let doc = createDocument(); for (const c of doc.channels) doc = removeChannel(doc, c.id);
    expect(doc.channels).toHaveLength(0); expect(parseDocument(serializeDocument(doc))).toEqual(doc);
    for (let i = 0; i < 100; i++) doc = addChannel(doc);
    expect(doc.channels).toHaveLength(100); expect(new Set(doc.channels.map(c => c.id)).size).toBe(100);
    expect(doc.channels[0].name).toBe('CH3');
  });

  it('clears only deleted component/wire targets and preserves unrelated channel probes', () => {
    let doc = dcDocument(basicSpecs);
    doc = setProbe(doc, doc.channels[0].id, 'positive', pinEndpoint('R1', 'a'));
    doc = setProbe(doc, doc.channels[0].id, 'negative', pinEndpoint('V1', 'b'));
    doc = setProbe(doc, doc.channels[1].id, 'positive', { type: 'wire', wireId: 'wire-R1-a' });
    doc = setProbe(doc, doc.channels[1].id, 'negative', junction('0'));
    const removedWire = deleteSelection(doc, ['wire-R1-a']);
    expect(removedWire.channels[1].positive).toBeNull(); expect(removedWire.channels[0]).toEqual(doc.channels[0]);
    const removedComponent = deleteSelection(doc, ['R1']);
    expect(removedComponent.channels[0].positive).toBeNull(); expect(removedComponent.channels[1].positive).toBeNull();
    expect(removedComponent.channels[0].negative).toEqual(pinEndpoint('V1', 'b')); expect(removedComponent.channels[1].negative).toEqual(junction('0'));
    doc = setProbe(doc, doc.channels[0].id, 'positive', null); expect(doc.channels[0].positive).toBeNull();
  });

  it('migrates legacy two-channel JSON and rejects malformed dynamic channel records', () => {
    const doc = dcDocument(basicSpecs), { channels: _channels, nextChannelOrdinal: _next, ...base } = doc;
    const legacy = { ...base, probes: { ch1: { positive: pinEndpoint('R1', 'a'), negative: pinEndpoint('R1', 'b') }, ch2: { positive: null, negative: null } } };
    const migrated = parseDocument(JSON.stringify(legacy)); expect(migrated.channels).toHaveLength(2); expect(migrated.channels[0].positive).toEqual(pinEndpoint('R1', 'a'));
    for (const patch of [{ voltsPerDiv: 0 }, { offset: Infinity }, { color: 'invalid' }, { id: doc.channels[1].id }, { positive: { type: 'wire', wireId: 'missing' } }]) {
      expect(() => parseDocument(JSON.stringify({ ...doc, channels: [{ ...doc.channels[0], ...patch }, doc.channels[1]] }))).toThrow();
    }
  });
});

describe('Phase 5 time-weighted integration and honest frequency estimation', () => {
  it('benchmarks 20001 original samples with 4, 8, 32 and 128 channels without rerunning the engine', () => {
    let doc = transientDocument([ac('V1', 'p', '0'), resistor('R1', 'p', '0', 1000)]);
    while (doc.channels.length < 128) doc = addChannel(doc);
    doc.channels = doc.channels.map(c => ({ ...c, positive: junction('p'), negative: junction('0') }));
    const result = transient(doc, { endTime: .1, timeStep: .000005 });
    expect(result.times).toHaveLength(20001);
    const rows: { channels: number; setupMs: number; measureMs: number; drawReduceMs: number; displayedPoints: number }[] = [];
    for (const count of [4, 8, 32, 128]) {
      const begin = performance.now(), signals = createSignals(doc, result, doc.channels.slice(0, count)), prepared = performance.now();
      const measurements = [...signals.values()].map(signal => measure(signal)!); const measured = performance.now();
      const paths = [...signals.values()].map(signal => reduceSignal(signal, 0, .1, 800)), reduced = performance.now();
      measurements.forEach(values => near(values.rms, 5 / Math.sqrt(2), .00001));
      expect(paths.every(path => path.length <= 3204)).toBe(true);
      rows.push({ channels: count, setupMs: +(prepared - begin).toFixed(2), measureMs: +(measured - prepared).toFixed(2), drawReduceMs: +(reduced - measured).toFixed(2), displayedPoints: paths.reduce((sum, path) => sum + path.length, 0) });
    }
    // Observed processing latency, not browser frame rate or a portable hard limit.
    console.info('SCOPE_BENCHMARK', JSON.stringify({ samples: result.times.length, engineMs: result.summary.elapsedMs, rows }));
  });
  it('uses exact piecewise-linear integration on irregular samples and interpolated window ends', () => {
    const signal = rawSignal([0, .1, .8, 1], [0, .1, .8, 1]);
    const full = measure(signal)!; near(full.mean, .5); near(full.rms, 1 / Math.sqrt(3));
    const clipped = measure(signal, .2, .7)!; near(clipped.start, .2); near(clipped.end, .7); near(clipped.mean, .45);
    near(clipped.rms, Math.sqrt((.7 ** 3 - .2 ** 3) / (3 * .5)));
    near(clipped.min, .2); near(clipped.max, .7); near(clipped.peakToPeak, .5);
    expect(full.frequency).toBeNull();
  });
  it('handles nonuniform engine samples without arithmetic-sample mean bias', () => {
    const doc = transientDocument([ac('V1', 'p', '0', 2, 100, 0, 1, 2), resistor('R1', 'p', '0', 1000)]);
    const result = transient(doc, { endTime: .05, timeStep: .0007 }), signal = createSignal(doc, result, channel(doc))!, values = measure(signal)!;
    near(values.mean, 1, 1e-8); near(values.rms, Math.sqrt(1 + 4 / 3), 1e-6);
    near(values.peakToPeak, 4, 1e-8); near(values.frequency!, 100, .01);
  });
  it('does not invent frequency for DC, a ramp, one cycle or visibly changing periods', () => {
    expect(measure(rawSignal([0, .3, 1], [5, 5, 5]))!.frequency).toBeNull();
    expect(measure(rawSignal([0, .3, 1], [0, .3, 1]))!.frequency).toBeNull();
    expect(measure(rawSignal([0, .25, .5, .75, 1], [0, 1, 0, -1, 0]))!.frequency).toBeNull();
    const times = [0, 1, 2, 3, 5, 7, 10, 13, 17], values = [-1, 1, -1, 1, -1, 1, -1, 1, -1];
    expect(measure(rawSignal(times, values))!.frequency).toBeNull();
  });
  it('preserves narrow extrema during display reduction and never changes raw measurement results', () => {
    const times = Array.from({ length: 10001 }, (_, i) => i / 10000), values = times.map(() => 0); values[4321] = 100; values[4322] = -50;
    const signal = rawSignal(times, values), before = measure(signal), reduced = reduceSignal(signal, 0, 1, 100);
    expect(reduced.length).toBeLessThanOrEqual(404); expect(reduced.some(v => v.value === 100)).toBe(true); expect(reduced.some(v => v.value === -50)).toBe(true);
    expect(reduced[0].time).toBe(0); expect(reduced[reduced.length - 1].time).toBe(1);
    expect(measure(signal)).toEqual(before); expect(signal.times).toBe(times); expect(values[4321]).toBe(100);
  });
});

describe('Phase 5 scope graphs from general nonlinear and dynamic circuits', () => {
  it.each([1, -1])('%s series clipper differential trace matches independent loaded-diode transfer', sign => {
    const doc = transientDocument([ac('V1', 'p', '0'), diode('D1', sign > 0 ? 'p' : 'n', sign > 0 ? 'n' : 'p'), resistor('R1', 'n', '0', 1000)]), result = transient(doc, { endTime: .02 });
    const signal = createSignal(doc, result, channel(doc, 'n'))!;
    result.times.forEach((t, i) => near(signal.valueAtIndex(i), sign * Math.max(sign * 5 * Math.sin(2 * Math.PI * 50 * t) - .7, 0) * 1000 / 1001));
  });
  it.each([1, -1])('%s parallel clipper trace matches its finite on-resistance threshold', sign => {
    const doc = transientDocument([ac('V1', 'p', '0'), resistor('R1', 'p', 'n', 1000), diode('D1', sign > 0 ? 'n' : '0', sign > 0 ? '0' : 'n')]), result = transient(doc, { endTime: .02 });
    const signal = createSignal(doc, result, channel(doc, 'n'))!;
    result.times.forEach((t, i) => { const vin = 5 * Math.sin(2 * Math.PI * 50 * t); near(signal.valueAtIndex(i), sign * vin > .7 ? (vin + sign * 700) / 1001 : vin); });
  });
  it('DC-biased clipper retains the actual Vbias+Vf threshold', () => {
    const doc = transientDocument([ac('V1', 'p', '0'), voltage('VB', 'bias', '0', 2), resistor('R1', 'p', 'n', 1000), diode('D1', 'n', 'bias')]), result = transient(doc, { endTime: .02 });
    const signal = createSignal(doc, result, channel(doc, 'n'))!;
    result.times.forEach((t, i) => { const vin = 5 * Math.sin(2 * Math.PI * 50 * t); near(signal.valueAtIndex(i), vin > 2.7 ? (vin + 2700) / 1001 : vin); });
  });
  it.each([1, -1])('%s clamper differential trace captures charge storage and output shift', sign => {
    const doc = transientDocument([ac('V1', 'p', '0'), capacitor('C1', 'p', 'n', 1e-6), resistor('R1', 'n', '0', 1e6), diode('D1', sign > 0 ? '0' : 'n', sign > 0 ? 'n' : '0')]), result = transient(doc, { timeStep: .00005 });
    const signal = createSignal(doc, result, channel(doc, 'n'))!, values = measure(signal, .04, .06)!;
    near(sign > 0 ? values.min : -values.max, -.7, .03); expect(sign > 0 ? values.max : -values.min).toBeGreaterThan(8.8);
  });
  it('half-wave and bridge rectifiers produce independent analytic waveforms through scope probes', () => {
    const fixtures = [
      { doc: transientDocument([ac('V1', 'p', '0', 10), diode('D1', 'p', 'n'), resistor('R1', 'n', '0', 1000)]), expected: (t: number) => Math.max(10 * Math.sin(2 * Math.PI * 50 * t) - .7, 0) * 1000 / 1001 },
      { doc: transientDocument([ac('V1', 'p', 'q', 10), diode('D1', 'p', 'n'), diode('D2', 'q', 'n'), diode('D3', '0', 'p'), diode('D4', '0', 'q'), resistor('R1', 'n', '0', 1000)]), expected: (t: number) => Math.max(Math.abs(10 * Math.sin(2 * Math.PI * 50 * t)) - 1.4, 0) * 1000 / 1002 },
    ];
    fixtures.forEach(({ doc, expected }) => { const result = transient(doc, { endTime: .02 }), signal = createSignal(doc, result, channel(doc, 'n'))!; result.times.forEach((t, i) => near(signal.valueAtIndex(i), expected(t), 2e-7)); });
  });
  it('capacitor-filtered rectifier scope exposes actual bounded ripple', () => {
    const doc = transientDocument([ac('V1', 'p', '0', 10), diode('D1', 'p', 'n'), resistor('R1', 'n', '0', 10000), capacitor('C1', 'n', '0', 100e-6)]), result = transient(doc, { timeStep: .00005 });
    const values = measure(createSignal(doc, result, channel(doc, 'n'))!, .04, .06)!;
    expect(values.min).toBeGreaterThan(8.9); expect(values.max).toBeLessThan(9.31); expect(values.peakToPeak).toBeLessThan(.4);
  });
  it.each([false, true])('RC %s discharge flag has the expected exponential capacitor voltage', discharge => {
    const doc = transientDocument(discharge ? [resistor('R1', 'n', '0', 1000), capacitor('C1', 'n', '0', 1e-6, 1)] : [voltage('V1', 'p', '0', 1), resistor('R1', 'p', 'n', 1000), capacitor('C1', 'n', '0', 1e-6)]);
    const result = transient(doc, { endTime: .003, timeStep: .00001, method: 'trapezoidal' }), signal = createSignal(doc, result, channel(doc, 'n'))!;
    near(sampleAt(signal, .001)!, discharge ? Math.exp(-1) : 1 - Math.exp(-1), .00002);
  });
  it.each([false, true])('RL/RLC %s capacitor flag measures all branch drops from one solution', rlc => {
    let doc = transientDocument(rlc ? [voltage('V1', 'p', '0', 1), resistor('R1', 'p', 'm', 20), inductor('L1', 'm', 'n', .1), capacitor('C1', 'n', '0', 100e-6)] : [voltage('V1', 'p', '0', 1), resistor('R1', 'p', 'n', 1000), inductor('L1', 'n', '0', 1)]);
    doc = addChannel(doc); doc = addChannel(doc);
    const netPairs = rlc ? [['p', '0'], ['p', 'm'], ['m', 'n'], ['n', '0']] : [['p', '0'], ['p', 'n'], ['n', '0'], ['p', 'p']];
    doc.channels = doc.channels.map((c, i) => ({ ...c, positive: junction(netPairs[i][0]), negative: junction(netPairs[i][1]) }));
    const result = transient(doc, { endTime: .01, timeStep: .00002, method: 'trapezoidal' }), signals = [...createSignals(doc, result).values()];
    result.times.forEach((_, i) => near(signals[0].valueAtIndex(i), signals.slice(1).reduce((sum, s) => sum + s.valueAtIndex(i), 0), 1e-8));
    if (rlc) near(sampleAt(signals[3], .005)!, 1 - Math.exp(-.5) * (Math.cos(1.5) + Math.sin(1.5) / 3), .00005);
    else near(sampleAt(signals[2], .001)!, Math.exp(-1), .00005);
  });
});
