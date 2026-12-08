import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CircuitDocument } from '../domain/types';
import { contentKey, createCircuitFile, emptyView, newCircuitId, type CircuitFile, type WorkspaceView } from '../persistence/format';
import { CircuitRepository, defaultStorage, StorageError, type AutosaveRecord, type StorageLike } from '../persistence/storage';

export const AUTOSAVE_DELAY_MS = 900;
export interface Boot { record: AutosaveRecord | null; error: string; repository: CircuitRepository | null }

/** Read the automatic workspace snapshot once, before the editor state exists. */
export function bootWorkspace(storage: StorageLike | null = defaultStorage()): Boot {
  if (!storage) return { record: null, error: 'Tarayıcı depolaması kullanılamıyor; otomatik kayıt kapalı.', repository: null };
  const repository = new CircuitRepository(storage);
  try {
    const record = repository.readAutosave();
    if (record?.savedId && !repository.list().some(item => item.id === record.savedId)) record.savedId = null;
    return { record, error: '', repository };
  } catch (error) { return { record: null, error: error instanceof Error ? error.message : 'Otomatik kayıt okunamadı.', repository }; }
}

export type PersistStatus = { kind: 'idle' | 'pending' | 'saved' | 'error' | 'restored'; text: string };

/**
 * Named saves and the automatic workspace snapshot. The snapshot is written
 * after AUTOSAVE_DELAY_MS of quiet following a document change (never per
 * pointer move), and flushed on pagehide. It is kept separate from named saves.
 */
export function usePersistence(document: CircuitDocument, boot: Boot, view: () => WorkspaceView) {
  const repository = boot.repository;
  const [savedId, setSavedId] = useState<string | null>(boot.record?.savedId ?? null);
  const [baseline, setBaseline] = useState<string | null>(() => boot.record ? (boot.record.dirty ? (() => {
    if (!boot.record.savedId || !repository) return null;
    try { return contentKey(repository.load(boot.record.savedId).document); } catch { return null; }
  })() : contentKey(boot.record.file.document)) : null);
  const [status, setStatus] = useState<PersistStatus>(() => boot.error ? { kind: 'error', text: boot.error } : boot.record ? { kind: 'restored', text: 'Son çalışma alanı geri yüklendi' } : { kind: 'idle', text: '' });
  const workspaceId = useRef(boot.record && !boot.record.savedId ? boot.record.file.circuit.id : newCircuitId());
  const createdAt = useRef(boot.record?.file.circuit.createdAt ?? new Date().toISOString());
  const key = useMemo(() => contentKey(document), [document]);
  const dirty = baseline === null ? document.components.length > 0 || document.wires.length > 0 : key !== baseline;
  const latest = useRef({ document, savedId, dirty, view });
  latest.current = { document, savedId, dirty, view };

  const fileFor = useCallback((doc: CircuitDocument, id: string | null, v: WorkspaceView): CircuitFile => {
    const now = new Date().toISOString();
    return createCircuitFile(doc, { id: id ?? workspaceId.current, name: doc.title, createdAt: createdAt.current, updatedAt: now }, v);
  }, []);
  const writeSnapshot = useCallback(() => {
    if (!repository) return;
    const { document: doc, savedId: id, dirty: isDirty, view: getView } = latest.current;
    try {
      const at = repository.writeAutosave({ file: fileFor(doc, id, getView()), savedId: id, dirty: isDirty });
      setStatus({ kind: 'saved', text: `Otomatik kaydedildi ${new Date(at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` });
    } catch (error) {
      setStatus({ kind: 'error', text: `Otomatik kayıt başarısız: ${error instanceof Error ? error.message : 'bilinmeyen hata'}` });
    }
  }, [repository, fileFor]);

  const first = useRef(true);
  const [viewTick, setViewTick] = useState(0);
  useEffect(() => {
    if (!repository) return;
    if (first.current) { first.current = false; return; }
    setStatus(old => old.kind === 'error' ? old : { kind: 'pending', text: 'Değişiklikler kaydediliyor…' });
    const timer = setTimeout(writeSnapshot, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key, document.title, savedId, viewTick, repository, writeSnapshot]);
  useEffect(() => {
    const flush = () => writeSnapshot();
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [writeSnapshot]);

  /** Named save; returns the stored file. Throws StorageError with a Turkish message. */
  const save = (name: string, asNew: boolean): CircuitFile => {
    if (!repository) throw new StorageError('Tarayıcı depolaması kullanılamıyor.');
    const file = repository.save(document, name, asNew ? null : savedId, view());
    setSavedId(file.circuit.id);
    setBaseline(contentKey(file.document));
    createdAt.current = file.circuit.createdAt;
    return file;
  };
  /** Mark a newly opened circuit as the clean baseline. */
  const opened = (doc: CircuitDocument | null, id: string | null, meta: { id?: string; createdAt?: string } = {}) => {
    setSavedId(id);
    setBaseline(doc ? contentKey(doc) : null);
    createdAt.current = meta.createdAt ?? new Date().toISOString();
    if (!id) workspaceId.current = meta.id ?? newCircuitId();
  };
  const exportFile = (): CircuitFile => fileFor(document, savedId, view());
  return { repository, savedId, setSavedId, dirty, status, setStatus, save, opened, exportFile, flush: writeSnapshot, viewChanged: () => setViewTick(t => t + 1), emptyView };
}
