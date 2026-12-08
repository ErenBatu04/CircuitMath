import { describe, expect, it } from 'vitest';
import { instantiateTemplate, TEMPLATES } from '../src/library';
import { addComponent, connect, createDocument, electricalKey, pinEndpoint, serializeDocument, setProbe } from '../src/domain/document';
import { simulateDC, simulateTransient, type DCResult, type TransientResult } from '../src/engine';
import { createSignals } from '../src/instruments/scope';
import { CircuitFileError, contentKey, createCircuitFile, FILE_FORMAT, FILE_FORMAT_VERSION, fileBaseName, MAX_FILE_BYTES, MIGRATIONS, normalizeDocument, parseCircuitFile, serializeCircuitFile, type CircuitFile } from '../src/persistence/format';
import type { CircuitDocument } from '../src/domain/types';

const meta = { id: 'circuit-test-1', name: 'Test devresi', createdAt: '2026-12-07T10:00:00.000Z', updatedAt: '2026-12-07T10:05:00.000Z' };
const roundTrip = (doc: CircuitDocument, view = { scope: { timeDiv: 2e-4 }, editor: { x: 12, y: -40, zoom: 1.5 } }) => parseCircuitFile(serializeCircuitFile(createCircuitFile(doc, meta, view)));
const fileJson = (doc: CircuitDocument) => JSON.parse(serializeCircuitFile(createCircuitFile(doc, meta))) as CircuitFile & Record<string, unknown>;
const mutate = (doc: CircuitDocument, fn: (file: Record<string, any>) => void) => { const file = fileJson(doc) as Record<string, any>; fn(file); return JSON.stringify(file); };
const solve = (doc: CircuitDocument) => doc.analysisSettings.type === 'dc' ? simulateDC(doc) : simulateTransient(doc);

function simpleDC(): CircuitDocument {
  let doc = createDocument();
  doc = addComponent(doc, 'dc-source', { x: 100, y: 100 });
  doc = addComponent(doc, 'resistor', { x: 300, y: 100 });
  doc = addComponent(doc, 'resistor', { x: 300, y: 260 });
  doc = addComponent(doc, 'ground', { x: 100, y: 300 });
  const [v, r1, r2, g] = doc.components;
  doc = connect(doc, pinEndpoint(v.id, 'a'), pinEndpoint(r1.id, 'a'));
  doc = connect(doc, pinEndpoint(r1.id, 'b'), pinEndpoint(r2.id, 'a'));
  doc = connect(doc, pinEndpoint(r2.id, 'b'), pinEndpoint(v.id, 'b'));
  doc = connect(doc, pinEndpoint(v.id, 'b'), pinEndpoint(g.id, 'ref'));
  doc = setProbe(doc, doc.channels[0].id, 'positive', pinEndpoint(r1.id, 'b'));
  doc = setProbe(doc, doc.channels[0].id, 'negative', pinEndpoint(g.id, 'ref'));
  return { ...doc, title: 'Basit DC bölücü' };
}
function expectSameResult(a: DCResult | TransientResult, b: DCResult | TransientResult) {
  expect(b.status).toBe(a.status);
  expect(b.simulationRevision).toBe(a.simulationRevision);
  if ('analysis' in a && 'analysis' in b) {
    expect(b.times).toEqual(a.times);
    for (const [node, series] of Object.entries(a.nodeVoltages)) series.forEach((v, i) => expect(Math.abs(b.nodeVoltages[node][i] - v)).toBeLessThanOrEqual(1e-12 + Math.abs(v) * 1e-12));
  } else if (a.status === 'success' && b.status === 'success' && !('analysis' in a) && !('analysis' in b)) {
    for (const [node, v] of Object.entries(a.nodeVoltages)) expect(Math.abs(b.nodeVoltages[node] - v)).toBeLessThanOrEqual(1e-12 + Math.abs(v) * 1e-12);
  }
}

describe('Phase 9 kayıt dosyası biçimi', () => {
  it('1 · basit DC devreyi kaydedip yükler ve aynı sonucu üretir', () => {
    const doc = simpleDC();
    const file = roundTrip(doc);
    expect(file.format).toBe(FILE_FORMAT); expect(file.formatVersion).toBe(FILE_FORMAT_VERSION);
    expect(file.circuit).toEqual(meta);
    expect(file.document).toEqual(normalizeDocument(doc));
    const before = simulateDC(doc), after = simulateDC(file.document);
    expect(before.status).toBe('success');
    expectSameResult(before, after);
  });

  it('kayıt dosyası simülasyon sonucu içermez ve meta/görünüm bilgisini taşır', () => {
    const text = serializeCircuitFile(createCircuitFile(simpleDC(), meta, { scope: { timeDiv: 1e-3 }, editor: { x: 5, y: 6, zoom: 2 } }));
    expect(text).not.toMatch(/nodeVoltages|"trace"|"times"|componentCurrents/);
    const file = parseCircuitFile(text);
    expect(file.view).toEqual({ scope: { timeDiv: 1e-3 }, editor: { x: 5, y: 6, zoom: 2 } });
    expect(file.circuit.createdAt).toBe(meta.createdAt); expect(file.circuit.updatedAt).toBe(meta.updatedAt);
  });

  it('2 · karmaşık topolojiyi (düğümler, dallar, ara noktalar) korur', () => {
    const doc = instantiateTemplate('wheatstone');
    const file = roundTrip(doc);
    expect(electricalKey(file.document)).toBe(electricalKey(doc));
    expect(file.document.wires.map(w => [w.from, w.to, w.waypoints])).toEqual(doc.wires.map(w => [w.from, w.to, w.waypoints]));
    expect(file.document.junctions).toEqual(doc.junctions);
  });

  it.each(['rc-charge', 'rl-step', 'rlc-under'])('3 · %s devresinin kaydı aynı transient sonucu verir', id => {
    const doc = instantiateTemplate(id);
    const file = roundTrip(doc);
    expect(file.document.analysisSettings).toEqual(doc.analysisSettings);
    expectSameResult(simulateTransient(doc), simulateTransient(file.document));
  });

  it.each(['bjt-divider-bias', 'common-source', 'opamp-inverting', 'cmos-inverter'])('4/6 · %s çok terminalli bağlantıları ve sonucu korur', id => {
    const doc = instantiateTemplate(id);
    const file = roundTrip(doc);
    const pins = (d: CircuitDocument) => d.wires.flatMap(w => [w.from, w.to]).filter(e => e.type === 'pin').map(e => e.type === 'pin' ? `${e.componentId}:${e.pinId}` : '').sort();
    expect(pins(file.document)).toEqual(pins(doc));
    expect(file.document.components.map(c => [c.kind, c.rotation, c.position])).toEqual(doc.components.map(c => [c.kind, c.rotation, c.position]));
    expectSameResult(solve(doc), solve(file.document));
  });

  it('5 · komponent parametrelerini birebir korur', () => {
    const doc = instantiateTemplate('relay-control');
    const file = roundTrip(doc);
    for (const c of doc.components) expect(file.document.components.find(x => x.id === c.id)!.parameters).toEqual(c.parameters);
  });

  it('7/8 · osiloskop kanallarını, adlarını, renklerini, ölçeklerini ve prob bağlantılarını korur', () => {
    let doc = instantiateTemplate('rc-charge');
    doc = { ...doc, channels: doc.channels.map((c, i) => ({ ...c, name: `Kanal ${i + 1} çğüşöı`, color: '#123abc', voltsPerDiv: 0.5 + i, offset: -1.25, visible: i === 0, lineStyle: 'dashed' as const })) };
    const wire = doc.wires[0];
    doc = setProbe(doc, doc.channels[1].id, 'negative', { type: 'wire', wireId: wire.id });
    const file = roundTrip(doc);
    expect(file.document.channels).toEqual(doc.channels);
    expect(file.document.nextChannelOrdinal).toBe(doc.nextChannelOrdinal);
    const result = simulateTransient(file.document);
    expect(createSignals(file.document, result).size).toBe(createSignals(doc, simulateTransient(doc)).size);
  });

  it('9 · analiz ayarlarını ve başlangıç koşulunu korur', () => {
    const doc = instantiateTemplate('rc-discharge');
    const settings = { ...doc.analysisSettings, method: 'trapezoidal' as const, initialization: 'user' as const, timeStep: 1.5e-5, maxIterations: 37, traceEvery: 3 };
    const file = roundTrip({ ...doc, analysisSettings: settings as CircuitDocument['analysisSettings'] });
    expect(file.document.analysisSettings).toEqual(settings);
    const capacitor = doc.components.find(c => c.kind === 'capacitor')!;
    expect(file.document.components.find(c => c.id === capacitor.id)!.parameters).toEqual(capacitor.parameters);
  });

  it('10 · JSON dışa/içe aktarma bilinmeyen alanları atar ve belgeyi normalize eder', () => {
    const text = mutate(simpleDC(), f => { f.extra = 'x'; f.document.components[0].evil = '<script>'; f.document.result = { nodeVoltages: {} }; });
    const file = parseCircuitFile(text);
    expect(file).not.toHaveProperty('extra');
    expect(file.document.components[0]).not.toHaveProperty('evil');
    expect(file.document).not.toHaveProperty('result');
  });

  it('11 · bozuk, boş, çok büyük veya CircuitMath olmayan JSON dosyasını reddeder', () => {
    expect(() => parseCircuitFile('{"format": "circuitmath-circuit", ')).toThrow(/geçerli JSON değil/);
    expect(() => parseCircuitFile('')).toThrow(CircuitFileError);
    expect(() => parseCircuitFile('[1,2,3]')).toThrow(/devre nesnesi değil/);
    expect(() => parseCircuitFile('{"hello": 1}')).toThrow(/CircuitMath devre dosyası değil/);
    expect(() => parseCircuitFile(' '.repeat(MAX_FILE_BYTES + 1) + '{}')).toThrow(/çok büyük/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.components = Array.from({ length: 2001 }, () => f.document.components[0]); }))).toThrow(/çok büyük/);
  });

  it('12 · geçersiz komponent türünü ve parametreyi reddeder', () => {
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.components[1].kind = 'flux-capacitor'; }))).toThrow(/Geçersiz komponent/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.components[1].parameters.resistance = -5; }))).toThrow(/Geçersiz model veya parametre/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.components[1].parameters.resistance = '1000'; }))).toThrow(CircuitFileError);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.components[1].parameters.secret = 1; }))).toThrow(CircuitFileError);
  });

  it('13 · geçersiz pin, kablo, prob bağlantısını ve yinelenen kimliği reddeder', () => {
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.wires[0].from.pinId = 'gate'; }))).toThrow(/Geçersiz kablo/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.wires[0].to = { type: 'pin', componentId: 'c-missing', pinId: 'a' }; }))).toThrow(/Geçersiz kablo/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.channels[0].positive = { type: 'wire', wireId: 'w-none' }; }))).toThrow(/Geçersiz prob/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.wires[1].id = f.document.wires[0].id; }))).toThrow(/kimlik/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.document.components[1].id = 'bad id/../'; }))).toThrow(/kimlik/);
  });

  it('14 · dosya sürümünü denetler, eski belgeyi taşır ve yeni sürümü reddeder', () => {
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.formatVersion = FILE_FORMAT_VERSION + 1; }))).toThrow(/daha yeni bir CircuitMath sürümü/);
    expect(() => parseCircuitFile(mutate(simpleDC(), f => { f.formatVersion = 'bir'; }))).toThrow(/sürümü okunamadı/);
    // Version 0: a bare Phase 1–8 CircuitDocument (e.g. from the "Veri" inspector).
    const doc = simpleDC();
    const migrated = parseCircuitFile(serializeDocument(doc));
    expect(migrated.formatVersion).toBe(1);
    expect(migrated.circuit.name).toBe(doc.title);
    expect(migrated.document).toEqual(normalizeDocument(doc));
    expect(typeof MIGRATIONS[0]).toBe('function');
  });

  it('başarısız içe aktarma yan etki üretmez (girdi nesnesi değişmez)', () => {
    const doc = simpleDC(), before = JSON.stringify(doc);
    expect(() => parseCircuitFile(mutate(doc, f => { f.document.channels[0].color = 'red'; }))).toThrow();
    expect(JSON.stringify(doc)).toBe(before);
  });

  it('içerik anahtarı geri alma sayacını yok sayar, dosya adı güvenlidir', () => {
    const doc = simpleDC();
    expect(contentKey({ ...doc, revision: 99 })).toBe(contentKey(doc));
    expect(contentKey({ ...doc, title: 'başka' })).not.toBe(contentKey(doc));
    expect(fileBaseName('../RC: şarj/deşarj?*')).toBe('.. RC şarj deşarj');
    expect(fileBaseName('   ')).toBe('devre');
  });

  it('26/27 · bütün hazır devreler kaydedilip yüklendiğinde topoloji ve elektriksel kimlik korunur', () => {
    for (const template of TEMPLATES) {
      const doc = instantiateTemplate(template.id);
      const file = roundTrip(doc);
      expect(file.document, template.id).toEqual(normalizeDocument(doc));
      expect(electricalKey(file.document), template.id).toBe(electricalKey(doc));
    }
  });
});
