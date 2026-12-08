import { finite, NumericalError } from './linear';
import type { NetlistElement, StampContext } from './types';
import { relayEquation } from './relay';

export const ADVANCED_KINDS = new Set(['npn', 'pnp', 'nmos', 'pmos', 'opamp', 'potentiometer', 'lamp', 'voltmeter', 'ammeter', 'transformer', 'relay']);
export const NONLINEAR_ADVANCED = new Set(['npn', 'pnp', 'nmos', 'pmos', 'opamp']);
export interface AdvancedEvaluation {
  /** Positive into each terminal; Jacobian rows are dI_pin/dV_other. */
  currents: Record<string, number>; jacobian: Record<string, Record<string, number>>;
  region?: string; operatingPoint: Record<string, number>;
}
export function primaryTerminals(e: NetlistElement): [string, string] {
  const p = e.terminals;
  if (e.kind === 'relay') return [p.cp, p.cn];
  if (e.kind === 'npn' || e.kind === 'pnp') return [p.c, p.e];
  if (e.kind === 'nmos' || e.kind === 'pmos') return [p.d, p.s];
  if (e.kind === 'opamp') return [p.out, p.vn];
  if (e.kind === 'transformer') return [p.p1, p.p2];
  if (p.anode !== undefined) return [p.anode, p.cathode];
  return [p.a, p.b];
}
/** True electrical reference paths; transformer windings never join galvanically. */
export function voltagePaths(e: NetlistElement): [string, string][] {
  const t = e.terminals;
  if (e.kind === 'relay') return [[t.cp, t.cn], [t.com, t.no]];
  if (e.kind === 'voltmeter' || e.kind === 'current-source' || e.kind === 'ac-current-source' || (e.kind === 'switch' && e.parameters.closed === 0)) return [];
  if (e.kind === 'npn' || e.kind === 'pnp') return [[t.b, t.c], [t.b, t.e]];
  if (e.kind === 'nmos' || e.kind === 'pmos') return [[t.d, t.s]];
  if (e.kind === 'opamp') return [[t.plus, t.minus], [t.out, t.vp], [t.out, t.vn]];
  if (e.kind === 'potentiometer') return [[t.a, t.w], [t.w, t.b]];
  if (e.kind === 'transformer') return [[t.p1, t.p2], [t.s1, t.s2]];
  return [primaryTerminals(e)];
}
function blank(e: NetlistElement): AdvancedEvaluation {
  const pins = Object.keys(e.terminals);
  return { currents: Object.fromEntries(pins.map(p => [p, 0])), jacobian: Object.fromEntries(pins.map(p => [p, Object.fromEntries(pins.map(q => [q, 0]))])), operatingPoint: {} };
}
function expJunction(voltage: number, vt: number, scale: number) {
  const argument = finite(voltage / vt);
  if (argument > 700) throw new NumericalError('numerical-overflow', 'Ebers-Moll üstel modeli sayısal aralığı aştı; ileri jonksiyon gerilimini kontrol edin.');
  return { current: finite(scale * Math.expm1(argument)), slope: finite(scale / vt * Math.exp(argument)) };
}
/** Reciprocal, charge-free Ebers–Moll. Is is transport saturation current: αF·IES=αR·ICS=Is. */
export function advancedEvaluation(e: NetlistElement, v: Record<string, number>): AdvancedEvaluation {
  if (!ADVANCED_KINDS.has(e.kind) || e.kind === 'transformer' || e.kind === 'ammeter' || e.kind === 'relay') throw new Error(`${e.kind}: gerilimlerden tek başına terminal akımı hesaplanamaz; ortak MNA dal bilinmeyeni/durum modeli gerekir.`);
  const r = blank(e), p = e.parameters;
  if (e.kind === 'npn' || e.kind === 'pnp') {
    const sign = e.kind === 'npn' ? 1 : -1, af = p.betaForward / (p.betaForward + 1), ar = p.betaReverse / (p.betaReverse + 1);
    const vbe = sign * (v.b - v.e), vbc = sign * (v.b - v.c);
    const jf = expJunction(vbe, p.thermalVoltage, p.saturationCurrent / af), jr = expJunction(vbc, p.thermalVoltage, p.saturationCurrent / ar);
    r.currents.c = finite(sign * (af * jf.current - jr.current));
    r.currents.e = finite(sign * (-jf.current + ar * jr.current));
    r.currents.b = finite(-r.currents.c - r.currents.e);
    const coefficients = { c: [af, -1], e: [-1, ar], b: [1 - af, 1 - ar] };
    for (const [pin, [f, rev]] of Object.entries(coefficients)) {
      r.jacobian[pin].b = finite(f * jf.slope + rev * jr.slope);
      r.jacobian[pin].e = finite(-f * jf.slope); r.jacobian[pin].c = finite(-rev * jr.slope);
    }
    r.region = vbe <= 0 && vbc <= 0 ? 'cutoff' : vbe > 0 && vbc > 0 ? 'saturation' : vbe > 0 ? 'forward-active' : 'reverse-active';
    r.operatingPoint = { vBE: v.b - v.e, vBC: v.b - v.c, vCE: v.c - v.e, iC: r.currents.c, iB: r.currents.b, iE: r.currents.e, betaForward: p.betaForward, betaReverse: p.betaReverse, alphaForward: af, alphaReverse: ar };
  } else if (e.kind === 'nmos' || e.kind === 'pmos') {
    const polarity = e.kind === 'nmos' ? 1 : -1;
    // The effective source is the lower normalized-potential terminal. No body diode is implied.
    const forward = polarity * (v.d - v.s) >= 0, drain = forward ? 'd' : 's', source = forward ? 's' : 'd';
    const u = polarity * (v.g - v[source]) - p.thresholdVoltage, w = polarity * (v[drain] - v[source]);
    const beta = p.conductionCoefficient, lambda = p.channelModulation;
    let id = 0, du = 0, dw = 0;
    if (u <= 0) r.region = 'cutoff';
    else {
      const triode = w < u, base = beta * (triode ? u * w - .5 * w * w : .5 * u * u);
      const baseU = beta * (triode ? w : u), baseW = triode ? beta * (u - w) : 0;
      id = finite(base * (1 + lambda * w)); du = finite(baseU * (1 + lambda * w)); dw = finite(baseW * (1 + lambda * w) + base * lambda);
      r.region = triode ? 'triode' : 'saturation';
    }
    r.currents[drain] = id === 0 ? 0 : finite(polarity * id); r.currents[source] = id === 0 ? 0 : -r.currents[drain];
    r.jacobian[drain].g = du; r.jacobian[drain][drain] = dw; r.jacobian[drain][source] = finite(-du - dw);
    for (const pin of ['g', 'd', 's']) r.jacobian[source][pin] = -r.jacobian[drain][pin];
    r.operatingPoint = { vGS: v.g - v.s, vDS: v.d - v.s, thresholdVoltage: polarity * p.thresholdVoltage, effectiveOverdrive: u, iD: r.currents.d, iG: 0, iS: r.currents.s, gm: du, gds: dw, reversed: forward ? 0 : 1 };
  } else if (e.kind === 'opamp') {
    const lo = v.vn + p.headroom, hi = v.vp - p.headroom, differential = v.plus - v.minus;
    if (hi < lo) throw new NumericalError('invalid-supply', `${e.label}: pozitif besleme negatif beslemenin/headroom sınırının altında.`);
    const midpoint = (v.vp + v.vn) / 2, requested = midpoint + p.openLoopGain * differential, target = Math.max(lo, Math.min(hi, requested));
    const dt: Record<string, number> = Object.fromEntries(Object.keys(v).map(pin => [pin, 0]));
    if (requested < lo) { dt.vn = 1; r.region = 'negative-saturation'; }
    else if (requested > hi) { dt.vp = 1; r.region = 'positive-saturation'; }
    else { dt.plus = p.openLoopGain; dt.minus = -p.openLoopGain; dt.vp = .5; dt.vn = .5; r.region = 'linear'; }
    const outputCurrent = finite((v.out - target) / p.outputResistance), inputCurrent = finite(differential / p.inputResistance);
    r.currents.out = outputCurrent; r.currents.plus = inputCurrent; r.currents.minus = -inputCurrent;
    // Class-B, zero-quiescent-current supply accounting: source from V+, sink to V−.
    const returnPin = outputCurrent <= 0 ? 'vp' : 'vn'; r.currents[returnPin] = -outputCurrent;
    for (const pin of Object.keys(v)) {
      const derivative = finite(((pin === 'out' ? 1 : 0) - dt[pin]) / p.outputResistance);
      r.jacobian.out[pin] = derivative; r.jacobian[returnPin][pin] = -derivative;
    }
    r.jacobian.plus.plus = 1 / p.inputResistance; r.jacobian.plus.minus = -1 / p.inputResistance;
    r.jacobian.minus.plus = -1 / p.inputResistance; r.jacobian.minus.minus = 1 / p.inputResistance;
    r.operatingPoint = { differentialInput: differential, openLoopGain: p.openLoopGain, targetOutput: target, positiveRail: v.vp, negativeRail: v.vn, railMidpoint: midpoint, outputCurrent, vOut: v.out };
  } else if (e.kind === 'potentiometer') {
    const upper = Math.max(p.minimumResistance, p.resistance * p.position), lower = Math.max(p.minimumResistance, p.resistance * (1 - p.position));
    const ia = (v.a - v.w) / upper, ib = (v.b - v.w) / lower;
    r.currents.a = finite(ia); r.currents.b = finite(ib); r.currents.w = finite(-ia - ib);
    r.jacobian.a.a = 1 / upper; r.jacobian.a.w = -1 / upper; r.jacobian.b.b = 1 / lower; r.jacobian.b.w = -1 / lower;
    r.jacobian.w.a = -1 / upper; r.jacobian.w.b = -1 / lower; r.jacobian.w.w = 1 / upper + 1 / lower;
    r.operatingPoint = { upperResistance: upper, lowerResistance: lower, position: p.position };
  } else if (e.kind === 'lamp') {
    const g = 1 / p.resistance; r.currents.a = finite(g * (v.a - v.b)); r.currents.b = -r.currents.a;
    r.jacobian.a.a = g; r.jacobian.a.b = -g; r.jacobian.b.a = -g; r.jacobian.b.b = g;
    r.operatingPoint = { resistance: p.resistance, power: finite((v.a - v.b) * r.currents.a) };
  }
  Object.values(r.currents).forEach(finite);
  return r;
}
/** J(xk)x = J(xk)xk − I(xk), stamped per terminal into the common MNA system. */
export function stampAdvanced(e: NetlistElement, evaluation: AdvancedEvaluation, v: Record<string, number>, c: StampContext) {
  for (const pin of Object.keys(e.terminals)) {
    let rhs = -evaluation.currents[pin];
    for (const other of Object.keys(e.terminals)) {
      const derivative = evaluation.jacobian[pin][other];
      c.matrix(c.nodeIndex(e.terminals[pin]), c.nodeIndex(e.terminals[other]), derivative);
      rhs = finite(rhs + derivative * v[other]);
    }
    c.rhs(c.nodeIndex(e.terminals[pin]), rhs);
  }
}
export function advancedEquation(e: NetlistElement): string {
  const p = e.parameters;
  if (e.kind === 'relay') return relayEquation(e);
  if (e.kind === 'npn' || e.kind === 'pnp') return `Ebers–Moll (${e.kind}): σ=${e.kind === 'npn' ? 1 : -1}; αF=βF/(βF+1), αR=βR/(βR+1); IF=Is/αF·expm1(σ(Vb−Ve)/VT), IR=Is/αR·expm1(σ(Vb−Vc)/VT); Ic=σ(αF·IF−IR), Ie=σ(−IF+αR·IR), Ib=−Ic−Ie; Is=${p.saturationCurrent} A, VT=${p.thermalVoltage} V, βF=${p.betaForward}, βR=${p.betaReverse}. J=dIterminal/dVterminal; charge/early/breakdown not modeled.`;
  if (e.kind === 'nmos' || e.kind === 'pmos') return `Shichman–Hodges (${e.kind}, 3-terminal): σ=${e.kind === 'nmos' ? 1 : -1}; effective source=min(σVd,σVs); u=σ(Vg−Vsource)−${p.thresholdVoltage}; w=σ(Vdrain−Vsource)≥0. I=0 if u≤0; I=${p.conductionCoefficient}·(u·w−w²/2)·(1+${p.channelModulation}w) if 0≤w<u; I=${p.conductionCoefficient}/2·u²·(1+${p.channelModulation}w) if w≥u. IeffectiveDrain=σI, Isource=−IeffectiveDrain, Ig=0; J=dI/dV. No bulk/body diode/capacitance.`;
  if (e.kind === 'opamp') return `Vmid=(Vvp+Vvn)/2; Vtarget=clamp(Vmid+${p.openLoopGain}(Vplus−Vminus), Vvn+${p.headroom}, Vvp−${p.headroom}); Iout=(Vout−Vtarget)/${p.outputResistance}; Iplus=(Vplus−Vminus)/${p.inputResistance}, Iminus=−Iplus. Ivp=−Iout for Iout≤0, Ivn=−Iout for Iout>0 (zero quiescent class-B supply accounting). J=dIterminal/dVterminal. At zero differential input the target is rail midpoint. Static finite-gain education model; no bandwidth/slew-rate/current-limit.`;
  if (e.kind === 'potentiometer') return `Raw=max(${p.minimumResistance}, ${p.resistance}·${p.position}) Ω; Rwb=max(${p.minimumResistance}, ${p.resistance}·(1−${p.position})) Ω; Ia=(Va−Vw)/Raw, Ib=(Vb−Vw)/Rwb, Iw=−Ia−Ib (finite endpoint contact resistance).`;
  if (e.kind === 'transformer') return `Ideal algebraic transformer: n=Np/Ns=${p.turnsRatio}; Vp1−Vp2=n(Vs1−Vs2); Is1=−n·Ip1; Ip2=−Ip1; Is2=−Is1; Pp+Ps=0. Dots p1/s1. No galvanic path between windings; DC algebraic ratio is not magnetic DC behavior.`;
  if (e.kind === 'ammeter') return 'Va−Vb=0 V; current unknown Ia positive a→b (ideal series ammeter; parallel voltage source may be singular/contradictory).';
  if (e.kind === 'voltmeter') return 'Vmeasured=Va−Vb; Ia=Ib=0 A (ideal infinite input resistance; provides no reference path).';
  return `Ia=(Va−Vb)/${p.resistance} Ω; Ib=−Ia; P=(Va−Vb)Ia. Resistive lamp; no temperature/light/thermal model.`;
}
