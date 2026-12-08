import { describe, expect, it } from 'vitest';
import { instantiateTemplate } from '../src/library';
import { simulateDC, simulateTransient, type TransientResult } from '../src/engine';
import { createSignals } from '../src/instruments/scope';
import { updateParameters } from '../src/domain/document';
import { buildSchematicSvg, schematicBounds, symbolMarkup } from '../src/export/schematic';
import { buildScopeCsv, buildScopeSvg, scopeExportData, scopeMeasurements, ScopeExportError, si } from '../src/export/scope';
import { getDefinition } from '../src/domain/catalog';

const parseSvg = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

describe('Phase 9 devre şeması dışa aktarma', () => {
  it('22 · SVG bütün komponentleri, adları, değerleri, kabloları, bağlantı noktalarını ve toprakları içerir', () => {
    const doc = instantiateTemplate('wheatstone');
    const { svg, width, height } = buildSchematicSvg(doc, { background: 'white', probes: true });
    const xml = parseSvg(svg);
    expect(xml.querySelector('parsererror')).toBeNull();
    expect(xml.documentElement.getAttribute('viewBox')).toBeTruthy();
    expect(width).toBeGreaterThan(100); expect(height).toBeGreaterThan(100);
    expect(xml.querySelectorAll('[data-component]')).toHaveLength(doc.components.length);
    for (const c of doc.components) expect(svg).toContain(`>${c.label}<`);
    const resistor = doc.components.find(c => c.kind === 'resistor')!;
    expect(svg).toContain('kΩ'.slice(-1));
    expect(svg).toContain(resistor.label);
    expect(xml.querySelectorAll('path').length).toBeGreaterThanOrEqual(doc.wires.length);
    expect(xml.querySelectorAll('[data-junction]').length).toBeGreaterThan(0);
    expect(xml.querySelector('rect[fill="#ffffff"]')).not.toBeNull();
    // Ground symbol geometry from the shared ComponentSymbol.
    expect(svg).toContain('M0-20V0 M-18 0h36');
  });

  it('editör öğelerini içermez, şeffaf arka plan ve prob etiketi seçenekleri çalışır', () => {
    const doc = instantiateTemplate('rc-charge');
    const withProbes = buildSchematicSvg(doc, { background: 'transparent', probes: true }).svg;
    const without = buildSchematicSvg(doc, { background: 'transparent', probes: false }).svg;
    for (const svg of [withProbes, without]) {
      expect(svg).not.toMatch(/cm-selection-box|cm-wire-hit|cm-wire-preview|cm-editor|role="button"|cm-component-hitbox/);
      expect(svg).not.toContain('fill="#ffffff"/>');
    }
    expect(withProbes).toContain('data-probe');
    expect(without).not.toContain('data-probe');
  });

  it('çıktı sınırları ekran görünümünden bağımsız olarak bütün devreyi kapsar', () => {
    const doc = instantiateTemplate('rlc-under');
    const far = { ...doc, components: doc.components.map((c, i) => i === 0 ? { ...c, position: { x: c.position.x + 5000, y: c.position.y - 3000 } } : c) };
    const b = schematicBounds(far, false);
    for (const c of far.components) { expect(c.position.x).toBeGreaterThan(b.x); expect(c.position.x).toBeLessThan(b.x + b.width); expect(c.position.y).toBeGreaterThan(b.y); expect(c.position.y).toBeLessThan(b.y + b.height); }
  });

  it('kullanıcı metnini kaçışlar (SVG enjeksiyonu yok)', () => {
    const doc = instantiateTemplate('series');
    const hostile = { ...doc, title: '<script>alert(1)</script>', components: doc.components.map((c, i) => i === 0 ? { ...c, label: 'R"><svg onload=x>' } : c) };
    const svg = buildSchematicSvg(hostile).svg;
    expect(svg).not.toContain('<script>'); expect(svg).not.toContain('<svg onload');
    expect(parseSvg(svg).querySelector('parsererror')).toBeNull();
  });

  it('her komponent türü için paylaşılan sembol işaretlemesi üretilir', () => {
    for (const kind of ['resistor', 'npn', 'opamp', 'transformer', 'relay', 'ground'] as const) expect(symbolMarkup(kind, {})).toMatch(/^<g[\s>]/);
    expect(symbolMarkup('switch', { closed: 1 })).not.toBe(symbolMarkup('switch', { closed: 0 }));
    expect(getDefinition('opamp').pins.length).toBeGreaterThan(2);
  });
});

describe('Phase 9 osiloskop dışa aktarma', () => {
  it('23 · CSV ham çözücü örneklerini (azaltılmamış) zaman ve kanal adlarıyla yazar', () => {
    const doc = instantiateTemplate('rc-charge');
    const result = simulateTransient(doc) as TransientResult;
    const csv = buildScopeCsv(doc, result, false);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).trim().split('\r\n');
    const header = lines.find(l => l.startsWith('Zaman (s)'))!;
    const signals = createSignals(doc, result);
    const channels = doc.channels.filter(c => signals.has(c.id));
    expect(header).toBe(['Zaman (s)', ...channels.map(c => `${c.name} (V)`)].join(','));
    const data = lines.slice(lines.indexOf(header) + 1);
    expect(data).toHaveLength(result.times.length);
    expect(result.times.length).toBeGreaterThan(800); // more than a display bucket budget would keep
    for (const index of [0, 1, Math.floor(data.length / 2), data.length - 1]) {
      const cells = data[index].split(',').map(Number);
      expect(cells[0]).toBe(result.times[index]);
      channels.forEach((c, k) => expect(cells[k + 1]).toBe(signals.get(c.id)!.valueAtIndex(index)));
    }
  });

  it('DC sonucunu zaman ekseni olmadan, transient ile karıştırmadan yazar', () => {
    const doc = instantiateTemplate('divider');
    const csv = buildScopeCsv(doc, simulateDC(doc), false);
    expect(csv).toContain('DC çalışma noktası');
    expect(csv).not.toContain('Zaman (s)');
    expect(csv).toMatch(/Kanal,Gerilim \(V\)/);
  });

  it('25 · eski, başarısız, iptal edilmiş veya analiz türü uyuşmayan sonucu dışa aktarmaz', () => {
    const doc = instantiateTemplate('rc-charge');
    const result = simulateTransient(doc);
    expect(() => buildScopeCsv(doc, null, false)).toThrow(/sonucu yok/);
    expect(() => buildScopeCsv(doc, result, true)).toThrow(/güncel değil/);
    const resistor = doc.components.find(c => c.kind === 'resistor')!;
    const edited = updateParameters(doc, resistor.id, { resistance: 2 * resistor.parameters.resistance });
    expect(() => buildScopeCsv(edited, result, false)).toThrow(ScopeExportError);
    expect(() => buildScopeSvg(edited, result, false)).toThrow(ScopeExportError);
    expect(() => buildScopeCsv(doc, { ...result, status: 'cancelled' } as TransientResult, false)).toThrow(/kısmi/);
    expect(() => buildScopeCsv(doc, { ...result, status: 'failed' } as TransientResult, false)).toThrow(/başarısız/);
    const dcDoc = { ...doc, analysisSettings: { type: 'dc' as const, reference: 'ground' as const } };
    expect(() => scopeExportData(dcDoc, result, false)).toThrow(/analiz türüne ait değil/);
    const unprobed = { ...doc, channels: doc.channels.map(c => ({ ...c, positive: null })) };
    expect(() => buildScopeCsv(unprobed, simulateTransient(unprobed), false)).toThrow(/probu bağlı değil/);
  });

  it('grafik SVG gerçek zaman ekseni, birimler, kanal adları/renkleri ve ölçekleri içerir', () => {
    const doc = instantiateTemplate('rc-ac');
    const chart = buildScopeSvg(doc, simulateTransient(doc), false);
    expect(parseSvg(chart.svg).querySelector('parsererror')).toBeNull();
    expect(chart.svg).toContain('Zaman (s)');
    expect(chart.svg).toMatch(/Gerilim \(V\)/);
    for (const { channel } of chart.rows) { expect(chart.svg).toContain(channel.name); expect(chart.svg).toContain(channel.color); expect(chart.svg).toContain('/div'); }
    expect(chart.svg).toMatch(/[0-9.]+ [mµn]?s</);
    const measured = scopeMeasurements(doc, simulateTransient(doc), false);
    expect(measured.every(m => m.measurements && Number.isFinite(m.measurements.rms))).toBe(true);
  });

  it('SI biçimlendirme', () => {
    expect(si(0.0015, 's')).toBe('1.5 ms'); expect(si(2200, 'Ω')).toBe('2.2 kΩ'); expect(si(0, 'V')).toBe('0 V'); expect(si(Number.NaN, 'V')).toBe('—');
  });
});
