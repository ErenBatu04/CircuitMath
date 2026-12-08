import { dcDocument, type ElementSpec } from './dc-fixtures';
import { compileNetlist } from '../src/compiler/netlist';
import type { CircuitDocument, ComponentKind } from '../src/domain/types';

export interface TransientSpec extends ElementSpec { parameters?: Record<string, number> }
/** Test-only topology builder; expected values below come from independent circuit equations. */
export function transientDocument(specs: TransientSpec[]): CircuitDocument {
  const doc = dcDocument(specs);
  for (const spec of specs) if (spec.parameters) Object.assign(doc.components.find(c => c.id === spec.id)!.parameters, spec.parameters);
  return doc;
}
export const resistor = (id: string, a: string, b: string, value: number): TransientSpec => ({ id, kind: 'resistor', a, b, value });
export const voltage = (id: string, a: string, b: string, value: number): TransientSpec => ({ id, kind: 'dc-source', a, b, value });
export const capacitor = (id: string, a: string, b: string, value: number, initialVoltage = 0): TransientSpec => ({ id, kind: 'capacitor', a, b, value, parameters: { initialVoltage } });
export const inductor = (id: string, a: string, b: string, value: number, initialCurrent = 0): TransientSpec => ({ id, kind: 'inductor', a, b, value, parameters: { initialCurrent } });
export const ac = (id: string, a: string, b: string, amplitude = 5, frequency = 50, phase = 0, offset = 0, waveform = 0): TransientSpec => ({ id, kind: 'ac-source', a, b, parameters: { amplitude, frequency, phase, offset, waveform, duty: .5 } });
export const diode = (id: string, a: string, b: string, kind: ComponentKind = 'diode', parameters: Record<string, number> = {}): TransientSpec => ({ id, kind, a, b, parameters: { diodeModel: 0, ...parameters } });
export function nodeFor(doc: CircuitDocument, componentId: string, pinId = 'a'): string {
  return compileNetlist(doc).elements.find(e => e.id === componentId)!.terminals[pinId];
}
export function scalarBisection(fn: (x: number) => number, low: number, high: number): number {
  if (fn(low) * fn(high) > 0) throw new Error('Independent scalar bracket invalid');
  for (let i = 0; i < 150; i++) {
    const middle = (low + high) / 2;
    if (fn(middle) > 0) high = middle; else low = middle;
  }
  return (low + high) / 2;
}
