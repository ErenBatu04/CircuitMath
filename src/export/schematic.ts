import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { ComponentSymbol } from '../components/ComponentSymbol';
import { labelLayout } from '../components/labelLayout';
import { CATALOG, formatParameter, getDefinition, rotatePoint } from '../domain/catalog';
import { probePosition, wirePoints } from '../domain/document';
import type { CircuitDocument, Point } from '../domain/types';

/**
 * Standalone schematic generated from the circuit data, not from the editor
 * DOM: toolbars, selection boxes, hit areas and wire previews can never leak
 * in, and the whole circuit is included regardless of the current viewport.
 */
export interface SchematicOptions { background: 'white' | 'transparent'; probes: boolean; margin?: number }
import { escapeXml } from './xml';
export { escapeXml };
const INK = '#111827', MUTED = '#4b5563', WIRE = '#1f2937';
const FONT = "'Segoe UI', 'DejaVu Sans', Arial, sans-serif";
const fmt = (n: number) => Number(n.toFixed(2));

/** Serialize the shared editor symbol (same SVG geometry as the canvas) without react-dom/server. */
const symbolCache = new Map<string, string>();
export function symbolMarkup(kind: CircuitDocument['components'][number]['kind'], parameters: Record<string, number>): string {
  const key = kind === 'switch' ? `${kind}:${parameters.closed}` : kind;
  const cached = symbolCache.get(key);
  if (cached !== undefined) return cached;
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const root = createRoot(host);
  flushSync(() => root.render(createElement(ComponentSymbol, { kind, parameters })));
  const markup = new XMLSerializer().serializeToString(host.firstElementChild!);
  root.unmount();
  symbolCache.set(key, markup);
  return markup;
}
// Warm the cache when this module loads (outside any React render), so later calls never flushSync during a render.
if (typeof document !== 'undefined') for (const definition of CATALOG) { symbolMarkup(definition.kind, definition.kind === 'switch' ? { closed: 0 } : {}); if (definition.kind === 'switch') symbolMarkup('switch', { closed: 1 }); }

function componentBox(doc: CircuitDocument, id: string) {
  const c = doc.components.find(x => x.id === id)!;
  const pins = getDefinition(c.kind).pins.map(p => rotatePoint(p.position, c.rotation));
  const halfHeight = Math.max(33, ...pins.map(p => Math.abs(p.y) + 10));
  return { halfWidth: Math.max(49, ...pins.map(p => Math.abs(p.x) + 10)), halfHeight, labels: labelLayout(pins, halfHeight) };
}
export function componentValueText(doc: CircuitDocument, id: string): string {
  const c = doc.components.find(x => x.id === id)!;
  const d = getDefinition(c.kind);
  if (!d.parameters.length) return '';
  if (c.kind === 'switch') return c.parameters.closed ? 'Kapalı' : 'Açık';
  return formatParameter(c.parameters[d.parameters[0].key], d.parameters[0]);
}

interface ProbeMark { point: Point; label: Point; color: string; positive: boolean; text: string }
function probeMarks(doc: CircuitDocument): ProbeMark[] {
  const slots = new Map<string, number>();
  return doc.channels.flatMap(channel => (['positive', 'negative'] as const).flatMap(polarity => {
    const target = channel[polarity], point = target ? probePosition(doc, target) : null;
    if (!point) return [];
    const key = `${point.x}:${point.y}:${polarity}`, slot = slots.get(key) ?? 0;
    slots.set(key, slot + 1);
    const direction = polarity === 'positive' ? -1 : 1;
    return [{ point, color: channel.color, positive: polarity === 'positive', text: `${channel.name.slice(0, 12)} ${polarity === 'positive' ? '+' : '−'}`, label: { x: point.x + direction * (40 + Math.floor(slot / 6) * 80), y: point.y + (point.y < 130 ? 1 : -1) * (24 + slot % 6 * 20) } }];
  }));
}

export function schematicBounds(doc: CircuitDocument, probes: boolean, margin = 24) {
  const xs: number[] = [], ys: number[] = [];
  const add = (x: number, y: number) => { xs.push(x); ys.push(y); };
  for (const c of doc.components) {
    const { halfWidth, halfHeight, labels } = componentBox(doc, c.id);
    add(c.position.x - halfWidth, c.position.y - halfHeight - 22); add(c.position.x + halfWidth, c.position.y + halfHeight + 20);
    const value = componentValueText(doc, c.id);
    const textHalf = Math.max(c.label.length * 3.6, value.length * 3.3);
    if (labels.side) add(c.position.x + labels.label.x + 2 * textHalf, c.position.y);
    else { add(c.position.x - textHalf, c.position.y); add(c.position.x + textHalf, c.position.y); }
  }
  for (const w of doc.wires) for (const p of wirePoints(doc, w.id)) add(p.x, p.y);
  for (const j of doc.junctions) add(j.position.x, j.position.y);
  if (probes) for (const m of probeMarks(doc)) { add(m.label.x - 40, m.label.y - 15); add(m.label.x + 40, m.label.y + 7); }
  if (!xs.length) return { x: 0, y: 0, width: 200, height: 120 };
  const minX = Math.min(...xs) - margin, minY = Math.min(...ys) - margin;
  return { x: minX, y: minY, width: Math.max(...xs) + margin - minX, height: Math.max(...ys) + margin - minY };
}

export function buildSchematicSvg(doc: CircuitDocument, options: SchematicOptions = { background: 'white', probes: true }): { svg: string; width: number; height: number } {
  const b = schematicBounds(doc, options.probes, options.margin);
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(b.width)}" height="${fmt(b.height)}" viewBox="${fmt(b.x)} ${fmt(b.y)} ${fmt(b.width)} ${fmt(b.height)}" font-family="${escapeXml(FONT)}" role="img" aria-label="${escapeXml(doc.title)} devre şeması">`);
  parts.push(`<title>${escapeXml(doc.title)}</title>`);
  if (options.background === 'white') parts.push(`<rect x="${fmt(b.x)}" y="${fmt(b.y)}" width="${fmt(b.width)}" height="${fmt(b.height)}" fill="#ffffff"/>`);
  parts.push(`<g fill="none" stroke="${WIRE}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">`);
  for (const w of doc.wires) {
    const points = wirePoints(doc, w.id);
    if (points.length > 1) parts.push(`<path d="${points.map((p, i) => `${i ? 'L' : 'M'}${fmt(p.x)} ${fmt(p.y)}`).join(' ')}"/>`);
  }
  parts.push('</g>');
  for (const c of doc.components) {
    const { labels } = componentBox(doc, c.id);
    const symbol = symbolMarkup(c.kind, c.parameters);
    const value = componentValueText(doc, c.id);
    parts.push(`<g transform="translate(${fmt(c.position.x)} ${fmt(c.position.y)})" color="${INK}" data-component="${escapeXml(c.label)}">`);
    parts.push(`<g transform="rotate(${c.rotation})">${symbol}</g>`);
    parts.push(`<text x="${fmt(labels.label.x)}" y="${fmt(labels.label.y)}" text-anchor="${labels.label.anchor}" font-size="12" font-weight="600" fill="${INK}">${escapeXml(c.label)}</text>`);
    if (value) parts.push(`<text x="${fmt(labels.value.x)}" y="${fmt(labels.value.y)}" text-anchor="${labels.value.anchor}" font-size="11" fill="${MUTED}">${escapeXml(value)}</text>`);
    parts.push('</g>');
  }
  // Electrical connection points: explicit junctions, and pins joined by 2+ wires.
  const pinUse = new Map<string, { count: number; point: Point }>();
  for (const w of doc.wires) for (const e of [w.from, w.to]) {
    if (e.type !== 'pin') continue;
    const points = wirePoints(doc, w.id), point = e === w.from ? points[0] : points[points.length - 1];
    if (!point) continue;
    const key = `${e.componentId}:${e.pinId}`, old = pinUse.get(key);
    pinUse.set(key, { count: (old?.count ?? 0) + 1, point });
  }
  parts.push(`<g fill="${INK}">`);
  for (const j of doc.junctions) parts.push(`<circle cx="${fmt(j.position.x)}" cy="${fmt(j.position.y)}" r="3.5" data-junction="true"/>`);
  for (const { count, point } of pinUse.values()) if (count >= 2) parts.push(`<circle cx="${fmt(point.x)}" cy="${fmt(point.y)}" r="3.5" data-junction="true"/>`);
  parts.push('</g>');
  if (options.probes) for (const m of probeMarks(doc)) {
    const fill = m.positive ? '#b91c1c' : '#111827';
    parts.push(`<g data-probe="${escapeXml(m.text)}"><path d="M${fmt(m.point.x)} ${fmt(m.point.y)} L${fmt(m.label.x)} ${fmt(m.label.y - 5)}" stroke="${escapeXml(m.color)}" stroke-width="1.5" fill="none"/><circle cx="${fmt(m.point.x)}" cy="${fmt(m.point.y)}" r="4" fill="${m.positive ? '#ef4444' : '#111827'}" stroke="#ffffff" stroke-width="1"/><rect x="${fmt(m.label.x - 38)}" y="${fmt(m.label.y - 13)}" width="76" height="18" rx="4" fill="${fill}" stroke="${escapeXml(m.color)}" stroke-width="2"/><text x="${fmt(m.label.x)}" y="${fmt(m.label.y)}" text-anchor="middle" font-size="10" fill="#ffffff">${escapeXml(m.text)}</text></g>`);
  }
  parts.push('</svg>');
  return { svg: parts.join(''), width: b.width, height: b.height };
}

/** Rasterize an SVG string at the given scale in the browser. */
export async function svgToPngBlob(svg: string, width: number, height: number, scale = 2, background: string | null = null): Promise<Blob> {
  const w = Math.max(1, Math.ceil(width * scale)), h = Math.max(1, Math.ceil(height * scale));
  if (w * h > 64_000_000) throw new Error('Görüntü PNG için çok büyük; SVG olarak indirin.');
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('SVG görüntüye dönüştürülemedi.')); image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Tarayıcı tuval (canvas) desteği yok.');
    if (background) { context.fillStyle = background; context.fillRect(0, 0, w, h); }
    context.drawImage(image, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG oluşturulamadı.')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
