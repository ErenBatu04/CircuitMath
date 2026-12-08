import { parseDocument } from '../domain/document';
import type { AnalysisSettings, CircuitComponent, CircuitDocument, Junction, ProbeTarget, ScopeChannel, Wire } from '../domain/types';

/**
 * Portable CircuitMath circuit file (.circuitmath.json).
 * The file holds the editable circuit only. Simulation results are never
 * stored: an opened circuit is recomputed by the same general MNA engine.
 */
export const FILE_FORMAT = 'circuitmath-circuit';
export const FILE_FORMAT_VERSION = 1;
export const FILE_EXTENSION = '.circuitmath.json';
export const MAX_FILE_BYTES = 5_000_000;
export const LIMITS = { components: 2000, wires: 10000, junctions: 10000, channels: 256, waypoints: 500, title: 120, label: 40 } as const;

export interface EditorViewport { x: number; y: number; zoom: number }
export interface WorkspaceView {
  /** Oscilloscope horizontal scale; null = automatic (full simulation span / 10). */
  scope: { timeDiv: number | null };
  /** Canvas pan/zoom; null = fit the circuit when opened. */
  editor: EditorViewport | null;
}
export interface CircuitFileMeta { id: string; name: string; createdAt: string; updatedAt: string }
export interface CircuitFile {
  format: typeof FILE_FORMAT;
  formatVersion: typeof FILE_FORMAT_VERSION;
  application: 'CircuitMath';
  circuit: CircuitFileMeta;
  document: CircuitDocument;
  view: WorkspaceView;
}

export class CircuitFileError extends Error {
  constructor(message: string) { super(message); this.name = 'CircuitFileError'; }
}

export const emptyView = (): WorkspaceView => ({ scope: { timeDiv: null }, editor: null });
export const newCircuitId = () => `circuit-${crypto.randomUUID()}`;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isDate = (value: unknown): value is string => typeof value === 'string' && value.length <= 40 && !Number.isNaN(Date.parse(value));
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Copy only known fields. Unknown/extra keys from a file never reach application state. */
function pickEndpoint(e: ProbeTarget): ProbeTarget {
  if (e.type === 'pin') return { type: 'pin', componentId: e.componentId, pinId: e.pinId };
  if (e.type === 'junction') return { type: 'junction', junctionId: e.junctionId };
  return { type: 'wire', wireId: e.wireId };
}
function pickAnalysis(a: AnalysisSettings): AnalysisSettings {
  if (a.type === 'dc') return { type: 'dc', reference: 'ground' };
  const { startTime, endTime, timeStep, method, initialization, maxIterations, absoluteVoltage, absoluteCurrent, relative, traceEvery, maxTraceSteps } = a;
  return { type: 'transient', reference: 'ground', startTime, endTime, timeStep, method, initialization, maxIterations, absoluteVoltage, absoluteCurrent, relative, traceEvery, maxTraceSteps };
}
export function normalizeDocument(doc: CircuitDocument): CircuitDocument {
  return {
    schemaVersion: 1, id: doc.id, title: doc.title, revision: doc.revision,
    components: doc.components.map((c): CircuitComponent => ({ id: c.id, kind: c.kind, label: c.label, position: { x: c.position.x, y: c.position.y }, rotation: c.rotation, parameters: { ...c.parameters }, modelId: c.modelId, modelVersion: c.modelVersion })),
    junctions: doc.junctions.map((j): Junction => ({ id: j.id, position: { x: j.position.x, y: j.position.y } })),
    wires: doc.wires.map((w): Wire => ({ id: w.id, from: pickEndpoint(w.from) as Wire['from'], to: pickEndpoint(w.to) as Wire['to'], waypoints: w.waypoints.map(p => ({ x: p.x, y: p.y })) })),
    analysisSettings: pickAnalysis(doc.analysisSettings),
    channels: doc.channels.map((c): ScopeChannel => ({ id: c.id, ordinal: c.ordinal, name: c.name, color: c.color, visible: c.visible, voltsPerDiv: c.voltsPerDiv, offset: c.offset, lineStyle: c.lineStyle, positive: c.positive && pickEndpoint(c.positive), negative: c.negative && pickEndpoint(c.negative) })),
    nextChannelOrdinal: doc.nextChannelOrdinal,
  };
}

/** Identity of the saved content; revision (undo counter) is not user content. */
export const contentKey = (doc: CircuitDocument) => JSON.stringify({ ...normalizeDocument(doc), revision: 0 });

export function createCircuitFile(document: CircuitDocument, meta: CircuitFileMeta, view: WorkspaceView = emptyView()): CircuitFile {
  return { format: FILE_FORMAT, formatVersion: FILE_FORMAT_VERSION, application: 'CircuitMath', circuit: { ...meta }, document: normalizeDocument(document), view: normalizeView(view) };
}
export const serializeCircuitFile = (file: CircuitFile) => JSON.stringify(file, null, 2);

function normalizeView(view: unknown): WorkspaceView {
  const out = emptyView();
  if (!isRecord(view)) return out;
  if (isRecord(view.scope) && finite(view.scope.timeDiv) && view.scope.timeDiv > 0) out.scope.timeDiv = view.scope.timeDiv;
  const e = view.editor;
  if (isRecord(e) && finite(e.x) && finite(e.y) && finite(e.zoom) && e.zoom >= .25 && e.zoom <= 3 && Math.abs(e.x) < 1e7 && Math.abs(e.y) < 1e7) out.editor = { x: e.x, y: e.y, zoom: e.zoom };
  return out;
}

/**
 * Migrations from an older formatVersion to the next one. Version 0 is the
 * bare Phase 1–8 CircuitDocument (e.g. copied from the "Veri" inspector).
 */
type Migration = (value: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Record<number, Migration> = {
  0: value => {
    const now = new Date().toISOString();
    return { format: FILE_FORMAT, formatVersion: 1, application: 'CircuitMath', circuit: { id: newCircuitId(), name: typeof value.title === 'string' ? value.title : 'İçe aktarılan devre', createdAt: now, updatedAt: now }, document: value, view: emptyView() };
  },
};

function detectVersion(value: Record<string, unknown>): number {
  if (value.format === undefined && value.schemaVersion !== undefined && Array.isArray(value.components)) return 0;
  if (value.format !== FILE_FORMAT) throw new CircuitFileError('Bu dosya bir CircuitMath devre dosyası değil.');
  if (!Number.isSafeInteger(value.formatVersion) || (value.formatVersion as number) < 1) throw new CircuitFileError('Dosya sürümü okunamadı.');
  return value.formatVersion as number;
}

/**
 * Parse untrusted text. JSON is data only: never evaluated. Any failure
 * throws CircuitFileError and leaves the caller's current circuit untouched.
 */
export function parseCircuitFile(text: string): CircuitFile {
  if (typeof text !== 'string' || !text.trim()) throw new CircuitFileError('Dosya boş.');
  if (text.length > MAX_FILE_BYTES) throw new CircuitFileError(`Dosya çok büyük (en fazla ${(MAX_FILE_BYTES / 1e6).toFixed(0)} MB).`);
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new CircuitFileError('Dosya geçerli JSON değil veya bozuk.'); }
  if (!isRecord(value)) throw new CircuitFileError('Dosya içeriği bir devre nesnesi değil.');
  let version = detectVersion(value);
  if (version > FILE_FORMAT_VERSION) throw new CircuitFileError(`Dosya daha yeni bir CircuitMath sürümüyle oluşturulmuş (biçim ${version}); bu sürüm en fazla biçim ${FILE_FORMAT_VERSION} okuyabilir.`);
  let current = value;
  while (version < FILE_FORMAT_VERSION) {
    const migrate = MIGRATIONS[version];
    if (!migrate) throw new CircuitFileError(`Biçim ${version} için dönüştürme bulunamadı.`);
    current = migrate(current);
    version = current.formatVersion as number;
  }
  const meta = current.circuit;
  if (!isRecord(meta) || typeof meta.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(meta.id) || typeof meta.name !== 'string' || !meta.name.trim() || meta.name.length > LIMITS.title || !isDate(meta.createdAt) || !isDate(meta.updatedAt)) throw new CircuitFileError('Devre kimliği, adı veya tarih bilgisi geçersiz.');
  const doc = current.document;
  if (!isRecord(doc)) throw new CircuitFileError('Devre belgesi eksik.');
  for (const [key, max] of [['components', LIMITS.components], ['wires', LIMITS.wires], ['junctions', LIMITS.junctions], ['channels', LIMITS.channels]] as const) {
    if (Array.isArray(doc[key]) && (doc[key] as unknown[]).length > max) throw new CircuitFileError(`Devre çok büyük: ${key} sayısı ${max} sınırını aşıyor.`);
  }
  if (typeof doc.title === 'string' && doc.title.length > LIMITS.title) throw new CircuitFileError('Devre adı çok uzun.');
  if (Array.isArray(doc.components) && doc.components.some(c => !isRecord(c) || typeof c.label !== 'string' || c.label.length > LIMITS.label || !c.label.trim())) throw new CircuitFileError('Geçersiz komponent etiketi.');
  if (Array.isArray(doc.wires) && doc.wires.some(w => isRecord(w) && Array.isArray(w.waypoints) && w.waypoints.length > LIMITS.waypoints)) throw new CircuitFileError('Kablo ara noktası sayısı sınırı aşıyor.');
  let parsed: CircuitDocument;
  try { parsed = parseDocument(JSON.stringify(doc)); } catch (error) {
    throw new CircuitFileError(`Devre doğrulanamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}.`);
  }
  return { format: FILE_FORMAT, formatVersion: FILE_FORMAT_VERSION, application: 'CircuitMath', circuit: { id: meta.id, name: meta.name, createdAt: meta.createdAt, updatedAt: meta.updatedAt }, document: normalizeDocument(parsed), view: normalizeView(current.view) };
}

/** Safe download name: keeps Turkish letters, removes path/control characters. */
export function fileBaseName(name: string): string {
  const cleaned = name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return cleaned || 'devre';
}
