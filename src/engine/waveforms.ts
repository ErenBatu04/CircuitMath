import { finite } from './linear';
import type { NetlistElement } from './types';

const turn = 2 * Math.PI;
const fraction = (value: number) => ((value % 1) + 1) % 1;
/** Phase in radians, SI seconds; square is right-continuous, triangle starts at zero rising. */
export function sourceValue(element: NetlistElement, time: number): number {
  if (element.kind === 'dc-source') return finite(element.parameters.voltage);
  if (element.kind === 'current-source') return finite(element.parameters.current);
  const p = element.parameters, angle = finite(turn * p.frequency * time + p.phase);
  let u = fraction(angle / turn);
  const duty = p.duty ?? .5;
  const epsilon = 32 * Number.EPSILON * Math.max(1, Math.abs(angle / turn));
  if (u < epsilon || 1 - u < epsilon) u = 0;
  if (Math.abs(u - duty) < epsilon) u = duty;
  const wave = (p.waveform ?? 0) === 1 ? (u < duty ? 1 : -1) : (p.waveform ?? 0) === 2 ? 2 / Math.PI * Math.asin(Math.sin(angle)) : Math.sin(angle);
  return finite(p.offset + p.amplitude * wave);
}

/** Next actual source discontinuity/corner, bounded without constructing an unbounded event array. */
export function nextSourceEvent(elements: NetlistElement[], time: number, end: number): number | null {
  let next = Infinity;
  for (const element of elements) {
    if (element.kind !== 'ac-source' && element.kind !== 'ac-current-source') continue;
    const p = element.parameters, waveform = p.waveform ?? 0;
    if (waveform === 0) continue;
    const shifts = waveform === 1 ? [0, p.duty ?? .5] : [.25, .75];
    const phase = p.phase / turn;
    for (const shift of shifts) {
      const cycle = time * p.frequency + phase - shift;
      let event = (Math.floor(cycle) + 1 + shift - phase) / p.frequency;
      const epsilon = 64 * Number.EPSILON * Math.max(Math.abs(time), 1 / p.frequency);
      if (event <= time + epsilon) event += 1 / p.frequency;
      if (event <= end + epsilon && event < next) next = event;
    }
  }
  return next === Infinity ? null : Math.min(end, next);
}
