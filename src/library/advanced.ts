import { getDefinition } from '../domain/catalog';
import { createChannel, createDocument, endpointPosition } from '../domain/document';
import type { CircuitDocument, ComponentKind, Endpoint, Point, Rotation } from '../domain/types';
import { DEFAULT_TRANSIENT_SETTINGS } from '../engine/transient';
import type { CircuitTemplate } from './index';

export const ADVANCED_CATEGORIES = ['BJT devreleri', 'MOSFET devreleri', 'Op-amp devreleri', 'Transformatör devreleri', 'Ölçüm ve ek devreler'];
type Part = { id: string; kind: ComponentKind; nets: Record<string, string>; parameters: Record<string, number>; position?: Point };
const part = (id: string, kind: ComponentKind, nets: Record<string, string>, parameters: Record<string, number> = {}): Part => ({ id, kind, nets, parameters });
const r = (id: string, a: string, b: string, resistance = 1000) => part(id, 'resistor', { a, b }, { resistance });
const v = (id: string, a: string, b: string, voltage: number) => part(id, 'dc-source', { a, b }, { voltage });
const ac = (id: string, a: string, b: string, amplitude: number, offset = 0, frequency = 100, waveform = 0) => part(id, 'ac-source', { a, b }, { amplitude, offset, frequency, waveform });
const c = (id: string, a: string, b: string, capacitance = 1e-6) => part(id, 'capacitor', { a, b }, { capacitance });
const diode = (id: string, anode: string, cathode: string, kind: 'diode' | 'led' = 'diode') => part(id, kind, { anode, cathode });
const bjt = (kind: 'npn' | 'pnp', b: string, collector: string, e: string) => part('Q1', kind, { b, c: collector, e });
const mos = (id: string, kind: 'nmos' | 'pmos', g: string, d: string, s: string) => part(id, kind, { g, d, s });
const op = (plus: string, minus: string) => part('U1', 'opamp', { plus, minus, out: 'out', vp: 'vp', vn: 'vn' });
const supply = () => [v('VP', 'vp', '0', 12), v('VN', 'vn', '0', -12)];
type Options = { transient?: boolean; end?: number; h?: number; probes?: [string, string, string][]; refs?: Record<string, number> };

/** Documents only: no precomputed waveforms or template-specific production solve. */
function build(id: string, title: string, parts: Part[], options: Options): CircuitDocument {
  const doc = createDocument(); doc.id = `template-${id}`; doc.title = title;
  if (options.transient) doc.analysisSettings = { type: 'transient', reference: 'ground', ...DEFAULT_TRANSIENT_SETTINGS, endTime: options.end ?? .04, timeStep: options.h ?? .00005, method: 'backward-euler', initialization: 'operating-point', maxTraceSteps: 8, traceEvery: 100 };
  const nets = [...new Set(parts.flatMap(p => Object.values(p.nets)))];
  // Electrical node anchors and separate feedback/load branches form a schematic;
  // geometry never determines electrical connectivity.
  const transistor = parts.some(p => ['npn', 'pnp', 'nmos', 'pmos'].includes(p.kind));
  const analog = parts.some(p => p.kind === 'opamp');
  const magnetic = parts.some(p => p.kind === 'transformer');
  const anchors: Record<string, Point> = analog
    ? { in: { x: 180, y: 300 }, in2: { x: 180, y: 540 }, sum: { x: 420, y: 340 }, plus: { x: 420, y: 460 }, filtered: { x: 420, y: 460 }, threshold: { x: 420, y: 460 }, hp: { x: 300, y: 300 }, out: { x: 840, y: 360 }, vp: { x: 620, y: 100 }, vn: { x: 620, y: 640 }, '0': { x: 900, y: 780 } }
    : magnetic
      ? { in: { x: 240, y: 140 }, sec: { x: 580, y: 140 }, sec2: { x: 580, y: 580 }, out: { x: 920, y: 360 }, '0': { x: 920, y: 740 } }
      : transistor
        ? { vcc: { x: 700, y: 100 }, in: { x: 180, y: 360 }, b: { x: 420, y: 360 }, out: { x: 700, y: 360 }, e: { x: 700, y: 560 }, led: { x: 700, y: 220 }, coil: { x: 700, y: 220 }, '0': { x: 700, y: 780 } }
        : { in: { x: 180, y: 140 }, out: { x: 600, y: 140 }, '0': { x: 600, y: 600 } };
  nets.forEach((net, i) => { anchors[net] ??= { x: 1100, y: 140 + i * 100 }; });
  const pairGroups = new Map<string, Part[]>();
  parts.filter(p => getDefinition(p.kind).pins.length === 2).forEach(p => {
    const key = Object.values(p.nets).sort().join('|'); pairGroups.set(key, [...pairGroups.get(key) ?? [], p]);
  });
  doc.components = parts.map((p, i) => {
    const definition = getDefinition(p.kind);
    let position = p.position ?? { x: 200 + i % 4 * 220, y: 200 + Math.floor(i / 4) * 200 }, rotation: Rotation = 0;
    if (definition.pins.length === 2) {
      const [a, b] = definition.pins.map(pin => anchors[p.nets[pin.id]]), vertical = Math.abs(a.y - b.y) > Math.abs(a.x - b.x);
      const group = pairGroups.get(Object.values(p.nets).sort().join('|'))!, slot = group.indexOf(p) - (group.length - 1) / 2;
      position = { x: (a.x + b.x) / 2 + (vertical ? slot * 150 : 0), y: (a.y + b.y) / 2 + (vertical ? 0 : slot * 150) };
      rotation = vertical ? b.y >= a.y ? 90 : 270 : b.x >= a.x ? 0 : 180;
      if (p.kind.includes('source')) { position.x = p.id === 'VP' || p.id === 'VN' || p.id === 'VCC' ? 80 : p.id === 'V2' ? 260 : 180; position.y = p.id === 'VP' || p.id === 'VCC' ? 200 : p.id === 'VN' ? 620 : 540; rotation = 270; }
      if (analog && ['Rf', 'Cf', 'Rleak'].includes(p.id)) { position = { x: 620, y: p.id === 'Cf' ? 180 : p.id === 'Rleak' ? 80 : 200 }; rotation = 180; }
      if (transistor && p.id === 'RL' && p.nets.a === 'out') position = { x: 900, y: 570 };
      if (magnetic && p.id === 'Rref') position = { x: 520, y: 680 };
    } else if (['npn', 'pnp', 'nmos', 'pmos'].includes(p.kind)) {
      position = { x: 680, y: p.id === 'MP' ? 240 : 400 };
    } else if (p.kind === 'opamp') position = { x: 620, y: 360 };
    else if (p.kind === 'transformer') position = { x: 420, y: p.id === 'T2' ? 520 : 240 };
    else if (p.kind === 'potentiometer') position = { x: 600, y: 320 };
    return { id: p.id, label: p.id, kind: p.kind, position, rotation, modelId: definition.modelId, modelVersion: 1, parameters: { ...Object.fromEntries(definition.parameters.map(p => [p.key, p.defaultValue])), ...p.parameters } };
  });
  doc.junctions = nets.map(net => ({ id: `net-${net}`, position: anchors[net] }));
  const netPosition = new Map(doc.junctions.map(j => [j.id, j.position]));
  for (const p of parts) for (const [pinId, net] of Object.entries(p.nets)) {
    const from: Endpoint = { type: 'pin', componentId: p.id, pinId }, to: Endpoint = { type: 'junction', junctionId: `net-${net}` };
    const start = endpointPosition(doc, from)!, end = netPosition.get(`net-${net}`)!;
    const component = doc.components.find(c => c.id === p.id)!;
    const vertical = component.rotation === 90 || component.rotation === 270;
    const def = getDefinition(p.kind), localPin = def.pins.find(p => p.id === pinId)!;
    const escape = { x: start.x + (localPin.position.x < 0 ? -30 : localPin.position.x > 0 ? 30 : 0), y: start.y + (localPin.position.y < 0 ? -30 : localPin.position.y > 0 ? 30 : 0) };
    const waypoints = def.pins.length === 2 ? [vertical ? { x: start.x, y: end.y } : { x: end.x, y: start.y }] : [escape, { x: escape.x, y: end.y }];
    doc.wires.push({ id: `w-${p.id}-${pinId}`, from, to, waypoints });
  }
  doc.components.push({ id: 'GND', label: 'GND', kind: 'ground', position: { x: netPosition.get('net-0')!.x, y: netPosition.get('net-0')!.y + 50 }, rotation: 0, modelId: 'ground.ideal', modelVersion: 1, parameters: {} });
  doc.wires.push({ id: 'w-GND', from: { type: 'pin', componentId: 'GND', pinId: 'ref' }, to: { type: 'junction', junctionId: 'net-0' }, waypoints: [] });
  const probes = options.probes ?? [['Vin', 'in', '0'], ['Vout', 'out', '0']];
  doc.channels = probes.filter(([, a, b]) => nets.includes(a) && nets.includes(b)).map(([name, a, b], i) => ({ ...createChannel(i + 1), id: `ch-${id}-${i}`, name, positive: { type: 'junction', junctionId: `net-${a}` }, negative: { type: 'junction', junctionId: `net-${b}` } }));
  doc.nextChannelOrdinal = doc.channels.length + 1;
  return doc;
}

export function advancedTemplates(): CircuitTemplate[] {
  const records: CircuitTemplate[] = [];
  const add = (id: string, name: string, category: string, parts: Part[], theory: string, options: Options = {}) => {
    records.push({ id, name, category, subcategory: category, description: theory, objective: `${name}: gerçek terminal gerilimlerini, akımlarını ve model sınırlarını incelemek.`, difficulty: 'İleri', theory, references: options.refs ?? {}, document: build(id, name, parts, options), scope: { timeDiv: options.transient ? (options.end ?? .04) / 10 : .1 } });
  };
  const [B, M, O, T, E] = ADVANCED_CATEGORIES;
  add('npn-switch', 'NPN transistörlü anahtar', B, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 100, 1), r('RB', 'in', 'b', 10000), bjt('npn', 'b', 'out', '0'), r('RL', 'vcc', 'out')], 'Ebers–Moll NPN; giriş kare dalga, kesim/doyum. IB, IC, IE gerçek terminal akımlarıdır.', { transient: true, probes: [['Vin', 'in', '0'], ['VCE', 'out', '0'], ['VBE', 'b', '0']] });
  add('pnp-switch', 'PNP transistörlü anahtar', B, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 100, 1), r('RB', 'in', 'b', 10000), bjt('pnp', 'b', 'out', 'vcc'), r('RL', 'out', '0')], 'PNP yüksek taraf anahtarı; giriş düşükken iletir. PNP terminal akımlarının yönleri NPN ile aynalanır.', { transient: true, probes: [['Vin', 'in', '0'], ['Vout', 'out', '0'], ['VBE', 'b', 'vcc']] });
  add('common-emitter', 'Ortak emitter yükselteç', B, [v('VCC', 'vcc', '0', 10), ac('Vin', 'in', '0', .002, .65), bjt('npn', 'in', 'out', '0'), r('RC', 'vcc', 'out', 2000)], 'Küçük işarette yaklaşık Av=−gmRC; gm=IC/VT. Sonlu genlikte gerçek Ebers–Moll çözülür.', { transient: true });
  add('emitter-follower', 'Ortak collector / emitter follower', B, [v('VCC', 'vcc', '0', 10), ac('Vin', 'in', '0', .1, 2), bjt('npn', 'in', 'vcc', 'out'), r('RE', 'out', '0')], 'Emitter gerilimi base gerilimini VBE farkıyla izler; VBE sabit .7 V değildir.', { transient: true });
  add('bjt-divider-bias', 'Gerilim bölücülü BJT bias devresi', B, [v('VCC', 'vcc', '0', 10), r('R1', 'vcc', 'b', 47000), r('R2', 'b', '0', 10000), r('RC', 'vcc', 'out', 2000), r('RE', 'e', '0', 1000), bjt('npn', 'b', 'out', 'e')], 'Bölücü base akımıyla yüklenir. VB, VE ve IC bağlı Ebers–Moll/KCL sisteminden gelir.', { probes: [['VB', 'b', '0'], ['VCE', 'out', 'e']] });
  add('bjt-led', 'Transistörlü LED sürücü', B, [v('VCC', 'vcc', '0', 5), v('Vin', 'in', '0', 5), r('RB', 'in', 'b', 10000), bjt('npn', 'b', 'out', '0'), r('RLED', 'vcc', 'led', 470), diode('LED1', 'led', 'out', 'led')], 'Seri direnç LED akımını sınırlar. LED ve BJT modelleri aynı MNA sistemindedir.', { transient: true });
  add('nmos-switch', 'NMOS anahtar', M, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 100, 1), mos('M1', 'nmos', 'in', 'out', '0'), r('RL', 'vcc', 'out')], 'NMOS: VGS≤VT kesim; VDS ve Vov ile triode/doyum. Gate akımı ve kapasitans sıfır kabul edilir.', { transient: true });
  add('pmos-switch', 'PMOS anahtar', M, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 100, 1), mos('M1', 'pmos', 'in', 'out', 'vcc'), r('RL', 'out', '0')], 'PMOS yüksek taraf anahtarı; eşik pozitif büyüklük olarak girilir, polarite modelde aynalanır.', { transient: true, probes: [['VGS', 'in', 'vcc'], ['VDS', 'out', 'vcc']] });
  add('common-source', 'Ortak source yükselteç', M, [v('VCC', 'vcc', '0', 10), ac('Vin', 'in', '0', .01, 2), mos('M1', 'nmos', 'in', 'out', '0'), r('RD', 'vcc', 'out', 2000)], 'λ=0, β=1 mA/V², Vov=1 V: IC yerine ID=.5 mA, gm=1 mS ve küçük işaret Av≈−2.', { transient: true, refs: { smallSignalGain: -2 } });
  add('nmos-led', 'NMOS LED sürücü', M, [v('VCC', 'vcc', '0', 5), v('Vin', 'in', '0', 5), mos('M1', 'nmos', 'in', 'out', '0'), r('RLED', 'vcc', 'led', 470), diode('LED1', 'led', 'out', 'led')], 'Gerçek kare kanunlu kanal ve LED seri direnci; gövde diyodu modellenmez.', { transient: true });
  add('cmos-inverter', 'CMOS inverter', M, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 100, 1), mos('MN', 'nmos', 'in', 'out', '0'), mos('MP', 'pmos', 'in', 'out', 'vcc'), r('RL', 'out', '0', 1e6)], 'NMOS/PMOS tamamlayıcı inverter, açık 1 MΩ yük. Kapasitans ve gecikme yoktur; kare giriş olayları genel transient yolundadır.', { transient: true });
  add('opamp-inverting', 'Tersleyen yükselteç', O, [...supply(), v('Vin', 'in', '0', .5), op('0', 'sum'), r('Rin', 'in', 'sum', 10000), r('Rf', 'sum', 'out', 20000), r('RL', 'out', '0', 10000)], 'Sonlu A0/Rin/Rout ile Av≈−Rf/Rin=−2; ideal kazanç ayrı referanstır.', { refs: { idealGain: -2 } });
  add('opamp-noninverting', 'Terslemeyen yükselteç', O, [...supply(), v('Vin', 'in', '0', .5), op('in', 'sum'), r('Rg', 'sum', '0', 10000), r('Rf', 'sum', 'out', 20000), r('RL', 'out', '0', 10000)], 'Negatif geri besleme: Av≈1+Rf/Rg=3. Gerçek model sonlu kazançlıdır.', { refs: { idealGain: 3 } });
  add('opamp-follower', 'Gerilim takipçisi', O, [...supply(), v('Vin', 'in', '0', 2), op('in', 'out'), r('RL', 'out', '0', 10000)], 'Çıkış tersleyen girişe bağlıdır; sonlu A0 ile Av≈1. Besleme rayları sınırlıdır.', { refs: { idealGain: 1 } });
  add('opamp-summer', 'Toplayıcı', O, [...supply(), v('V1', 'in', '0', .5), v('V2', 'in2', '0', 1), op('0', 'sum'), r('R1', 'in', 'sum', 10000), r('R2', 'in2', 'sum', 10000), r('Rf', 'sum', 'out', 10000), r('RL', 'out', '0', 10000)], 'Eşit dirençlerle Vout≈−(V1+V2)=−1.5 V; sonlu model hatası ayrıca ölçülür.');
  add('opamp-difference', 'Fark yükselteci', O, [...supply(), v('V1', 'in', '0', .5), v('V2', 'in2', '0', 1), op('plus', 'sum'), r('R1', 'in', 'sum', 10000), r('Rf', 'sum', 'out', 10000), r('R2', 'in2', 'plus', 10000), r('R3', 'plus', '0', 10000), r('RL', 'out', '0', 10000)], 'Eşit direnç oranlarıyla Vout≈V2−V1=.5 V. Giriş yüklemesi gerçek Rin ile hesaplanır.');
  add('opamp-integrator', 'İntegratör', O, [...supply(), ac('Vin', 'in', '0', .1), op('0', 'sum'), r('Rin', 'in', 'sum', 10000), c('Cf', 'sum', 'out'), r('Rleak', 'sum', 'out', 1e6), r('RL', 'out', '0', 10000)], 'Pratik sızıntılı integratör: H(s)≈−Rf/Rin /(1+sRfC). Sonlu DC kazanç ve çalışma noktası tanımlıdır.', { transient: true, end: .06 });
  add('opamp-differentiator', 'Türev alıcı', O, [...supply(), ac('Vin', 'in', '0', .1), c('Cin', 'in', 'hp', 1e-7), r('Rseries', 'hp', 'sum', 1000), op('0', 'sum'), r('Rf', 'sum', 'out', 10000), r('RL', 'out', '0', 10000)], 'Pratik türev alıcı: H(s)≈−sRfC/(1+sRsC). Seri direnç yüksek frekans kazancını sınırlar.', { transient: true, end: .06 });
  add('opamp-comparator', 'Karşılaştırıcı', O, [...supply(), ac('Vin', 'in', '0', .1), op('in', '0'), r('RL', 'out', '0', 10000)], 'Açık çevrim sonlu kazanç; çıkış besleme rayına doyar. Gecikme ve slew rate modellenmez.', { transient: true });
  add('opamp-lowpass', 'Aktif alçak geçiren filtre', O, [...supply(), ac('Vin', 'in', '0', 1), r('Rfilter', 'in', 'filtered', 10000), c('Cfilter', 'filtered', '0', 1e-7), op('filtered', 'out'), r('RL', 'out', '0', 10000)], 'RC alçak geçiren + sonlu kazançlı takipçi. fc=1/(2πRC)≈159.15 Hz; AC sweep yoktur.', { transient: true, end: .06, refs: { cutoff: 1 / (2 * Math.PI * .001) } });
  add('opamp-highpass', 'Aktif yüksek geçiren filtre', O, [...supply(), ac('Vin', 'in', '0', 1), c('Cfilter', 'in', 'filtered', 1e-7), r('Rfilter', 'filtered', '0', 10000), op('filtered', 'out'), r('RL', 'out', '0', 10000)], 'RC yüksek geçiren + takipçi. Modelin op-amp bant genişliği yoktur; gösterilen kutup harici RC kaynaklıdır.', { transient: true, end: .06 });
  for (const [id, name, ratio] of [['transformer-stepup', 'Gerilim yükseltici transformatör', .5], ['transformer-stepdown', 'Gerilim düşürücü transformatör', 2]] as const) {
    add(id, name, T, [ac('Vin', 'in', '0', 10, 0, 50), part('T1', 'transformer', { p1: 'in', p2: '0', s1: 'out', s2: '0' }, { turnsRatio: ratio }), r('RL', 'out', '0', 1000)], `İdeal cebirsel trafo n=Np/Ns=${ratio}: Vp=nVs, Is=−nIp. Sargı referansları ortak ölçüm toprağına bağlanmıştır; fiziksel DC/çekirdek modeli değildir.`, { transient: true, refs: { ratio } });
  }
  add('transformer-bridge', 'Transformatörlü köprü doğrultucu', T, [ac('Vin', 'in', '0', 20, 0, 50), part('T1', 'transformer', { p1: 'in', p2: '0', s1: 'sec', s2: 'sec2' }, { turnsRatio: 2 }), r('Rref', 'sec2', '0', 1e9), diode('D1', 'sec', 'out'), diode('D2', 'sec2', 'out'), diode('D3', '0', 'sec'), diode('D4', '0', 'sec2'), r('RL', 'out', '0')], 'İdeal cebirsel trafo ve köprü: sekonder 10 Vtepe, yaklaşık iki diyot düşümü. 1 GΩ açık referans direnci sekonder ortak modu belirler.', { transient: true, h: .000025, probes: [['Vp', 'in', '0'], ['Vs', 'sec', 'sec2'], ['Vout', 'out', '0']] });
  add('transformer-center-tap', 'Orta uçlu tam dalga doğrultucu', T, [ac('Vin', 'in', '0', 20, 0, 50), part('T1', 'transformer', { p1: 'in', p2: '0', s1: 'sec', s2: '0' }, { turnsRatio: 2 }), part('T2', 'transformer', { p1: 'in', p2: '0', s1: '0', s2: 'sec2' }, { turnsRatio: 2 }), diode('D1', 'sec', 'out'), diode('D2', 'sec2', 'out'), r('RL', 'out', '0')], 'İki ideal trafo ile ortak primer ve seri zıt fazlı yarım sekonderler. Ortak çekirdek/karşılıklı endüktans modeli yoktur; cebirsel orta uç eşdeğeridir.', { transient: true, probes: [['Vs1', 'sec', '0'], ['Vs2', 'sec2', '0'], ['Vout', 'out', '0']] });
  add('pot-divider', 'Potansiyometreli gerilim bölücü', E, [v('Vin', 'in', '0', 10), part('RV1', 'potentiometer', { a: 'in', w: 'out', b: '0' }), r('RL', 'out', '0', 1e6)], 'x=.5, R=10 kΩ, RL=1 MΩ: yüklenmiş bölücü. Uçlarda görünür Rmin=.001 Ω kullanılır.');
  add('flyback-coil', 'Flyback diyotlu bobin devresi', E, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 100, 1), r('Rcoil', 'vcc', 'coil', 100), part('L1', 'inductor', { a: 'coil', b: 'out' }, { inductance: .01 }), mos('M1', 'nmos', 'in', 'out', '0'), diode('D1', 'out', 'vcc')], 'Açık bobin R/L ve NMOS sürücü; kapanışta indüktör akımı flyback diyodundan dolaşır. Röle veya mekanik kontak taklit edilmez.', { transient: true, h: .00001, probes: [['VGS', 'in', '0'], ['VDS', 'out', '0'], ['VL', 'coil', 'out']] });
  add('meters-example', 'Voltmetre ve ampermetre ölçüm örneği', E, [v('Vin', 'in', '0', 10), part('AM1', 'ammeter', { a: 'in', b: 'out' }), r('RL', 'out', '0'), part('VM1', 'voltmeter', { a: 'out', b: '0' }), part('LA1', 'lamp', { a: 'out', b: '0' }, { resistance: 1000 })], 'İki paralel 1 kΩ yük: voltmetre 10 V, ampermetre 20 mA. Lamba sabit dirençtir, her yük .1 W tüketir.', { refs: { voltage: 10, current: .02 } });
  add('relay-control', 'Röle kontrol devresi', E, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 50, 1), part('K1', 'relay', { cp: 'in', cn: '0', com: 'vcc', no: 'out' }), r('RL', 'out', '0')], 'R/L bobin + histerezisli SPST. |Icoil|≥20 mA çeker, ≤10 mA bırakır. Kontak olayları kabul edilen zaman ızgarasında çözülür; olay zamanı hatası en fazla kullanılan adımdır.', { transient: true, h: .000025 });
  add('transistor-relay', 'Transistörlü röle sürücü', E, [v('VCC', 'vcc', '0', 5), ac('Vin', 'in', '0', 2.5, 2.5, 50, 1), { ...mos('M1', 'nmos', 'in', 'drain', '0'), parameters: { conductionCoefficient: .02 } }, part('K1', 'relay', { cp: 'vcc', cn: 'drain', com: 'vcc', no: 'out' }), diode('D1', 'drain', 'vcc'), r('RL', 'out', '0')], 'NMOS düşük taraf röle sürücüsü ve gerçek flyback diyodu. Bobin enerjisi LI²/2; mekanik gecikme, ark ve kontak sıçraması modellenmez. Kontak durumu yalnız kabul edilmiş zaman sınırında ilerler.', { transient: true, h: .000025, probes: [['VGS', 'in', '0'], ['Vcoil', 'vcc', 'drain'], ['Vout', 'out', '0']] });
  return records;
}
