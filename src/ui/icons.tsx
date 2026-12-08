import type { CSSProperties } from 'react';

export type IconName = 'chevron' | 'search' | 'panel' | 'play' | 'pause' | 'stop' | 'step' | 'undo' | 'redo' | 'save' | 'sun' | 'moon' | 'settings' | 'plus' | 'close' | 'scope' | 'measure' | 'math' | 'code' | 'folder' | 'cursor' | 'grid' | 'check';

const paths: Record<IconName, string> = {
  chevron: 'm6 9 6 6 6-6',
  search: 'm21 21-4.5-4.5 M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z',
  panel: 'M3 3h18v18H3z M9 3v18 M5 7h2 M5 11h2',
  play: 'm8 5 11 7-11 7Z',
  pause: 'M8 5v14 M16 5v14',
  stop: 'M6 6h12v12H6z',
  step: 'm5 5 10 7-10 7Z M19 5v14',
  undo: 'm9 5-5 5 5 5 M4 10h10a6 6 0 0 1 6 6v3',
  redo: 'm15 5 5 5-5 5 M20 10H10a6 6 0 0 0-6 6v3',
  save: 'M5 3h12l4 4v14H3V3z M7 3v6h10V3 M7 21v-8h10v8',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
  moon: 'M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z',
  settings: 'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  plus: 'M12 5v14 M5 12h14',
  close: 'm6 6 12 12 M6 18 18 6',
  scope: 'M3 3h18v18H3z M5 12h3l2-6 4 12 2-6h3',
  measure: 'M3 9a9 9 0 0 1 18 0v11H3Z M12 9l4-4 M7 15h10',
  math: 'M18 4H6l7 8-7 8h12',
  code: 'm8 6-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',
  folder: 'M3 6h7l2 3h9v11H3z M3 6V4h7l2 2h9v3',
  cursor: 'm5 3 15 10-8 1-4 7Z',
  grid: 'M3 3h18v18H3z M9 3v18 M15 3v18 M3 9h18 M3 15h18',
  check: 'm5 12 4 4L19 6',
};

export function Icon({ name, size = 18, style, className = '' }: { name: IconName; size?: number; style?: CSSProperties; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}><path d={paths[name]} /></svg>;
}

export function CircuitLogo() {
  return <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="currentColor"/><path d="M9 10h8l6 6-6 6H9V10Z" stroke="var(--logo-ink)" strokeWidth="1.7" strokeLinejoin="round"/><path d="M5 16h8l2-4 3 8 2-4h7" stroke="var(--logo-ink)" strokeWidth="1.7" strokeLinejoin="round"/></svg>;
}
