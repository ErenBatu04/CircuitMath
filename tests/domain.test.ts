import { describe, expect, it } from 'vitest';
import { CATALOG, getDefinition, validateParameters } from '../src/domain/catalog';
import {
  addComponent, connect, copySelection, createDocument, deleteSelection,
  electricalKey, endpointKey, endpointPosition, moveComponents, parseDocument,
  pasteClipboard, pinEndpoint, rotateComponents, serializeDocument, splitWire,
  updateParameters, wirePoints,
} from '../src/domain/document';
import type { CircuitDocument, ComponentKind, Point } from '../src/domain/types';
import { compileNetlist } from '../src/compiler/netlist';
import { commitHistory, createHistory, redoHistory, undoHistory } from '../src/state/history';

function populated(kinds: ComponentKind[] = ['resistor', 'resistor', 'resistor']): CircuitDocument {
  return kinds.reduce((doc, kind, index) => addComponent(doc, kind, { x: 100 + index * 200, y: 100 }), createDocument());
}
const terminal = (doc: CircuitDocument, index: number, pinId = 'a') => pinEndpoint(doc.components[index].id, pinId);
const nodeOf = (doc: CircuitDocument, index: number, pinId = 'a') => compileNetlist(doc).nodes.find(node => node.terminals.includes(endpointKey(terminal(doc, index, pinId))))?.id;

describe('ortak belge ve elektriksel topoloji', () => {
  it('Phase 4 komponentleri ve transient ayarları şema v1 JSON round-trip sırasında korunur', () => {
    const doc = populated(['germanium-diode', 'schottky-diode', 'led', 'ac-current-source', 'capacitor', 'inductor']);
    doc.analysisSettings = { type: 'transient', reference: 'ground', startTime: .1, endTime: .2, timeStep: .0001, method: 'trapezoidal', initialization: 'user', maxIterations: 80, absoluteVoltage: 1e-8, absoluteCurrent: 1e-10, relative: 1e-7, traceEvery: 10, maxTraceSteps: 4 };
    expect(parseDocument(serializeDocument(doc))).toEqual(doc);
    const changed = { ...doc, analysisSettings: { ...doc.analysisSettings, timeStep: .00005 } };
    expect(electricalKey(changed)).not.toBe(electricalKey(doc));
    expect(() => parseDocument(JSON.stringify({ ...doc, analysisSettings: { ...doc.analysisSettings, timeStep: 0 } }))).toThrow();
  });

  it('Phase 3 eski C/L/diyot/AC belgelerinde yeni isteğe bağlı parametreleri zorunlu kılmaz', () => {
    const doc = populated(['capacitor', 'inductor', 'diode', 'ac-source']);
    doc.components[0].parameters = { capacitance: 1e-6 };
    doc.components[1].parameters = { inductance: .01 };
    doc.components[2].parameters = {};
    doc.components[3].parameters = { amplitude: 5, offset: 0, frequency: 50, phase: 0 };
    expect(parseDocument(serializeDocument(doc))).toEqual(doc);
    expect(validateParameters('diode', { diodeModel: 2 })).not.toHaveLength(0);
    expect(validateParameters('ac-source', { amplitude: 5, offset: 0, frequency: 50, phase: 0, duty: 1 })).not.toHaveLength(0);
  });

  it('26 sembolün pin kimliği ve DC/transient destek durumu açık ve benzersizdir', () => {
    expect(CATALOG.map(item => item.kind)).toHaveLength(26);
    for (const definition of CATALOG) {
      expect(new Set(definition.pins.map(pin => pin.id)).size).toBe(definition.pins.length);
      expect(definition.simulationStatus).toBe(['capacitor', 'polarized-capacitor', 'inductor', 'diode', 'germanium-diode', 'schottky-diode', 'led', 'zener', 'ac-source', 'ac-current-source'].includes(definition.kind) ? 'transient' : 'dc');
    }
    expect(getDefinition('diode').pins.map(pin => pin.id)).toEqual(['anode', 'cathode']);
    expect(getDefinition('ground').pins.map(pin => pin.id)).toEqual(['ref']);
  });

  it('eklemeyi ızgaraya hizalar; taşıma/döndürme pinleri ve elektriksel kökeni değiştirmez', () => {
    let doc = addComponent(createDocument(), 'resistor', { x: 109, y: 111 });
    const id = doc.components[0].id;
    expect(doc.components[0].position).toEqual({ x: 100, y: 120 });
    const key = electricalKey(doc);
    expect(endpointPosition(doc, pinEndpoint(id, 'a'))).toEqual({ x: 60, y: 120 });
    doc = rotateComponents(doc, [id]);
    expect(endpointPosition(doc, pinEndpoint(id, 'a'))).toEqual({ x: 100, y: 80 });
    expect(endpointPosition(doc, pinEndpoint(id, 'b'))).toEqual({ x: 100, y: 160 });
    doc = moveComponents(doc, [id], { x: 43, y: -21 });
    expect(endpointPosition(doc, pinEndpoint(id, 'a'))).toEqual({ x: 140, y: 60 });
    expect(electricalKey(doc)).toBe(key);
    for (let count = 0; count < 3; count++) doc = rotateComponents(doc, [id]);
    expect(doc.components[0].rotation).toBe(0);
    expect(getDefinition(doc.components[0].kind).pins.map(pin => pin.id)).toEqual(['a', 'b']);
  });

  it('elektriksel anahtar parametre ve bağlantı değişimini algılar; geometriyi ve etiketleri dışlar', () => {
    const doc = populated(['resistor', 'resistor']);
    const key = electricalKey(doc);
    expect(electricalKey({ ...doc, title: 'Başka ad', components: doc.components.map(c => ({ ...c, label: 'Yeni etiket' })) })).toBe(key);
    const changed = updateParameters(doc, doc.components[0].id, { resistance: 2200 });
    expect(electricalKey(changed)).not.toBe(key);
    const forward = connect(doc, terminal(doc, 0), terminal(doc, 1));
    const reverse = connect(doc, terminal(doc, 1), terminal(doc, 0), [{ x: 20, y: 40 }]);
    expect(electricalKey(forward)).toBe(electricalKey(reverse));
    expect(electricalKey(forward)).not.toBe(key);
  });

  it('üst üste gelen pin veya kesişen kabloları kendiliğinden birleştirmez', () => {
    let doc = populated(['resistor', 'resistor', 'resistor', 'resistor']);
    doc.components[0].position = { x: 100, y: 100 };
    doc.components[1].position = { x: 300, y: 100 };
    doc.components[2].position = { x: 200, y: 0 };
    doc.components[3].position = { x: 200, y: 200 };
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1));
    doc = connect(doc, terminal(doc, 2), terminal(doc, 3));
    expect(nodeOf(doc, 0)).toBe(nodeOf(doc, 1));
    expect(nodeOf(doc, 2)).toBe(nodeOf(doc, 3));
    expect(nodeOf(doc, 0)).not.toBe(nodeOf(doc, 2));
    const overlap = populated(['resistor', 'resistor']);
    overlap.components[1].position = { x: 180, y: 100 };
    expect(endpointPosition(overlap, terminal(overlap, 0, 'b'))).toEqual(endpointPosition(overlap, terminal(overlap, 1)));
    expect(nodeOf(overlap, 0, 'b')).not.toBe(nodeOf(overlap, 1));
  });

  it('açık junction ile kablo dalını birleştirir ve orijinal güzergâhı korur', () => {
    let doc = populated();
    doc.components[1].position = { x: 300, y: 260 };
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1));
    const originalWire = doc.wires[0];
    const split = splitWire(doc, originalWire.id, { x: 261, y: 180 });
    expect(split.document.junctions).toHaveLength(1);
    expect(split.document.junctions[0].position).toEqual({ x: 260, y: 180 });
    expect(split.document.wires).toHaveLength(2);
    const points = split.document.wires.flatMap(wire => wirePoints(split.document, wire.id));
    const distinct: Point[] = [];
    for (const point of points) if (!distinct.length || JSON.stringify(distinct[distinct.length - 1]) !== JSON.stringify(point)) distinct.push(point);
    expect(distinct).toEqual([{ x: 60, y: 100 }, { x: 260, y: 100 }, { x: 260, y: 180 }, { x: 260, y: 260 }]);
    const branched = connect(split.document, split.endpoint, terminal(doc, 2));
    expect(nodeOf(branched, 0)).toBe(nodeOf(branched, 2));
    expect(nodeOf(branched, 1)).toBe(nodeOf(branched, 2));
    expect(compileNetlist(branched).simulationReady).toBe(false);
  });

  it('kablo ucundan dallanırken gereksiz düğüm oluşturmaz; tekrarlı bağlantıyı eklemez', () => {
    let doc = populated(['resistor', 'resistor']);
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1));
    expect(connect(doc, terminal(doc, 1), terminal(doc, 0))).toBe(doc);
    expect(connect(doc, terminal(doc, 0), terminal(doc, 0))).toBe(doc);
    const split = splitWire(doc, doc.wires[0].id, endpointPosition(doc, terminal(doc, 0))!);
    expect(split.document).toBe(doc);
    expect(split.endpoint).toEqual(terminal(doc, 0));
    expect(() => connect(doc, terminal(doc, 0), pinEndpoint('missing', 'a'))).toThrow('Geçersiz bağlantı ucu');
  });

  it('tüm ground sembollerini tek referans düğümüne bağlar ve eksik bağlantıyı tanılar', () => {
    let doc = populated(['resistor', 'ground', 'ground']);
    const without = compileNetlist(populated(['resistor']));
    expect(without.referenceNodeId).toBeNull();
    expect(without.diagnostics.some(item => item.code === 'missing-ground')).toBe(true);
    doc = connect(doc, terminal(doc, 0, 'b'), terminal(doc, 1, 'ref'));
    const netlist = compileNetlist(doc);
    expect(netlist.referenceNodeId).toBe('0');
    expect(nodeOf(doc, 1, 'ref')).toBe('0');
    expect(nodeOf(doc, 2, 'ref')).toBe('0');
    expect(netlist.elements[0].terminals.b).toBe('0');
    expect(netlist.diagnostics.filter(item => item.code === 'unconnected-pin')).toHaveLength(1);
    expect(netlist.diagnostics.some(item => item.code === 'model-unavailable')).toBe(false);
    expect(compileNetlist(populated(['capacitor'])).diagnostics.some(item => item.code === 'model-unavailable')).toBe(true);
  });

  it('silinen komponentin bağlı kablolarını ve prob referanslarını atomik temizler', () => {
    let doc = populated(['resistor', 'resistor']);
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1));
    doc.channels[0].positive = terminal(doc, 0);
    doc.channels[0].negative = terminal(doc, 1);
    const clean = deleteSelection(doc, [doc.components[0].id]);
    expect(clean.wires).toHaveLength(0);
    expect(clean.channels[0].positive).toBeNull();
    expect(clean.channels[0].negative).toEqual(terminal(doc, 1));
    expect(parseDocument(serializeDocument(clean))).toEqual(clean);
  });
});

describe('JSON ve çalışma zamanı doğrulaması', () => {
  it('SI değerleri, bağlantılar, kimlikler ve probları JSON round-trip ile korur', () => {
    let doc = populated(['capacitor', 'dc-source']);
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1), [{ x: 200, y: 140 }]);
    doc.channels[1].positive = terminal(doc, 0);
    const restored = parseDocument(serializeDocument(doc));
    expect(restored).toEqual(doc);
    expect(electricalKey(restored)).toBe(electricalKey(doc));
    restored.components[0].parameters.capacitance = 22e-6;
    expect(doc.components[0].parameters.capacitance).toBe(1e-6);
  });

  it.each([0, -1, NaN, Infinity])('geçersiz direnç değeri %s için belgeyi değiştirmez', value => {
    const doc = populated(['resistor']);
    expect(() => updateParameters(doc, doc.components[0].id, { resistance: value })).toThrow();
    expect(doc.components[0].parameters.resistance).toBe(1000);
  });

  it('eksik/bilinmeyen parametreleri, kesirli anahtar ve negatif frekansı reddeder', () => {
    expect(validateParameters('resistor', {})).not.toHaveLength(0);
    expect(validateParameters('resistor', { resistance: 1000, unknown: 1 })).not.toHaveLength(0);
    expect(validateParameters('switch', { closed: .5 })).not.toHaveLength(0);
    expect(validateParameters('ac-source', { amplitude: 5, offset: 0, frequency: -50, phase: 0 })).not.toHaveLength(0);
  });

  it.each(['90', null, true])('rotation alanında sayısal olmayan %s değerini reddeder', rotation => {
    const doc = populated(['resistor']);
    const corrupt = { ...doc, components: [{ ...doc.components[0], rotation }] };
    expect(() => parseDocument(JSON.stringify(corrupt))).toThrow();
  });

  it('yinelenen kimlikleri, bilinmeyen pin/modeli, geçersiz probu ve sürümü reddeder', () => {
    const doc = populated(['resistor', 'resistor']);
    expect(() => parseDocument(JSON.stringify({ ...doc, components: [doc.components[0], doc.components[0]] }))).toThrow();
    expect(() => parseDocument(JSON.stringify({ ...doc, junctions: [{ id: doc.components[0].id, position: { x: 0, y: 0 } }] }))).toThrow();
    expect(() => parseDocument(JSON.stringify({ ...doc, wires: [{ id: 'bad-wire', from: terminal(doc, 0), to: terminal(doc, 1, 'unknown'), waypoints: [] }] }))).toThrow();
    expect(() => parseDocument(JSON.stringify({ ...doc, components: [{ ...doc.components[0], modelId: 'unknown' }] }))).toThrow();
    expect(() => parseDocument(JSON.stringify({ ...doc, channels: [{ ...doc.channels[0], positive: terminal(doc, 0, 'unknown') }, doc.channels[1]] }))).toThrow();
    expect(() => parseDocument(JSON.stringify({ ...doc, schemaVersion: 2 }))).toThrow();
    expect(() => parseDocument(JSON.stringify({ ...doc, revision: -1 }))).toThrow();
    expect(() => parseDocument('x'.repeat(2_000_001))).toThrow('çok büyük');
  });
});

describe('seçim kopyalama ve işlem geçmişi', () => {
  it('yalnız iç bağlantıları yeni pin/komponent/kablo kimlikleriyle yapıştırır', () => {
    let doc = populated();
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1));
    doc = connect(doc, terminal(doc, 1, 'b'), terminal(doc, 2));
    const clipboard = copySelection(doc, doc.components.slice(0, 2).map(c => c.id));
    expect(clipboard.components).toHaveLength(2);
    expect(clipboard.wires).toHaveLength(1);
    const result = pasteClipboard(doc, clipboard);
    expect(result.document.components).toHaveLength(5);
    expect(result.document.wires).toHaveLength(3);
    const copied = result.document.wires[2];
    expect(copied.id).not.toBe(doc.wires[0].id);
    expect(copied.from).toEqual(pinEndpoint(result.ids[0], 'a'));
    expect(copied.to).toEqual(pinEndpoint(result.ids[1], 'a'));
    expect(result.document.components[3].position).toEqual({ x: 140, y: 140 });
    expect(new Set(result.document.components.map(c => c.label)).size).toBe(5);
    expect(parseDocument(serializeDocument(result.document))).toEqual(result.document);
  });

  it('haricî dalı dışlarken seçili komponentler arasındaki junction yolunu korur', () => {
    let doc = populated();
    doc = connect(doc, terminal(doc, 0), terminal(doc, 1));
    const split = splitWire(doc, doc.wires[0].id, { x: 160, y: 100 });
    doc = connect(split.document, split.endpoint, terminal(doc, 2));
    const clipboard = copySelection(doc, doc.components.slice(0, 2).map(c => c.id));
    expect(clipboard.junctions).toHaveLength(1);
    expect(clipboard.wires).toHaveLength(2);
    const pasted = pasteClipboard(createDocument(), clipboard).document;
    expect(nodeOf(pasted, 0)).toBe(nodeOf(pasted, 1));
    expect(parseDocument(serializeDocument(pasted))).toEqual(pasted);
  });

  it('undo/redo monoton revision üretir ve yeni işlem redo dalını siler', () => {
    let state = createHistory(createDocument());
    expect(undoHistory(state)).toBe(state);
    expect(redoHistory(state)).toBe(state);
    state = commitHistory(state, addComponent(state.present, 'resistor', { x: 100, y: 100 }));
    expect(state.present.revision).toBe(1);
    state = commitHistory(state, updateParameters(state.present, state.present.components[0].id, { resistance: 2200 }));
    expect(state.present.revision).toBe(2);
    state = undoHistory(state);
    expect(state.present.revision).toBe(3);
    expect(state.present.components[0].parameters.resistance).toBe(1000);
    state = redoHistory(state);
    expect(state.present.revision).toBe(4);
    expect(state.present.components[0].parameters.resistance).toBe(2200);
    state = undoHistory(state);
    state = commitHistory(state, rotateComponents(state.present, [state.present.components[0].id]));
    expect(state.present.revision).toBe(6);
    expect(state.future).toHaveLength(0);
    expect(redoHistory(state)).toBe(state);
  });
});
