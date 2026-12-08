import { getDefinition } from '../src/domain/catalog';
import { createDocument, pinEndpoint } from '../src/domain/document';
import type { CircuitDocument, ComponentKind } from '../src/domain/types';

export interface ElementSpec { id: string; kind: ComponentKind; a: string; b: string; value?: number }

/** Test-only circuit builder: every declared terminal gets an explicit wire to its net junction. */
export function dcDocument(specs: ElementSpec[], ground = true): CircuitDocument {
  const doc = createDocument();
  doc.id = 'analytical-fixture';
  doc.title = 'Independent analytical fixture';
  const nodeIds = [...new Set(specs.flatMap(s => [s.a, s.b]))];
  if (ground && !nodeIds.includes('0')) nodeIds.push('0');
  doc.junctions = nodeIds.map((id, index) => ({ id: `net-${id}`, position: { x: index * 120, y: 300 } }));
  for (const [index, spec] of specs.entries()) {
    const definition = getDefinition(spec.kind);
    const parameters = Object.fromEntries(definition.parameters.map(p => [p.key, p.defaultValue]));
    if (spec.value !== undefined && definition.parameters[0]) parameters[definition.parameters[0].key] = spec.value;
    doc.components.push({ id: spec.id, kind: spec.kind, label: spec.id, position: { x: 100 + index * 120, y: 100 }, rotation: 0, parameters, modelId: definition.modelId, modelVersion: 1 });
    definition.pins.forEach((pin, terminal) => {
      doc.wires.push({ id: `wire-${spec.id}-${pin.id}`, from: pinEndpoint(spec.id, pin.id), to: { type: 'junction', junctionId: `net-${terminal === 0 ? spec.a : spec.b}` }, waypoints: [] });
    });
  }
  if (ground) {
    doc.components.push({ id: 'GND', kind: 'ground', label: 'GND', position: { x: 0, y: 400 }, rotation: 0, parameters: {}, modelId: 'ground.ideal', modelVersion: 1 });
    doc.wires.push({ id: 'wire-ground', from: pinEndpoint('GND', 'ref'), to: { type: 'junction', junctionId: 'net-0' }, waypoints: [] });
  }
  return doc;
}

export const basicSpecs: ElementSpec[] = [
  { id: 'V1', kind: 'dc-source', a: 'p', b: '0', value: 10 },
  { id: 'R1', kind: 'resistor', a: 'p', b: '0', value: 1000 },
];

export function pinNode(doc: CircuitDocument, componentId: string, pinId = 'a'): string {
  const endpoint = doc.wires.find(w => w.from.type === 'pin' && w.from.componentId === componentId && w.from.pinId === pinId)?.to;
  if (!endpoint || endpoint.type !== 'junction') throw new Error('Fixture terminal missing');
  return endpoint.junctionId;
}
