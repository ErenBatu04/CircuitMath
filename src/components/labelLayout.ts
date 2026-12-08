import type { Point } from '../domain/types';

export interface LabelSlot { x: number; y: number; anchor: 'middle' | 'start' }
export interface LabelLayout { label: LabelSlot; value: LabelSlot; side: boolean }

/** Horizontal distance of side labels from the component centre (canvas units). */
export const SIDE_LABEL_OFFSET = 24;

/**
 * Where a component's reference label and value text go. Components whose pins all lie on the
 * vertical axis (vertical two-terminal parts, ground) get wires from above/below, so their texts
 * are placed to the right instead of on the wire path. Everything else keeps the original
 * above/below placement. Purely visual: pins, geometry and the netlist are unaffected.
 */
export function labelLayout(rotatedPins: Point[], halfHeight: number): LabelLayout {
  const side = rotatedPins.length > 0 && rotatedPins.every(p => Math.abs(p.x) < 1);
  return side
    ? { side, label: { x: SIDE_LABEL_OFFSET, y: -4, anchor: 'start' }, value: { x: SIDE_LABEL_OFFSET, y: 12, anchor: 'start' } }
    : { side, label: { x: 0, y: -halfHeight - 8, anchor: 'middle' }, value: { x: 0, y: halfHeight + 15, anchor: 'middle' } };
}
