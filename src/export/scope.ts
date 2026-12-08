import { createSignals, measure, reduceSignal, type Measurements, type ScopeResult, type Signal } from '../instruments/scope';
import type { CircuitDocument, ScopeChannel } from '../domain/types';
import { escapeXml } from './xml';

/**
 * Oscilloscope export. Every value comes from createSignals(), which accepts
 * only a successful result whose documentId/simulationRevision match the
 * current circuit. CSV uses every original solver sample; only the drawn
 * chart uses the min/max display reduction.
 */
export interface ScopeRow { channel: ScopeChannel; signal: Signal }
export interface ScopeExportData { analysis: 'dc' | 'transient'; rows: ScopeRow[] }

export class ScopeExportError extends Error { constructor(message: string) { super(message); this.name = 'ScopeExportError'; } }

export function scopeExportData(doc: CircuitDocument, result: ScopeResult | null, stale: boolean, visibleOnly = false): ScopeExportData {
  if (stale) throw new ScopeExportError('Sonuçlar güncel değil. Devre değişti veya simülasyon çalışıyor; önce yeniden hesaplayın.');
  if (!result) throw new ScopeExportError('Dışa aktarılacak simülasyon sonucu yok. Önce Başlat ile çözün.');
  if (result.status !== 'success') throw new ScopeExportError(result.status === 'cancelled' ? 'Simülasyon tamamlanmadı; kısmi sonuçlar dışa aktarılmaz.' : 'Simülasyon başarısız; geçerli sonuç yok.');
  const analysis = 'analysis' in result ? 'transient' : 'dc';
  if (analysis !== doc.analysisSettings.type) throw new ScopeExportError('Sonuç seçili analiz türüne ait değil; yeniden hesaplayın.');
  const signals = createSignals(doc, result);
  if (!signals.size) throw new ScopeExportError('Sonuç güncel değil veya hiçbir kanalın iki probu bağlı değil.');
  const rows = doc.channels.flatMap(channel => { const signal = signals.get(channel.id); return signal && (!visibleOnly || channel.visible) ? [{ channel, signal }] : []; });
  if (!rows.length) throw new ScopeExportError('Görünür ve ölçen kanal yok.');
  return { analysis, rows };
}

const csvCell = (text: string) => {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; // spreadsheet formula injection guard
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const num = (v: number) => Number.isFinite(v) ? String(v) : '';

/** RFC-4180 CSV, comma separated, '.' decimals, UTF-8 with BOM for spreadsheet apps. */
export function buildScopeCsv(doc: CircuitDocument, result: ScopeResult | null, stale: boolean): string {
  const { analysis, rows } = scopeExportData(doc, result, stale);
  const lines: string[] = [];
  lines.push(`# CircuitMath osiloskop verisi`);
  lines.push(`# Devre: ${doc.title.replace(/[\r\n]/g, ' ')}`);
  lines.push(`# Analiz: ${analysis === 'dc' ? 'DC çalışma noktası (zaman ekseni yok)' : `Transient · ${doc.analysisSettings.type === 'transient' ? doc.analysisSettings.method : ''}`}`);
  lines.push(`# Kanal gerilimi: V(+) − V(−), birim V. Değerler çözücünün ham örnekleridir (grafik azaltması uygulanmadı).`);
  if (analysis === 'dc') {
    lines.push(['Kanal', 'Gerilim (V)'].map(csvCell).join(','));
    for (const { channel, signal } of rows) lines.push([csvCell(channel.name), num(signal.valueAtIndex(0))].join(','));
  } else {
    lines.push(['Zaman (s)', ...rows.map(r => `${r.channel.name} (V)`)].map(csvCell).join(','));
    const times = rows[0].signal.times;
    for (let i = 0; i < times.length; i++) lines.push([num(times[i]), ...rows.map(r => num(r.signal.valueAtIndex(i)))].join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

const PREFIXES: [number, string][] = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
export function si(value: number, unit: string, digits = 4): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return `0 ${unit}`;
  const [factor, prefix] = PREFIXES.find(([f]) => Math.abs(value) >= f * .9995) ?? PREFIXES[PREFIXES.length - 1];
  return `${Number((value / factor).toPrecision(digits))} ${prefix}${unit}`;
}

export interface ScopeChartOptions { start?: number; span?: number; width?: number; height?: number; background?: 'white' | 'transparent' }
/** Report/export chart with real time axis (s), per-channel V/div scales and legend. */
export function buildScopeSvg(doc: CircuitDocument, result: ScopeResult | null, stale: boolean, options: ScopeChartOptions = {}): { svg: string; width: number; height: number; rows: ScopeRow[]; analysis: 'dc' | 'transient' } {
  const { analysis, rows } = scopeExportData(doc, result, stale, true);
  const width = options.width ?? 900, legendRows = rows.length, height = (options.height ?? 360) + legendRows * 18;
  const left = 70, right = width - 20, top = 34, bottom = (options.height ?? 360) - 46;
  const plotW = right - left, plotH = bottom - top;
  const times = rows[0].signal.times, extentStart = times[0], extentEnd = times[times.length - 1];
  const start = analysis === 'dc' ? 0 : Math.max(extentStart, options.start ?? extentStart);
  const span = analysis === 'dc' ? 1 : Math.max(1e-15, Math.min(options.span ?? extentEnd - extentStart, extentEnd - start) || extentEnd - extentStart || 1);
  const x = (t: number) => left + (t - start) / span * plotW;
  const y = (v: number, c: ScopeChannel) => Math.max(top - 40, Math.min(bottom + 40, (top + bottom) / 2 - (v - c.offset) / c.voltsPerDiv * plotH / 8));
  const p: string[] = [];
  p.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="'Segoe UI', 'DejaVu Sans', Arial, sans-serif" role="img" aria-label="${escapeXml(doc.title)} osiloskop grafiği">`);
  p.push(`<title>${escapeXml(doc.title)} · osiloskop</title>`);
  if ((options.background ?? 'white') === 'white') p.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  p.push(`<text x="${left}" y="20" font-size="13" font-weight="600" fill="#111827">${escapeXml(doc.title)} · ${analysis === 'dc' ? 'DC çalışma noktası' : 'Transient analiz'}</text>`);
  p.push(`<defs><clipPath id="cm-plot"><rect x="${left}" y="${top}" width="${plotW}" height="${plotH}"/></clipPath></defs>`);
  p.push(`<rect x="${left}" y="${top}" width="${plotW}" height="${plotH}" fill="none" stroke="#9ca3af"/>`);
  for (let i = 0; i <= 10; i++) {
    const gx = left + i * plotW / 10;
    p.push(`<line x1="${gx}" x2="${gx}" y1="${top}" y2="${bottom}" stroke="${i === 5 ? '#9ca3af' : '#e5e7eb'}" stroke-width="1"/>`);
    if (analysis === 'transient') p.push(`<text x="${gx}" y="${bottom + 16}" text-anchor="middle" font-size="10" fill="#374151">${escapeXml(si(start + span * i / 10, 's', 3))}</text>`);
  }
  for (let i = 0; i <= 8; i++) {
    const gy = top + i * plotH / 8;
    p.push(`<line x1="${left}" x2="${right}" y1="${gy}" y2="${gy}" stroke="${i === 4 ? '#9ca3af' : '#e5e7eb'}" stroke-width="1"/>`);
    const first = rows[0].channel;
    p.push(`<text x="${left - 6}" y="${gy + 3}" text-anchor="end" font-size="10" fill="${escapeXml(first.color)}">${escapeXml(si(first.offset + (4 - i) * first.voltsPerDiv, 'V', 3))}</text>`);
  }
  p.push(`<text x="${(left + right) / 2}" y="${bottom + 34}" text-anchor="middle" font-size="11" fill="#111827">${analysis === 'dc' ? 'DC sabit değer · yatay eksen fiziksel zaman değildir' : `Zaman (s) · ${escapeXml(si(span / 10, 's', 3))}/div`}</text>`);
  p.push(`<text transform="translate(14 ${(top + bottom) / 2}) rotate(-90)" text-anchor="middle" font-size="11" fill="#111827">Gerilim (V) · ${escapeXml(rows[0].channel.name)} ölçeği</text>`);
  p.push(`<g clip-path="url(#cm-plot)" fill="none" stroke-width="1.7">`);
  for (const { channel, signal } of rows) {
    const points = analysis === 'dc' ? [{ time: 0, value: signal.valueAtIndex(0) }, { time: 1, value: signal.valueAtIndex(0) }] : reduceSignal(signal, start, start + span, 1200);
    const d = points.map((pt, i) => `${i ? 'L' : 'M'}${x(pt.time).toFixed(2)},${y(pt.value, channel).toFixed(2)}`).join(' ');
    const dash = channel.lineStyle === 'dashed' ? ' stroke-dasharray="9 5"' : channel.lineStyle === 'dotted' ? ' stroke-dasharray="2 5"' : '';
    p.push(`<path d="${d}" stroke="${escapeXml(channel.color)}"${dash} data-channel="${escapeXml(channel.name)}"/>`);
  }
  p.push('</g>');
  rows.forEach(({ channel }, i) => {
    const ly = (options.height ?? 360) - 4 + i * 18;
    p.push(`<line x1="${left}" x2="${left + 24}" y1="${ly - 4}" y2="${ly - 4}" stroke="${escapeXml(channel.color)}" stroke-width="3"/><text x="${left + 32}" y="${ly}" font-size="11" fill="#111827">${escapeXml(channel.name)} · V(+) − V(−) · ${escapeXml(si(channel.voltsPerDiv, 'V', 4))}/div · merkez ${escapeXml(si(channel.offset, 'V', 4))}</text>`);
  });
  p.push('</svg>');
  return { svg: p.join(''), width, height, rows, analysis };
}

/** Raw-sample measurements for every measuring channel (same function as the scope panel). */
export function scopeMeasurements(doc: CircuitDocument, result: ScopeResult | null, stale: boolean): { channel: ScopeChannel; measurements: Measurements | null }[] {
  const { rows } = scopeExportData(doc, result, stale);
  return rows.map(({ channel, signal }) => ({ channel, measurements: measure(signal) }));
}
