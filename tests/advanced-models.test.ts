import { describe, expect, it } from 'vitest';
import { advancedEvaluation } from '../src/engine/advanced';
import type { NetlistElement } from '../src/engine/types';
import { getDefinition } from '../src/domain/catalog';
import type { ComponentKind } from '../src/domain/types';

function element(kind: ComponentKind): NetlistElement {
  const d = getDefinition(kind);
  return { id: 'X', label: 'X', kind, modelId: d.modelId, modelVersion: 1, parameters: Object.fromEntries(d.parameters.map(p => [p.key, p.defaultValue])), terminals: Object.fromEntries(d.pins.map(p => [p.id, p.id])) };
}
const near = (x: number, y: number, abs = 1e-12, rel = 1e-6) => expect(Math.abs(x - y)).toBeLessThanOrEqual(abs + rel * Math.abs(y));

describe('Phase8A independent constitutive model checks', () => {
  it.each(['npn', 'pnp'] as const)('%s Ebers–Moll obeys reciprocity, terminal KCL and forward β', kind => {
    const e = element(kind), s = kind === 'npn' ? 1 : -1;
    const r = advancedEvaluation(e, { b: s * .65, c: s * 5, e: 0 });
    const expectedIc = s * e.parameters.saturationCurrent * Math.expm1(.65 / .02585) + s * 2e-14;
    near(r.currents.c, expectedIc); near(r.currents.c + r.currents.b + r.currents.e, 0);
    near(r.currents.c / r.currents.b, 100, 1e-6, 1e-6);
    expect(r.region).toBe('forward-active');
    expect(advancedEvaluation(e, { b: -s, c: s * 5, e: 0 }).region).toBe('cutoff');
    const sat = advancedEvaluation(e, { b: s * .7, c: s * .1, e: 0 });
    expect(sat.region).toBe('saturation'); expect(Math.abs(sat.currents.c / sat.currents.b)).toBeLessThan(100);
    expect(advancedEvaluation(e, { b: s * .1, c: -s * .5, e: s }).region).toBe('reverse-active');
  });
  it.each(['nmos', 'pmos'] as const)('%s cutoff/triode/saturation, threshold, polarity and D/S reversal', kind => {
    const e = element(kind), s = kind === 'nmos' ? 1 : -1;
    expect(advancedEvaluation(e, { g: s, d: 5 * s, s: 0 }).currents.d).toBe(0);
    const triode = advancedEvaluation(e, { g: 3 * s, d: s, s: 0 });
    expect(triode.region).toBe('triode'); near(triode.currents.d, s * .0015);
    const saturated = advancedEvaluation(e, { g: 3 * s, d: 5 * s, s: 0 });
    expect(saturated.region).toBe('saturation'); near(saturated.currents.d, s * .002);
    const reversed = advancedEvaluation(e, { g: 3 * s, d: 0, s });
    near(reversed.currents.d, -triode.currents.d); expect(reversed.operatingPoint.reversed).toBe(1);
    near(reversed.currents.d + reversed.currents.s + reversed.currents.g, 0); expect(reversed.currents.g).toBe(0);
    e.parameters.channelModulation = .02;
    near(advancedEvaluation(e, { g: 3 * s, d: 5 * s, s: 0 }).currents.d, s * .0022);
  });
  const cases: [ComponentKind, Record<string, number>][] = [
    ['npn', { b: .65, c: 3, e: 0 }], ['npn', { b: .7, c: .1, e: 0 }], ['pnp', { b: -.65, c: -3, e: 0 }],
    ['nmos', { g: 3, d: 1, s: 0 }], ['nmos', { g: 3, d: 5, s: 0 }], ['nmos', { g: 3, d: 0, s: 1 }],
    ['pmos', { g: -3, d: -1, s: 0 }], ['pmos', { g: -3, d: -5, s: 0 }], ['pmos', { g: -3, d: 0, s: -1 }],
    ['opamp', { plus: .00001, minus: 0, out: .5, vp: 15, vn: -15 }],
    ['opamp', { plus: .1, minus: 0, out: 10, vp: 15, vn: -15 }],
    ['opamp', { plus: -.1, minus: 0, out: -10, vp: 15, vn: -15 }],
    ['potentiometer', { a: 5, w: 2, b: 0 }], ['lamp', { a: 5, b: -2 }], ['voltmeter', { a: 5, b: -2 }],
  ];
  it.each(cases)('%s analytic Jacobian matches central finite differences at %j', (kind, v) => {
    const e = element(kind); if (kind === 'nmos' || kind === 'pmos') e.parameters.channelModulation = .03;
    const r = advancedEvaluation(e, v), epsilon = kind === 'opamp' ? 1e-9 : 1e-6;
    for (const q of Object.keys(v)) {
      const hi = advancedEvaluation(e, { ...v, [q]: v[q] + epsilon }), lo = advancedEvaluation(e, { ...v, [q]: v[q] - epsilon });
      for (const pin of Object.keys(v)) near(r.jacobian[pin][q], (hi.currents[pin] - lo.currents[pin]) / (2 * epsilon), kind === 'opamp' ? 1e-6 : 1e-10, 2e-6);
    }
    near(Object.values(r.currents).reduce((a, b) => a + b, 0), 0, 1e-10);
    for (const q of Object.keys(v)) near(Object.keys(v).reduce((sum, pin) => sum + r.jacobian[pin][q], 0), 0, 1e-10);
  });
  it('Ebers–Moll does not silently clip overflowing exponential currents', () => {
    expect(() => advancedEvaluation(element('npn'), { b: 30, c: 5, e: 0 })).toThrow(/üstel/);
  });
  it('opamp rails are real and invalid rail ordering is rejected', () => {
    expect(() => advancedEvaluation(element('opamp'), { plus: 0, minus: 0, out: 0, vp: -5, vn: 5 })).toThrow(/besleme/);
  });
  it('five-terminal opamp is invariant to translating all terminal potentials', () => {
    const e = element('opamp'), v = { plus: .00001, minus: 0, out: .5, vp: 15, vn: -15 };
    const reference = advancedEvaluation(e, v), translated = advancedEvaluation(e, Object.fromEntries(Object.entries(v).map(([pin, value]) => [pin, value + 3])));
    for (const pin of Object.keys(v)) near(reference.currents[pin], translated.currents[pin], 1e-9);
    near(translated.operatingPoint.targetOutput, reference.operatingPoint.targetOutput + 3, 1e-9);
  });
  it.each(['transformer', 'ammeter', 'relay'] as const)('%s never fabricates zero currents when branch current/state is missing', kind => {
    expect(() => advancedEvaluation(element(kind), {})).toThrow(/MNA/);
  });
});
