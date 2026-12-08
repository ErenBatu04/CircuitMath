import type { ComponentDefinition, ComponentKind, ParameterDefinition, Point, UnitOption } from './types';
import { ADVANCED_CATALOG } from './advanced-catalog';

const units = (unit: string, scales: [string, number][]): UnitOption[] => scales.map(([prefix, factor]) => ({ label: prefix + unit, factor }));
const positive = (key: string, label: string, unit: string, defaultValue: number, options: UnitOption[]): ParameterDefinition => ({ key, label, unit, defaultValue, min: 0, exclusiveMin: true, units: options });
const voltage = units('V', [['m', .001], ['', 1], ['k', 1000]]);
const amperes = units('A', [['µ', 1e-6], ['m', .001], ['', 1]]);
const optional = (parameter: ParameterDefinition): ParameterDefinition => ({ ...parameter, optional: true });
const scalar = (key: string, label: string, defaultValue: number, min?: number): ParameterDefinition => ({ key, label, unit: '', defaultValue, min, optional: true, units: [{ label: '', factor: 1 }] });
const waveform = (): ParameterDefinition[] => [
  { ...scalar('waveform', 'Dalga biçimi', 0), choices: [{ value: 0, label: 'Sinüs' }, { value: 1, label: 'Kare' }, { value: 2, label: 'Üçgen' }] },
  { ...scalar('duty', 'Görev oranı (0–1)', .5, 0), exclusiveMin: true, max: 1 },
];
const diodeParameters = (vf: number, saturation: number, emission: number): ParameterDefinition[] => [
  { ...scalar('diodeModel', 'Diyot modeli', 0), choices: [{ value: 0, label: 'Sabit düşüm + seri direnç' }, { value: 1, label: 'Shockley' }] },
  optional(positive('forwardVoltage', 'İleri gerilim düşümü', 'V', vf, voltage)),
  optional(positive('onResistance', 'İletim direnci', 'Ω', 1, units('Ω', [['', 1], ['k', 1000]]))),
  { key: 'offConductance', label: 'Paralel kaçak iletkenliği', unit: 'S', defaultValue: 1e-12, min: 0, optional: true, units: units('S', [['p', 1e-12], ['n', 1e-9], ['µ', 1e-6], ['', 1]]) },
  optional(positive('saturationCurrent', 'Doyma akımı Is', 'A', saturation, units('A', [['p', 1e-12], ['n', 1e-9], ['µ', 1e-6]]))),
  optional(positive('emissionCoefficient', 'Emisyon katsayısı n', '', emission, [{ label: '', factor: 1 }])) ,
  optional(positive('thermalVoltage', 'Termal gerilim Vt', 'V', .02585, voltage)),
];
const twoPins = [{ id: 'a', label: 'A (+)', position: { x: -40, y: 0 } }, { id: 'b', label: 'B (−)', position: { x: 40, y: 0 } }];
function definition(kind: ComponentKind, label: string, prefix: string, category: string, parameters: ParameterDefinition[] = []): ComponentDefinition {
  return { kind, label, prefix, category, parameters, pins: twoPins, modelId: `${kind}.ideal`, modelVersion: 1, simulationStatus: ['resistor', 'dc-source', 'current-source', 'ground', 'switch'].includes(kind) ? 'dc' : 'transient' };
}
export const CATALOG: ComponentDefinition[] = [
  ...ADVANCED_CATALOG,
  definition('resistor', 'Direnç', 'R', 'Pasif elemanlar', [positive('resistance', 'Direnç', 'Ω', 1000, units('Ω', [['', 1], ['k', 1000], ['M', 1e6]]))]),
  definition('capacitor', 'Kondansatör', 'C', 'Pasif elemanlar', [positive('capacitance', 'Kapasite', 'F', 1e-6, units('F', [['p', 1e-12], ['n', 1e-9], ['µ', 1e-6], ['m', .001]])), { key: 'initialVoltage', label: 'Başlangıç gerilimi', unit: 'V', defaultValue: 0, optional: true, units: voltage }]),
  definition('inductor', 'Bobin', 'L', 'Pasif elemanlar', [positive('inductance', 'Endüktans', 'H', .01, units('H', [['µ', 1e-6], ['m', .001], ['', 1]])), { key: 'initialCurrent', label: 'Başlangıç akımı (A → B)', unit: 'A', defaultValue: 0, optional: true, units: amperes }]),
  ...([['diode', 'Diyot', 'D', .7, 1e-12, 1], ['germanium-diode', 'Germanyum diyot', 'DG', .3, 1e-6, 1.3], ['schottky-diode', 'Schottky diyot', 'DS', .3, 1e-9, 1.05], ['led', 'LED', 'LED', 2, 1e-20, 2]] as const).map(([kind, label, prefix, vf, saturation, emission]) => ({ ...definition(kind, label, prefix, 'Diyotlar', diodeParameters(vf, saturation, emission)), pins: [{ ...twoPins[0], id: 'anode', label: 'Anot' }, { ...twoPins[1], id: 'cathode', label: 'Katot' }] })),
  { ...definition('zener', 'Zener diyot', 'ZD', 'Diyotlar', [positive('breakdownVoltage', 'Zener gerilimi', 'V', 5.1, voltage), ...diodeParameters(.7, 1e-12, 1), optional(positive('breakdownCurrent', 'Kırılma akımı Iz', 'A', .001, amperes))]), pins: [{ ...twoPins[0], id: 'anode', label: 'Anot' }, { ...twoPins[1], id: 'cathode', label: 'Katot' }] },
  definition('dc-source', 'DC gerilim kaynağı', 'V', 'Kaynaklar', [{ key: 'voltage', label: 'Gerilim', unit: 'V', defaultValue: 5, units: voltage }]),
  definition('current-source', 'DC akım kaynağı', 'I', 'Kaynaklar', [{ key: 'current', label: 'Akım (A → B)', unit: 'A', defaultValue: .002, units: units('A', [['µ', 1e-6], ['m', .001], ['', 1]]) }]),
  definition('ac-source', 'AC gerilim kaynağı', 'V', 'Kaynaklar', [
    { key: 'amplitude', label: 'Tepe genliği', unit: 'V', defaultValue: 5, min: 0, units: voltage },
    { key: 'offset', label: 'DC ofset', unit: 'V', defaultValue: 0, units: voltage },
    positive('frequency', 'Frekans', 'Hz', 50, units('Hz', [['', 1], ['k', 1000]])),
    { key: 'phase', label: 'Faz', unit: 'rad', defaultValue: 0, units: [{ label: 'rad', factor: 1 }, { label: '°', factor: Math.PI / 180 }] },
    ...waveform(),
  ]),
  definition('ac-current-source', 'Zamana bağlı akım kaynağı', 'I', 'Kaynaklar', [
    { key: 'amplitude', label: 'Tepe genliği', unit: 'A', defaultValue: .002, min: 0, units: amperes },
    { key: 'offset', label: 'DC ofset', unit: 'A', defaultValue: 0, units: amperes },
    positive('frequency', 'Frekans', 'Hz', 50, units('Hz', [['', 1], ['k', 1000]])),
    { key: 'phase', label: 'Faz', unit: 'rad', defaultValue: 0, units: [{ label: 'rad', factor: 1 }, { label: '°', factor: Math.PI / 180 }] }, ...waveform(),
  ]),
  { ...definition('ground', 'Toprak', 'GND', 'Kaynaklar'), pins: [{ id: 'ref', label: 'Referans', position: { x: 0, y: -20 } }] },
  definition('switch', 'Anahtar', 'S', 'Anahtarlar ve röleler', [{ key: 'closed', label: 'Kapalı', unit: '', defaultValue: 0, min: 0, max: 1, units: [{ label: '', factor: 1 }] }]),
];
export const getDefinition = (kind: ComponentKind): ComponentDefinition => {
  const found = CATALOG.find(item => item.kind === kind);
  if (!found) throw new Error('Bilinmeyen komponent türü');
  return found;
};
export function validateParameters(kind: ComponentKind, parameters: Record<string, number>): string[] {
  const definition = getDefinition(kind);
  const errors: string[] = [];
  for (const param of definition.parameters) {
    const value = parameters[param.key];
    if (value === undefined && param.optional) continue;
    if (!Number.isFinite(value) || (param.min !== undefined && (param.exclusiveMin ? value <= param.min : value < param.min)) || (param.max !== undefined && value > param.max) || (param.key === 'duty' && value >= 1) || (param.choices && !param.choices.some(choice => choice.value === value)) || (param.key === 'closed' && value !== 0 && value !== 1)) errors.push(`${param.label}: geçersiz değer`);
  }
  if (Object.keys(parameters).some(key => !definition.parameters.some(p => p.key === key))) errors.push('Bilinmeyen parametre');
  if (kind === 'potentiometer' && parameters.minimumResistance > parameters.resistance) errors.push('Uç segment alt sınırı toplam direnci aşamaz');
  if (kind === 'relay' && (!(parameters.dropoutCurrent < parameters.pickupCurrent) || !(parameters.offResistance > parameters.onResistance))) errors.push('Rölede bırakma < çekme akımı ve açık > kapalı kontak direnci olmalıdır');
  return errors;
}
export function formatParameter(value: number, param: ParameterDefinition): string {
  value ??= param.defaultValue;
  if (param.key === 'diodeModel') return value === 0 ? 'Sabit düşüm' : 'Shockley';
  if (param.choices) return param.choices.find(choice => choice.value === value)?.label ?? String(value);
  const unit = [...param.units].sort((a, b) => b.factor - a.factor).find(option => Math.abs(value) >= option.factor) ?? param.units[param.units.length - 1];
  return `${Number((value / unit.factor).toPrecision(5))} ${unit.label}`.trim();
}
export function rotatePoint(point: Point, degrees: number): Point {
  const angle = degrees * Math.PI / 180;
  return { x: Math.round((point.x * Math.cos(angle) - point.y * Math.sin(angle)) * 1e9) / 1e9, y: Math.round((point.x * Math.sin(angle) + point.y * Math.cos(angle)) * 1e9) / 1e9 };
}

