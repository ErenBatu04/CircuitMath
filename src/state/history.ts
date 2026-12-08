import type { CircuitDocument } from '../domain/types';
export interface HistoryState { past: CircuitDocument[]; present: CircuitDocument; future: CircuitDocument[] }
export const createHistory = (document: CircuitDocument): HistoryState => ({ past: [], present: document, future: [] });
export function commitHistory(state: HistoryState, document: CircuitDocument): HistoryState {
  if (JSON.stringify(state.present) === JSON.stringify(document)) return state;
  return { past: [...state.past.slice(-99), state.present], present: { ...document, revision: state.present.revision + 1 }, future: [] };
}
export function undoHistory(state: HistoryState): HistoryState {
  if (!state.past.length) return state;
  return { past: state.past.slice(0, -1), present: { ...state.past[state.past.length - 1], revision: state.present.revision + 1 }, future: [state.present, ...state.future] };
}
export function redoHistory(state: HistoryState): HistoryState {
  if (!state.future.length) return state;
  return { past: [...state.past, state.present], present: { ...state.future[0], revision: state.present.revision + 1 }, future: state.future.slice(1) };
}
