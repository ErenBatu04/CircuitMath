import { CATALOG, getDefinition, rotatePoint, validateParameters } from './catalog';
import { validateAnalysisSettings } from './analysis';
import { GRID_SIZE, type CircuitDocument, type ComponentKind, type Endpoint, type Point, type Rotation, type ScopeChannel, type ProbeTarget } from './types';

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
export const snap = (point: Point): Point => ({ x: Math.round(point.x / GRID_SIZE) * GRID_SIZE, y: Math.round(point.y / GRID_SIZE) * GRID_SIZE });
export const endpointKey = (endpoint: Endpoint): string => endpoint.type === 'pin' ? `pin:${endpoint.componentId}:${endpoint.pinId}` : `junction:${endpoint.junctionId}`;
export const pinEndpoint = (componentId: string, pinId: string): Endpoint => ({ type: 'pin', componentId, pinId });
function channelColor(ordinal: number): string {
  const hue = (ordinal * 137.508) % 360, saturation = .72, lightness = .65;
  const a = saturation * Math.min(lightness, 1 - lightness);
  const component = (n: number) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${component(0)}${component(8)}${component(4)}`;
}
export function createChannel(ordinal: number): ScopeChannel {
  const colors = ['#38bdf8', '#fbbf24', '#c084fc', '#34d399', '#fb7185', '#fb923c', '#a3e635', '#e879f9'];
  return { id: newId('ch'), ordinal, name: `CH${ordinal}`, color: colors[ordinal - 1] ?? channelColor(ordinal), visible: true, voltsPerDiv: 2, offset: 0, lineStyle: (['solid', 'dashed', 'dotted'] as const)[Math.floor((ordinal - 1) / colors.length) % 3], positive: null, negative: null };
}
export function addChannel(doc: CircuitDocument): CircuitDocument {
  return { ...doc, channels: [...doc.channels, createChannel(doc.nextChannelOrdinal)], nextChannelOrdinal: doc.nextChannelOrdinal + 1 };
}
export function probePosition(doc: CircuitDocument, target: ProbeTarget): Point | null {
  if (target.type !== 'wire') return endpointPosition(doc, target);
  const wire = doc.wires.find(w => w.id === target.wireId);
  if (!wire) return null;
  const points = wirePoints(doc, wire.id);
  return points.length > 1 ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : null;
}
export function updateChannel(doc: CircuitDocument, id: string, patch: Partial<ScopeChannel>): CircuitDocument {
  const channel = doc.channels.find(c => c.id === id);
  if (!channel) return doc;
  const next = { ...channel, ...patch, id: channel.id, ordinal: channel.ordinal };
  if (!validChannelSettings(next)) throw new Error('Geçersiz kanal ayarı');
  for (const target of [next.positive, next.negative]) if (target !== null && !probePosition(doc, target)) throw new Error('Geçersiz prob bağlantısı');
  return { ...doc, channels: doc.channels.map(c => c.id === id ? next : c) };
}
function validChannelSettings(c: ScopeChannel): boolean {
  return typeof c.name === 'string' && c.name.trim().length > 0 && c.name.length <= 80 && /^#[0-9a-f]{6}$/i.test(c.color) && typeof c.visible === 'boolean' && Number.isFinite(c.voltsPerDiv) && c.voltsPerDiv > 0 && Number.isFinite(c.offset) && ['solid', 'dashed', 'dotted'].includes(c.lineStyle) && Number.isSafeInteger(c.ordinal) && c.ordinal > 0;
}
export const removeChannel = (doc: CircuitDocument, id: string): CircuitDocument => ({ ...doc, channels: doc.channels.filter(c => c.id !== id) });
export const setProbe = (doc: CircuitDocument, id: string, polarity: 'positive' | 'negative', target: ProbeTarget | null): CircuitDocument => updateChannel(doc, id, { [polarity]: target });
export function createDocument(): CircuitDocument {
  return { schemaVersion: 1, id: newId('doc'), title: 'Adsız devre', revision: 0, components: [], junctions: [], wires: [], analysisSettings: { type: 'dc', reference: 'ground' }, channels: [createChannel(1), createChannel(2)], nextChannelOrdinal: 3 };
}
export function endpointPosition(doc: CircuitDocument, endpoint: Endpoint): Point | null {
  if (endpoint.type === 'junction') return doc.junctions.find(j => j.id === endpoint.junctionId)?.position ?? null;
  const component = doc.components.find(c => c.id === endpoint.componentId);
  if (!component) return null;
  const pin = getDefinition(component.kind).pins.find(p => p.id === endpoint.pinId);
  if (!pin) return null;
  const local = rotatePoint(pin.position, component.rotation);
  return { x: component.position.x + local.x, y: component.position.y + local.y };
}
export function addComponent(doc: CircuitDocument, kind: ComponentKind, position: Point): CircuitDocument {
  const definition = getDefinition(kind);
  let index = 1;
  while (doc.components.some(c => c.label === `${definition.prefix}${index}`)) index++;
  return { ...doc, components: [...doc.components, { id: newId('c'), kind, label: `${definition.prefix}${index}`, position: snap(position), rotation: 0, parameters: Object.fromEntries(definition.parameters.map(p => [p.key, p.defaultValue])), modelId: definition.modelId, modelVersion: 1 }] };
}
export function connect(doc: CircuitDocument, from: Endpoint, to: Endpoint, waypoints: Point[] = []): CircuitDocument {
  if (!endpointPosition(doc, from) || !endpointPosition(doc, to)) throw new Error('Geçersiz bağlantı ucu');
  if (endpointKey(from) === endpointKey(to)) return doc;
  if (doc.wires.some(w => (endpointKey(w.from) === endpointKey(from) && endpointKey(w.to) === endpointKey(to)) || (endpointKey(w.to) === endpointKey(from) && endpointKey(w.from) === endpointKey(to)))) return doc;
  return { ...doc, wires: [...doc.wires, { id: newId('w'), from, to, waypoints: waypoints.map(snap) }] };
}
export function wirePoints(doc: CircuitDocument, wireId: string): Point[] {
  const wire = doc.wires.find(w => w.id === wireId);
  if (!wire) return [];
  const from = endpointPosition(doc, wire.from), to = endpointPosition(doc, wire.to);
  if (!from || !to) return [];
  return [from, ...(wire.waypoints.length ? wire.waypoints : [{ x: to.x, y: from.y }]), to];
}
export function nearestWirePoint(doc: CircuitDocument, wireId: string, point: Point): { point: Point; segment: number } {
  const points = wirePoints(doc, wireId);
  let best = { point, segment: 0, distance: Infinity };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const projection = { x: a.x + t * dx, y: a.y + t * dy };
    const distance = Math.hypot(point.x - projection.x, point.y - projection.y);
    if (distance < best.distance) best = { point: projection, segment: i, distance };
  }
  return { point: best.point, segment: best.segment };
}
export function splitWire(doc: CircuitDocument, wireId: string, point: Point, junctionId = newId('j')): { document: CircuitDocument; endpoint: Endpoint } {
  const wire = doc.wires.find(w => w.id === wireId);
  if (!wire) throw new Error('Kablo bulunamadı');
  const nearest = nearestWirePoint(doc, wireId, point), points = wirePoints(doc, wireId);
  if (Math.hypot(nearest.point.x - points[0].x, nearest.point.y - points[0].y) < .01) return { document: doc, endpoint: wire.from };
  const last = points[points.length - 1];
  if (Math.hypot(nearest.point.x - last.x, nearest.point.y - last.y) < .01) return { document: doc, endpoint: wire.to };
  const endpoint: Endpoint = { type: 'junction', junctionId };
  return { endpoint, document: { ...doc, junctions: [...doc.junctions, { id: junctionId, position: nearest.point }], wires: [
    ...doc.wires.filter(w => w.id !== wireId),
    { ...wire, to: endpoint, waypoints: points.slice(1, nearest.segment + 1) },
    { id: newId('w'), from: endpoint, to: wire.to, waypoints: points.slice(nearest.segment + 1, -1) },
  ] } };
}
export function moveComponents(doc: CircuitDocument, ids: string[], delta: Point): CircuitDocument {
  return { ...doc, components: doc.components.map(c => ids.includes(c.id) ? { ...c, position: snap({ x: c.position.x + delta.x, y: c.position.y + delta.y }) } : c), junctions: doc.junctions.map(j => ids.includes(j.id) ? { ...j, position: snap({ x: j.position.x + delta.x, y: j.position.y + delta.y }) } : j) };
}
export function rotateComponents(doc: CircuitDocument, ids: string[]): CircuitDocument {
  return { ...doc, components: doc.components.map(c => ids.includes(c.id) ? { ...c, rotation: ((c.rotation + 90) % 360) as Rotation } : c) };
}
export function updateParameters(doc: CircuitDocument, id: string, parameters: Record<string, number>): CircuitDocument {
  const component = doc.components.find(c => c.id === id);
  if (!component) throw new Error('Komponent bulunamadı');
  const errors = validateParameters(component.kind, parameters);
  if (errors.length) throw new Error(errors.join('; '));
  return { ...doc, components: doc.components.map(c => c.id === id ? { ...c, parameters: { ...parameters } } : c) };
}
export function deleteSelection(doc: CircuitDocument, ids: string[]): CircuitDocument {
  const removed = (e: Endpoint) => e.type === 'pin' ? ids.includes(e.componentId) : ids.includes(e.junctionId);
  const wires = doc.wires.filter(w => !ids.includes(w.id) && !removed(w.from) && !removed(w.to));
  const clean = (e: ProbeTarget | null) => e && (e.type === 'wire' ? wires.some(w => w.id === e.wireId) : !removed(e)) ? e : null;
  return { ...doc, components: doc.components.filter(c => !ids.includes(c.id)), junctions: doc.junctions.filter(j => !ids.includes(j.id)), wires, channels: doc.channels.map(c => ({ ...c, positive: clean(c.positive), negative: clean(c.negative) })) };
}
export interface Clipboard { components: CircuitDocument['components']; junctions: CircuitDocument['junctions']; wires: CircuitDocument['wires'] }
export function copySelection(doc: CircuitDocument, ids: string[]): Clipboard {
  const components = doc.components.filter(c => ids.includes(c.id));
  const allowedJunctions = new Set(doc.junctions.filter(j => ids.includes(j.id)).map(j => j.id));
  // Traverse wires through junctions, stopping at unselected components.
  let changed = true;
  while (changed) {
    changed = false;
    for (const wire of doc.wires) {
      for (const [a, b] of [[wire.from, wire.to], [wire.to, wire.from]]) {
        if (a.type === 'junction' && !allowedJunctions.has(a.junctionId) && (b.type === 'pin' ? ids.includes(b.componentId) : allowedJunctions.has(b.junctionId))) { allowedJunctions.add(a.junctionId); changed = true; }
      }
    }
  }
  const inside = (e: Endpoint) => e.type === 'pin' ? ids.includes(e.componentId) : allowedJunctions.has(e.junctionId);
  const wires = doc.wires.filter(w => inside(w.from) && inside(w.to));
  const used = new Set(wires.flatMap(w => [w.from, w.to]).filter(e => e.type === 'junction').map(e => e.junctionId));
  return structuredClone({ components, wires, junctions: doc.junctions.filter(j => used.has(j.id)) });
}
export function pasteClipboard(doc: CircuitDocument, clipboard: Clipboard, offset: Point = { x: 40, y: 40 }): { document: CircuitDocument; ids: string[] } {
  const remap = new Map<string, string>();
  clipboard.components.forEach(c => remap.set(c.id, newId('c')));
  clipboard.junctions.forEach(j => remap.set(j.id, newId('j')));
  const endpoint = (e: Endpoint): Endpoint => e.type === 'pin' ? { ...e, componentId: remap.get(e.componentId)! } : { ...e, junctionId: remap.get(e.junctionId)! };
  let next = doc;
  const components = clipboard.components.map(c => {
    const withNew = addComponent(next, c.kind, { x: c.position.x + offset.x, y: c.position.y + offset.y });
    const created = withNew.components[withNew.components.length - 1];
    next = withNew;
    return { ...structuredClone(c), id: remap.get(c.id)!, label: created.label, position: created.position };
  });
  const junctions = clipboard.junctions.map(j => ({ ...j, id: remap.get(j.id)!, position: snap({ x: j.position.x + offset.x, y: j.position.y + offset.y }) }));
  return { ids: [...components.map(c => c.id), ...junctions.map(j => j.id)], document: { ...doc, components: [...doc.components, ...components], junctions: [...doc.junctions, ...junctions], wires: [...doc.wires, ...clipboard.wires.map(w => ({ ...w, id: newId('w'), from: endpoint(w.from), to: endpoint(w.to), waypoints: w.waypoints.map(p => ({ x: p.x + offset.x, y: p.y + offset.y })) }))] } };
}
export function electricalKey(doc: CircuitDocument): string {
  return JSON.stringify({ components: [...doc.components].sort((a, b) => a.id.localeCompare(b.id)).map(c => ({ id: c.id, kind: c.kind, modelId: c.modelId, modelVersion: c.modelVersion, parameters: Object.fromEntries(Object.entries(c.parameters).sort()) })), wires: [...doc.wires].map(w => [endpointKey(w.from), endpointKey(w.to)].sort()).sort(), junctions: doc.junctions.map(j => j.id).sort(), settings: doc.analysisSettings });
}
export const serializeDocument = (doc: CircuitDocument) => JSON.stringify(doc, null, 2);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export function parseDocument(json: string): CircuitDocument {
  if (json.length > 2_000_000) throw new Error('Devre dosyası çok büyük');
  const value: unknown = JSON.parse(json);
  if (!isRecord(value) || value.schemaVersion !== 1 || typeof value.id !== 'string' || typeof value.title !== 'string' || !Number.isSafeInteger(value.revision) || Number(value.revision) < 0 || !Array.isArray(value.components) || !Array.isArray(value.junctions) || !Array.isArray(value.wires)) throw new Error('Geçersiz devre belgesi veya sürüm');
  const point = (p: unknown) => isRecord(p) && typeof p.x === 'number' && Number.isFinite(p.x) && typeof p.y === 'number' && Number.isFinite(p.y);
  const ids = new Set<string>();
  const validId = (id: unknown) => { if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id) || ids.has(id)) throw new Error('Yinelenen veya geçersiz kimlik'); ids.add(id); };
  for (const c of value.components) {
    if (!isRecord(c) || !CATALOG.some(d => d.kind === c.kind) || typeof c.label !== 'string' || !point(c.position) || typeof c.rotation !== 'number' || ![0, 90, 180, 270].includes(c.rotation) || !isRecord(c.parameters)) throw new Error('Geçersiz komponent');
    const d = getDefinition(c.kind as ComponentKind);
    if (c.modelId !== d.modelId || c.modelVersion !== 1 || validateParameters(d.kind, c.parameters as Record<string, number>).length) throw new Error('Geçersiz model veya parametre');
    validId(c.id);
  }
  for (const j of value.junctions) { if (!isRecord(j) || !point(j.position)) throw new Error('Geçersiz düğüm'); validId(j.id); }
  const document = value as unknown as CircuitDocument;
  const validEndpoint = (e: unknown): e is Endpoint => isRecord(e) && ((e.type === 'pin' && typeof e.componentId === 'string' && typeof e.pinId === 'string') || (e.type === 'junction' && typeof e.junctionId === 'string')) && endpointPosition(document, e as unknown as Endpoint) !== null;
  for (const w of value.wires) {
    if (!isRecord(w) || !validEndpoint(w.from) || !validEndpoint(w.to) || !Array.isArray(w.waypoints) || !w.waypoints.every(point)) throw new Error('Geçersiz kablo');
    validId(w.id);
  }
  if (!validateAnalysisSettings(value.analysisSettings)) throw new Error('Geçersiz analiz ayarları');
  // Explicit compatibility migration for Phase 1–4 schemaVersion 1 documents.
  if (value.channels === undefined && isRecord(value.probes)) {
    const probes = value.probes;
    value.channels = ['ch1', 'ch2'].map((key, i) => {
      const c = probes[key];
      if (!isRecord(c) || !['positive', 'negative'].every(k => c[k] === null || validEndpoint(c[k]))) throw new Error('Geçersiz eski prob');
      return { ...createChannel(i + 1), positive: c.positive, negative: c.negative };
    });
    value.nextChannelOrdinal = 3;
    delete value.probes;
  }
  if (!Array.isArray(value.channels) || !Number.isSafeInteger(value.nextChannelOrdinal)) throw new Error('Geçersiz kanal listesi');
  const ordinals = new Set<number>();
  for (const c of value.channels) {
    if (!isRecord(c) || !validChannelSettings(c as unknown as ScopeChannel) || ordinals.has(c.ordinal as number)) throw new Error('Geçersiz kanal ayarı');
    validId(c.id); ordinals.add(c.ordinal as number);
    for (const key of ['positive', 'negative']) {
      const e = c[key];
      if (e !== null && !(validEndpoint(e) || (isRecord(e) && e.type === 'wire' && typeof e.wireId === 'string' && document.wires.some(w => w.id === e.wireId)))) throw new Error('Geçersiz prob');
    }
  }
  if ((value.nextChannelOrdinal as number) <= [...ordinals].reduce((max, ordinal) => Math.max(max, ordinal), 0)) throw new Error('Geçersiz kanal sırası');
  return structuredClone(document);
}
