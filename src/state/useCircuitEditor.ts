import { useCallback, useRef, useState } from 'react';
import type { AnalysisSettings, CircuitDocument, ComponentKind, Endpoint, Point, ScopeChannel, ProbeTarget } from '../domain/types';
import { validateAnalysisSettings } from '../domain/analysis';
import * as operations from '../domain/document';
import { commitHistory, createHistory, redoHistory, undoHistory } from './history';

export function useCircuitEditor(initialDocument?: CircuitDocument) {
  const [history, setHistory] = useState(() => createHistory(initialDocument ? operations.parseDocument(operations.serializeDocument(initialDocument)) : operations.createDocument()));
  const [selection, setSelection] = useState<string[]>([]);
  const [clipboardAvailable, setClipboardAvailable] = useState(false);
  const clipboard = useRef<operations.Clipboard | null>(null);
  const historyRef = useRef(history);
  historyRef.current = history;
  const commit = useCallback((operation: (document: CircuitDocument) => CircuitDocument) => {
    setHistory(state => commitHistory(state, operation(state.present)));
  }, []);
  const addComponent = (kind: ComponentKind, position: Point) => commit(doc => operations.addComponent(doc, kind, position));
  const moveComponents = (ids: string[], delta: Point) => commit(doc => operations.moveComponents(doc, ids, delta));
  const rotateSelection = () => commit(doc => operations.rotateComponents(doc, selection));
  const removeSelection = () => { commit(doc => operations.deleteSelection(doc, selection)); setSelection([]); };
  const updateComponent = (id: string, parameters: Record<string, number>) => {
    // Validate before queuing a React state update so forms can display the error.
    operations.updateParameters(historyRef.current.present, id, parameters);
    commit(doc => operations.updateParameters(doc, id, parameters));
  };
  const connectPins = (from: Endpoint, to: Endpoint, waypoints: Point[] = []) => commit(doc => operations.connect(doc, from, to, waypoints));
  const branchWire = (wireId: string, position: Point): Endpoint => {
    const split = operations.splitWire(historyRef.current.present, wireId, position);
    commit(doc => operations.splitWire(doc, wireId, position, split.endpoint.type === 'junction' ? split.endpoint.junctionId : undefined).document);
    return split.endpoint;
  };
  const copy = () => {
    clipboard.current = operations.copySelection(historyRef.current.present, selection);
    setClipboardAvailable(clipboard.current.components.length > 0);
  };
  const paste = () => {
    if (!clipboard.current?.components.length) return;
    const result = operations.pasteClipboard(historyRef.current.present, clipboard.current);
    commit(() => result.document);
    setSelection(result.ids);
    clipboard.current = { ...clipboard.current, components: clipboard.current.components.map(c => ({ ...c, position: { x: c.position.x + 40, y: c.position.y + 40 } })), junctions: clipboard.current.junctions.map(j => ({ ...j, position: { x: j.position.x + 40, y: j.position.y + 40 } })), wires: clipboard.current.wires.map(w => ({ ...w, waypoints: w.waypoints.map(p => ({ x: p.x + 40, y: p.y + 40 })) })) };
  };
  const undo = () => { setHistory(undoHistory); setSelection([]); };
  const redo = () => { setHistory(redoHistory); setSelection([]); };
  const openDocument = (document: CircuitDocument) => { const next = operations.parseDocument(operations.serializeDocument(document)); commit(() => next); setSelection([]); clipboard.current = null; setClipboardAvailable(false); };
  const newDocument = () => { commit(() => operations.createDocument()); setSelection([]); };
  const setTitle = (title: string) => { const trimmed = title.trim(); if (!trimmed || trimmed.length > 120) throw new Error('Devre adı 1–120 karakter olmalıdır'); commit(doc => ({ ...doc, title: trimmed })); };
  const updateAnalysisSettings = (settings: AnalysisSettings) => {
    if (!validateAnalysisSettings(settings)) throw new Error('Geçersiz analiz ayarları');
    commit(doc => ({ ...doc, analysisSettings: { ...settings } }));
  };
  const addChannel = () => commit(operations.addChannel);
  const removeChannel = (id: string) => commit(doc => operations.removeChannel(doc, id));
  const updateChannel = (id: string, patch: Partial<ScopeChannel>) => {
    operations.updateChannel(historyRef.current.present, id, patch);
    commit(doc => operations.updateChannel(doc, id, patch));
  };
  const setProbe = (id: string, polarity: 'positive' | 'negative', target: ProbeTarget | null) => updateChannel(id, { [polarity]: target });
  const updateChannels = (updates: { id: string; patch: Partial<ScopeChannel> }[]) => {
    const apply = (doc: CircuitDocument) => updates.reduce((next, { id, patch }) => operations.updateChannel(next, id, patch), doc);
    apply(historyRef.current.present);
    commit(apply);
  };
  return { document: history.present, selection, setSelection, addComponent, moveComponents, rotateSelection, removeSelection, updateComponent, updateAnalysisSettings, connectPins, branchWire, copy, paste, undo, redo, newDocument, openDocument, setTitle, addChannel, removeChannel, updateChannel, updateChannels, setProbe, canUndo: history.past.length > 0, canRedo: history.future.length > 0, clipboardAvailable };
}
export type CircuitEditorController = ReturnType<typeof useCircuitEditor>;
