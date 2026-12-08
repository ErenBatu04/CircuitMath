import { getDefinition } from '../domain/catalog';
import { electricalKey, endpointKey, pinEndpoint } from '../domain/document';
import type { CircuitDocument } from '../domain/types';

export interface TopologyDiagnostic { code: 'missing-ground' | 'unconnected-pin' | 'model-unavailable'; message: string; componentId?: string }
export interface TopologyNetlist {
  version: 1; documentId: string; revision: number; simulationRevision: string;
  referenceNodeId: string | null;
  nodes: { id: string; terminals: string[] }[];
  elements: { id: string; kind: string; label: string; modelId: string; modelVersion: number; parameters: Record<string, number>; terminals: Record<string, string> }[];
  diagnostics: TopologyDiagnostic[];
  simulationReady: boolean;
}
/** Topology and catalog capability checks only; numerical validation belongs to the engine. */
export function compileNetlist(doc: CircuitDocument): TopologyNetlist {
  const parents = new Map<string, string>();
  const find = (key: string): string => { const parent = parents.get(key); if (!parent) throw new Error(`Geçersiz bağlantı ucu: ${key}`); if (parent === key) return key; const root = find(parent); parents.set(key, root); return root; };
  const union = (a: string, b: string) => { const aa = find(a), bb = find(b); if (aa !== bb) parents.set(aa < bb ? bb : aa, aa < bb ? aa : bb); };
  const groundPins: string[] = [], diagnostics: TopologyDiagnostic[] = [];
  for (const component of doc.components) {
    const definition = getDefinition(component.kind);
    for (const pin of definition.pins) { const key = endpointKey(pinEndpoint(component.id, pin.id)); parents.set(key, key); if (component.kind === 'ground') groundPins.push(key); }
  }
  doc.junctions.forEach(j => { const key = endpointKey({ type: 'junction', junctionId: j.id }); parents.set(key, key); });
  doc.wires.forEach(w => union(endpointKey(w.from), endpointKey(w.to)));
  groundPins.slice(1).forEach(pin => union(groundPins[0], pin));
  const groups = new Map<string, string[]>();
  [...parents.keys()].sort().forEach(key => { const root = find(key); groups.set(root, [...(groups.get(root) ?? []), key]); });
  const groundRoot = groundPins.length ? find(groundPins[0]) : null;
  const nodeMap = new Map<string, string>();
  let nextNode = 1;
  const nodes = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([root, terminals]) => {
    const id = root === groundRoot ? '0' : `n${nextNode++}`;
    terminals.forEach(key => nodeMap.set(key, id));
    return { id, terminals };
  });
  if (!groundPins.length) diagnostics.push({ code: 'missing-ground', message: 'Devrede toprak referansı yok.' });
  const wired = new Set(doc.wires.flatMap(w => [endpointKey(w.from), endpointKey(w.to)]));
  const elements = doc.components.filter(c => c.kind !== 'ground').map(component => {
    const definition = getDefinition(component.kind);
    definition.pins.forEach(pin => { if (!wired.has(endpointKey(pinEndpoint(component.id, pin.id)))) diagnostics.push({ code: 'unconnected-pin', componentId: component.id, message: `${component.label} · ${pin.label} bağlı değil.` }); });
    if (definition.simulationStatus === 'unavailable' || (doc.analysisSettings.type === 'dc' && definition.simulationStatus !== 'dc')) diagnostics.push({ code: 'model-unavailable', componentId: component.id, message: `${component.label}: seçili analiz modeli henüz desteklenmiyor; transient analizi seçin.` });
    return { id: component.id, kind: component.kind, label: component.label, modelId: component.modelId, modelVersion: component.modelVersion, parameters: { ...component.parameters }, terminals: Object.fromEntries(definition.pins.map(pin => [pin.id, nodeMap.get(endpointKey(pinEndpoint(component.id, pin.id)))!])) };
  });
  return { version: 1, documentId: doc.id, revision: doc.revision, simulationRevision: electricalKey(doc), referenceNodeId: groundRoot ? '0' : null, nodes, elements, diagnostics, simulationReady: diagnostics.length === 0 && elements.length > 0 };
}
