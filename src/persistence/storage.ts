import { CircuitFileError, createCircuitFile, newCircuitId, parseCircuitFile, serializeCircuitFile, type CircuitFile, type CircuitFileMeta, type WorkspaceView } from './format';
import type { CircuitDocument } from '../domain/types';

/**
 * Browser-local persistence (localStorage). No backend, account or cloud.
 * Named saves and the automatic workspace snapshot live under separate keys
 * and are never mixed. Built-in templates are immutable code, never stored.
 */
export const STORAGE_PREFIX = 'circuitmath.v1';
const INDEX_KEY = `${STORAGE_PREFIX}.saved.index`;
const itemKey = (id: string) => `${STORAGE_PREFIX}.saved.${id}`;
export const AUTOSAVE_KEY = `${STORAGE_PREFIX}.workspace`;

export interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void }
export type SavedSummary = CircuitFileMeta & { components: number; analysis: 'dc' | 'transient' };
export interface AutosaveRecord {
  version: 1;
  savedAt: string;
  file: CircuitFile;
  /** Named save this workspace belongs to, or null for an unsaved workspace. */
  savedId: string | null;
  /** True when the workspace differs from that named save / its baseline. */
  dirty: boolean;
}

export class StorageError extends Error {
  constructor(message: string, readonly quota = false) { super(message); this.name = 'StorageError'; }
}

function isQuota(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22);
}
function write(storage: StorageLike, key: string, value: string) {
  try { storage.setItem(key, value); } catch (error) {
    if (isQuota(error)) throw new StorageError('Tarayıcı kayıt alanı doldu. Kullanmadığınız kayıtlı devreleri silin veya devreyi JSON olarak dışa aktarın.', true);
    throw new StorageError('Tarayıcı kaydı reddetti (gizli pencere veya depolama izni kapalı olabilir). Devreyi JSON olarak dışa aktararak saklayabilirsiniz.');
  }
}
function read(storage: StorageLike, key: string): string | null {
  try { return storage.getItem(key); } catch { throw new StorageError('Tarayıcı depolamasına erişilemiyor.'); }
}

export function defaultStorage(): StorageLike | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

function summaryOf(file: CircuitFile): SavedSummary {
  return { ...file.circuit, components: file.document.components.length, analysis: file.document.analysisSettings.type };
}
function readIndex(storage: StorageLike): SavedSummary[] {
  const text = read(storage, INDEX_KEY);
  if (!text) return [];
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) ? value.filter((v): v is SavedSummary => typeof v === 'object' && v !== null && typeof (v as SavedSummary).id === 'string' && typeof (v as SavedSummary).name === 'string') : [];
  } catch { return []; }
}

export class CircuitRepository {
  constructor(private readonly storage: StorageLike, private readonly now: () => Date = () => new Date()) {}

  /** Newest first. Search matches name (Turkish case folding). */
  list(query = ''): SavedSummary[] {
    const words = query.toLocaleLowerCase('tr-TR').trim().split(/\s+/).filter(Boolean);
    return readIndex(this.storage).filter(item => words.every(word => item.name.toLocaleLowerCase('tr-TR').includes(word))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  load(id: string): CircuitFile {
    const text = read(this.storage, itemKey(id));
    if (!text) throw new StorageError('Kayıtlı devre bulunamadı; silinmiş olabilir.');
    try { return parseCircuitFile(text); } catch (error) {
      throw new StorageError(`Kayıtlı devre okunamadı: ${error instanceof CircuitFileError ? error.message : 'bozuk kayıt'}`);
    }
  }

  /** Create (id null) or overwrite a named save. Returns the stored file. */
  save(document: CircuitDocument, name: string, id: string | null, view?: WorkspaceView): CircuitFile {
    const trimmed = name.trim();
    if (!trimmed) throw new StorageError('Devre adı boş olamaz.');
    if (trimmed.length > 120) throw new StorageError('Devre adı en fazla 120 karakter olabilir.');
    const stamp = this.now().toISOString();
    const index = readIndex(this.storage);
    const existing = id ? index.find(item => item.id === id) : undefined;
    const meta: CircuitFileMeta = { id: existing?.id ?? newCircuitId(), name: trimmed, createdAt: existing?.createdAt ?? stamp, updatedAt: stamp };
    const file = createCircuitFile({ ...document, title: trimmed }, meta, view);
    write(this.storage, itemKey(meta.id), serializeCircuitFile(file));
    try { write(this.storage, INDEX_KEY, JSON.stringify([...index.filter(item => item.id !== meta.id), summaryOf(file)])); }
    catch (error) { if (!existing) this.storage.removeItem(itemKey(meta.id)); throw error; }
    return file;
  }

  rename(id: string, name: string): SavedSummary {
    const file = this.load(id);
    const saved = this.save(file.document, name, id, file.view);
    return summaryOf(saved);
  }

  duplicate(id: string): SavedSummary {
    const file = this.load(id);
    const base = `${file.circuit.name} (kopya)`.slice(0, 120);
    return summaryOf(this.save(file.document, base, null, file.view));
  }

  remove(id: string) {
    const index = readIndex(this.storage);
    write(this.storage, INDEX_KEY, JSON.stringify(index.filter(item => item.id !== id)));
    try { this.storage.removeItem(itemKey(id)); } catch { /* Index already excludes it. */ }
  }

  writeAutosave(record: Omit<AutosaveRecord, 'version' | 'savedAt'>): string {
    const savedAt = this.now().toISOString();
    write(this.storage, AUTOSAVE_KEY, JSON.stringify({ version: 1, savedAt, ...record, file: { ...record.file } }));
    return savedAt;
  }

  /** Returns null when there is no snapshot; throws when it exists but is unreadable. */
  readAutosave(): AutosaveRecord | null {
    const text = read(this.storage, AUTOSAVE_KEY);
    if (!text) return null;
    let value: Record<string, unknown>;
    try { value = JSON.parse(text) as Record<string, unknown>; } catch { throw new StorageError('Otomatik kayıt bozuk; boş çalışma alanı açıldı.'); }
    if (!value || value.version !== 1) throw new StorageError('Otomatik kayıt sürümü tanınmadı; boş çalışma alanı açıldı.');
    let file: CircuitFile;
    try { file = parseCircuitFile(JSON.stringify(value.file)); } catch (error) {
      throw new StorageError(`Otomatik kayıt doğrulanamadı: ${error instanceof Error ? error.message : 'bozuk kayıt'}`);
    }
    return { version: 1, savedAt: typeof value.savedAt === 'string' ? value.savedAt : '', file, savedId: typeof value.savedId === 'string' ? value.savedId : null, dirty: value.dirty === true };
  }

  clearAutosave() { try { this.storage.removeItem(AUTOSAVE_KEY); } catch { /* ignore */ } }
}
