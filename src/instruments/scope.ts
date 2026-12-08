import { electricalKey, endpointKey, endpointPosition } from '../domain/document';
import type { CircuitDocument, ProbeTarget, ScopeChannel } from '../domain/types';
import type { DCResult } from '../engine/types';
import type { TransientResult } from '../engine/transient-types';

export type ScopeResult = DCResult | TransientResult;

/** A view of two original node series. No per-channel voltage array is allocated. */
export interface Signal {
  readonly times: readonly number[];
  readonly dc: boolean;
  readonly positiveNodeId: string;
  readonly negativeNodeId: string;
  valueAtIndex(index: number): number;
}
export interface Measurements {
  min: number; max: number; peakToPeak: number; mean: number; rms: number;
  frequency: number | null; period: number | null;
  start: number; end: number; duration: number;
}
export interface SignalPoint { time: number; value: number }

// DC has no sampled time domain. This shared extent is solely a constant-line
// display coordinate; consumers must label it DC rather than elapsed seconds.
const DC_DISPLAY_TIMES: readonly number[] = Object.freeze([0, 1]);
interface ResultIndex {
  terminals: Map<string, string>;
  timesValid: boolean;
  validNodes: Map<string, boolean>;
  validPairs: Map<string, boolean>;
}
const indices = new WeakMap<ScopeResult, ResultIndex>();

function indexResult(result: ScopeResult): ResultIndex {
  const cached = indices.get(result);
  if (cached) return cached;
  const terminals = new Map<string, string>();
  result.trace?.nodeMapping?.forEach(node => node.terminals.forEach(terminal => terminals.set(terminal, node.nodeId)));
  let timesValid = true;
  if ('analysis' in result) {
    timesValid = result.times.length > 0;
    for (let i = 0; timesValid && i < result.times.length; i++) {
      timesValid = Number.isFinite(result.times[i]) && (i === 0 || result.times[i] > result.times[i - 1]);
    }
  }
  const indexed = { terminals, timesValid, validNodes: new Map<string, boolean>(), validPairs: new Map<string, boolean>() };
  indices.set(result, indexed);
  return indexed;
}

/** Resolve every attachment through the accepted result's electrical node IDs. */
export function resolveProbeNode(document: CircuitDocument, result: ScopeResult, target: ProbeTarget | null): string | null {
  if (!target) return null;
  const endpoint = target.type === 'wire' ? document.wires.find(wire => wire.id === target.wireId)?.from : target;
  if (!endpoint || !endpointPosition(document, endpoint)) return null;
  return indexResult(result).terminals.get(endpointKey(endpoint)) ?? null;
}

function signalFor(document: CircuitDocument, result: ScopeResult, channel: ScopeChannel, index: ResultIndex): Signal | null {
  const positiveNodeId = resolveProbeNode(document, result, channel.positive);
  const negativeNodeId = resolveProbeNode(document, result, channel.negative);
  if (!positiveNodeId || !negativeNodeId || !index.timesValid || result.status !== 'success') return null;
  if ('analysis' in result) {
    const validNode = (id: string): boolean => {
      const known = index.validNodes.get(id);
      if (known !== undefined) return known;
      const series = result.nodeVoltages[id];
      const valid = !!series && series.length === result.times.length && series.every(Number.isFinite);
      index.validNodes.set(id, valid);
      return valid;
    };
    if (!validNode(positiveNodeId) || !validNode(negativeNodeId)) return null;
    const positive = result.nodeVoltages[positiveNodeId], negative = result.nodeVoltages[negativeNodeId];
    const pairKey = JSON.stringify([positiveNodeId, negativeNodeId]);
    let validPair = index.validPairs.get(pairKey);
    if (validPair === undefined) {
      validPair = positive.every((value, i) => Number.isFinite(value - negative[i]));
      index.validPairs.set(pairKey, validPair);
    }
    if (!validPair) return null;
    return { times: result.times, dc: false, positiveNodeId, negativeNodeId, valueAtIndex: i => positive[i] - negative[i] };
  }
  const value = result.nodeVoltages[positiveNodeId] - result.nodeVoltages[negativeNodeId];
  if (!Number.isFinite(value)) return null;
  return { times: DC_DISPLAY_TIMES, dc: true, positiveNodeId, negativeNodeId, valueAtIndex: () => value };
}

/** Build all channel views from one result; never calls the simulation engine. */
export function createSignals(document: CircuitDocument, result: ScopeResult | null, channels: readonly ScopeChannel[] = document.channels): Map<string, Signal> {
  const signals = new Map<string, Signal>();
  if (!result || result.status !== 'success' || result.documentId !== document.id || result.simulationRevision !== electricalKey(document)) return signals;
  const index = indexResult(result);
  for (const channel of channels) {
    const signal = signalFor(document, result, channel, index);
    if (signal) signals.set(channel.id, signal);
  }
  return signals;
}
export function createSignal(document: CircuitDocument, result: ScopeResult | null, channel: ScopeChannel): Signal | null {
  return createSignals(document, result, [channel]).get(channel.id) ?? null;
}

/** First index whose time is >= t. Works for irregular sample spacing. */
function lowerBound(times: readonly number[], t: number): number {
  let lo = 0, hi = times.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (times[mid] < t) lo = mid + 1; else hi = mid; }
  return lo;
}

/** Linear interpolation on original samples; no extrapolation beyond the result. */
export function sampleAt(signal: Signal, time: number): number | null {
  const times = signal.times;
  if (!times.length || !Number.isFinite(time) || time < times[0] || time > times[times.length - 1]) return null;
  const right = lowerBound(times, time);
  if (right === 0 || times[right] === time) return signal.valueAtIndex(right);
  const left = right - 1, fraction = (time - times[left]) / (times[right] - times[left]);
  return signal.valueAtIndex(left) * (1 - fraction) + signal.valueAtIndex(right) * fraction;
}

function windowFor(signal: Signal, start?: number, end?: number): [number, number] | null {
  const times = signal.times;
  if (!times.length) return null;
  const a = Math.max(times[0], start ?? times[0]), b = Math.min(times[times.length - 1], end ?? times[times.length - 1]);
  return Number.isFinite(a) && Number.isFinite(b) && a <= b ? [a, b] : null;
}

/** Visit clipped endpoints and every original interior sample, without a copy. */
function visitWindow(signal: Signal, start: number, end: number, visit: (time: number, value: number) => void): void {
  visit(start, sampleAt(signal, start)!);
  const first = lowerBound(signal.times, start);
  for (let i = first; i < signal.times.length && signal.times[i] < end; i++) {
    if (signal.times[i] > start) visit(signal.times[i], signal.valueAtIndex(i));
  }
  if (end > start) visit(end, sampleAt(signal, end)!);
}

/**
 * Conservative fundamental estimate: three hysteresis-qualified rising
 * midrange crossings, stable cycle lengths and amplitudes, and >= 12 actual
 * intervals per period. Unresolved/aperiodic/DC waveforms return null.
 * A sampled signal alone cannot prove absence of aliasing before sampling.
 */
function estimatePeriod(signal: Signal, start: number, end: number, min: number, max: number): number | null {
  const range = max - min;
  if (signal.dc || range <= Math.max(1e-10, Math.max(Math.abs(min), Math.abs(max)) * 1e-7)) return null;
  const threshold = min / 2 + max / 2, low = threshold - range * .05;
  const crossings: number[] = [], amplitudes: number[] = [];
  let previousTime = start, previousValue = sampleAt(signal, start)!, armed = previousValue <= threshold;
  let cycleMin = previousValue, cycleMax = previousValue, maxStep = 0;
  visitWindow(signal, start, end, (time, value) => {
    maxStep = Math.max(maxStep, time - previousTime);
    cycleMin = Math.min(cycleMin, value); cycleMax = Math.max(cycleMax, value);
    if (value <= low) armed = true;
    if (armed && previousValue <= threshold && value > threshold) {
      const crossing = previousTime + (time - previousTime) * (threshold - previousValue) / (value - previousValue);
      if (crossings.length) amplitudes.push(cycleMax - cycleMin);
      crossings.push(crossing); armed = false; cycleMin = value; cycleMax = value;
    }
    previousTime = time; previousValue = value;
  });
  if (crossings.length < 3) return null;
  const periods = crossings.slice(1).map((time, i) => time - crossings[i]);
  const period = periods.reduce((sum, value) => sum + value, 0) / periods.length;
  if (!(period > 0) || maxStep > period / 12 || periods.some(value => Math.abs(value - period) > period * .03)) return null;
  const amplitude = amplitudes.reduce((sum, value) => sum + value, 0) / amplitudes.length;
  if (amplitudes.some(value => Math.abs(value - amplitude) > amplitude * .1)) return null;
  return period;
}

/**
 * Original samples define a piecewise linear waveform. Mean uses exact linear
 * segment area; RMS integrates its square exactly (a²+ab+b²)·dt/3, including
 * interpolated window boundaries. This is time weighted for irregular times.
 */
export function measure(signal: Signal, start?: number, end?: number): Measurements | null {
  const window = windowFor(signal, start, end);
  if (!window) return null;
  const [a, b] = window, initial = sampleAt(signal, a)!;
  let min = initial, max = initial, valid = Number.isFinite(initial);
  visitWindow(signal, a, b, (time, value) => {
    valid = valid && Number.isFinite(value);
    min = Math.min(min, value); max = Math.max(max, value);
  });
  const duration = b - a;
  if (!valid || !Number.isFinite(duration) || !Number.isFinite(max - min)) return null;
  // Normalize before squaring or multiplying by dt. Finite voltages such as
  // 1e200 therefore retain a finite RMS rather than overflowing at v².
  const scale = Math.max(Math.abs(min), Math.abs(max));
  let normalizedMean = 0, normalizedSquare = 0, previousTime = a;
  let previousValue = scale > 0 ? initial / scale : 0;
  if (duration > 0 && scale > 0) visitWindow(signal, a, b, (time, value) => {
    const next = value / scale, weight = (time - previousTime) / duration;
    normalizedMean += weight * (previousValue / 2 + next / 2);
    normalizedSquare += weight * (previousValue * previousValue + previousValue * next + next * next) / 3;
    previousTime = time; previousValue = next;
  });
  const mean = duration > 0 ? Math.max(min / (scale || 1), Math.min(max / (scale || 1), normalizedMean)) * scale : initial;
  const rms = duration > 0 ? Math.sqrt(Math.max(0, Math.min(1, normalizedSquare))) * scale : Math.abs(initial);
  if (!Number.isFinite(mean) || !Number.isFinite(rms)) return null;
  const period = estimatePeriod(signal, a, b, min, max);
  return { min, max, peakToPeak: max - min, mean, rms, frequency: period === null ? null : 1 / period, period, start: a, end: b, duration };
}

/**
 * Screen-only min/max envelope: retain first, min, max and last in chronological
 * order per time bucket. O(samples + buckets), <= 4*buckets+2 output vertices.
 * Short pulses and extrema survive; measurements never consume this output.
 */
export function reduceSignal(signal: Signal, start: number, end: number, buckets = 800): SignalPoint[] {
  const window = windowFor(signal, start, end);
  if (!window) return [];
  const [a, b] = window;
  const count = Number.isFinite(buckets) ? Math.max(1, Math.floor(buckets)) : 800;
  if (a === b) return [{ time: a, value: sampleAt(signal, a)! }];
  const output: SignalPoint[] = [];
  let bucket = -1, first: SignalPoint | null = null, last: SignalPoint | null = null, min: SignalPoint | null = null, max: SignalPoint | null = null;
  const flush = () => {
    if (!first || !last || !min || !max) return;
    const points = [first, min, max, last].sort((x, y) => x.time - y.time);
    for (const point of points) if (output[output.length - 1]?.time !== point.time) output.push(point);
  };
  visitWindow(signal, a, b, (time, value) => {
    const nextBucket = Math.min(count - 1, Math.floor((time - a) / (b - a) * count));
    const point = { time, value };
    if (nextBucket !== bucket) { flush(); bucket = nextBucket; first = last = min = max = point; }
    else { last = point; if (value < min!.value) min = point; if (value > max!.value) max = point; }
  });
  flush();
  return output;
}
