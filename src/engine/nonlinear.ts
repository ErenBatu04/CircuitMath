import { finite, NumericalError } from './linear';
import type { NetlistElement } from './types';

export const DIODE_KINDS = new Set(['diode', 'germanium-diode', 'schottky-diode', 'zener', 'led']);
export function diodeParameters(element: NetlistElement) {
  const germanium = element.kind === 'germanium-diode', schottky = element.kind === 'schottky-diode', led = element.kind === 'led';
  const p = element.parameters;
  return { model: p.diodeModel ?? 0, vf: p.forwardVoltage ?? (led ? 2 : germanium || schottky ? .3 : .7),
    Is: p.saturationCurrent ?? (led ? 1e-20 : germanium ? 1e-6 : schottky ? 1e-9 : 1e-12),
    n: p.emissionCoefficient ?? (led ? 2 : germanium ? 1.3 : schottky ? 1.05 : 1), vt: p.thermalVoltage ?? .02585,
    ron: p.onResistance ?? 1, goff: p.offConductance ?? 1e-12,
    vz: p.breakdownVoltage ?? 5.1, iz: p.breakdownCurrent ?? .001 };
}
/** Physical model evaluation and its exact derivative; no exponential clipping or hidden gmin. */
export function diodeIV(element: NetlistElement, voltage: number): { current: number; conductance: number } {
  const p = diodeParameters(element);
  let current = finite(p.goff * voltage), conductance = p.goff;
  if (p.model === 0) {
    if (voltage > p.vf) { current = finite(current + finite((voltage - p.vf) / p.ron)); conductance = finite(conductance + 1 / p.ron); }
    if (element.kind === 'zener' && voltage < -p.vz) { current = finite(current + finite((voltage + p.vz) / p.ron)); conductance = finite(conductance + 1 / p.ron); }
  } else {
    const scale = finite(p.n * p.vt), arg = finite(voltage / scale);
    if (arg > 700) throw new NumericalError('numerical-overflow', `${element.label}: Shockley üstel modeli sayısal aralığı aştı.`);
    const exponential = Math.exp(arg);
    current = finite(current + finite(p.Is * Math.expm1(arg)));
    conductance = finite(conductance + finite(p.Is / scale * exponential));
    if (element.kind === 'zener') {
      const reverseArg = finite((-voltage - p.vz) / scale);
      if (reverseArg > 700) throw new NumericalError('numerical-overflow', `${element.label}: zener ters kırılma üstel modeli sayısal aralığı aştı.`);
      const reverse = Math.exp(reverseArg);
      current = finite(current - finite(p.iz * (reverse - Math.exp(-p.vz / scale))));
      conductance = finite(conductance + finite(p.iz / scale * reverse));
    }
  }
  return { current, conductance };
}
export function diodeEquation(element: NetlistElement): string {
  const p = diodeParameters(element);
  return p.model === 0
    ? `v=Va−Vk; i=${p.goff}·v + max((v−${p.vf})/${p.ron},0)${element.kind === 'zener' ? ` − max((−v−${p.vz})/${p.ron},0)` : ''} A (eğitim modeli, sonlu eğim ve açık kaçak)`
    : `v=Va−Vk; i=${p.goff}·v + ${p.Is}·expm1(v/(${p.n}·${p.vt}))${element.kind === 'zener' ? ` − ${p.iz}·(exp((−v−${p.vz})/(${p.n}·${p.vt}))−exp(−${p.vz}/(${p.n}·${p.vt})))` : ''} A`;
}
