import { describe, expect, it } from 'vitest';
import { labelLayout, SIDE_LABEL_OFFSET } from '../src/components/labelLayout';
import { CATALOG, rotatePoint } from '../src/domain/catalog';
import { buildSchematicSvg } from '../src/export/schematic';
import { addComponent, createDocument } from '../src/domain/document';

describe('component label layout (Phase 10 overlap fix)', () => {
  it('keeps horizontal parts above/below and moves vertical two-terminal parts to the side', () => {
    const resistor = CATALOG.find(d => d.kind === 'resistor')!;
    const horizontal = labelLayout(resistor.pins.map(p => rotatePoint(p.position, 0)), 33);
    expect(horizontal).toMatchObject({ side: false, label: { x: 0, y: -41, anchor: 'middle' }, value: { x: 0, y: 48, anchor: 'middle' } });
    for (const rotation of [90, 270] as const) {
      const vertical = labelLayout(resistor.pins.map(p => rotatePoint(p.position, rotation)), 50);
      expect(vertical.side).toBe(true);
      expect(vertical.label).toEqual({ x: SIDE_LABEL_OFFSET, y: -4, anchor: 'start' });
      expect(vertical.value.anchor).toBe('start');
    }
  });

  it('keeps multi-terminal parts with off-axis pins in the original layout', () => {
    const npn = CATALOG.find(d => d.kind === 'npn')!;
    expect(labelLayout(npn.pins.map(p => rotatePoint(p.position, 90)), 40).side).toBe(false);
  });

  it('places vertical labels beside the symbol in the exported schematic and widens the bounds', () => {
    let doc = addComponent(createDocument(), 'resistor', { x: 100, y: 100 });
    doc = { ...doc, components: doc.components.map(c => ({ ...c, rotation: 90 as const })) };
    const { svg } = buildSchematicSvg(doc, { background: 'white', probes: false });
    expect(svg).toContain(`x="${SIDE_LABEL_OFFSET}" y="-4" text-anchor="start"`);
  });
});
