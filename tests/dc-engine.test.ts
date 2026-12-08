import { describe, expect, it } from 'vitest';
import { compileNetlist } from '../src/compiler/netlist';
import { electricalKey, moveComponents, rotateComponents, updateParameters } from '../src/domain/document';
import { simulateDC, solveDC } from '../src/engine';
import type { CircuitDocument } from '../src/domain/types';
import { basicSpecs, dcDocument } from './dc-fixtures';
import { solveLinear } from '../src/engine/linear';

const ABS_V = 1e-8, ABS_I = 1e-10, REL = 1e-7;
function near(actual: number, expected: number, abs = ABS_V) {
  expect(Number.isFinite(actual)).toBe(true);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(abs + REL * Math.abs(expected));
}
function successful(doc: CircuitDocument) {
  const result = simulateDC(doc);
  expect(result.status, JSON.stringify(result.diagnostics)).toBe('success');
  if (result.status !== 'success') throw new Error(JSON.stringify(result.diagnostics));
  for (const spec of doc.components) {
    if (spec.kind === 'ground') continue;
    const output = result.components.find(c => c.componentId === spec.id)!;
    if (spec.kind === 'resistor') near(output.current, output.voltage / spec.parameters.resistance, ABS_I);
    if (spec.kind === 'dc-source') near(output.voltage, spec.parameters.voltage);
    if (spec.kind === 'current-source') near(output.current, spec.parameters.current, ABS_I);
    if (spec.kind === 'switch') {
      if (spec.parameters.closed === 1) near(output.voltage, 0);
      else near(output.current, 0, ABS_I);
    }
  }
  return result;
}
type Success = ReturnType<typeof successful>;
function element(result: Success, id: string) {
  const found = result.components.find(c => c.componentId === id);
  expect(found, id).toBeDefined();
  return found!;
}
function balances(result: Success) {
  const kcl: Record<string, number> = {};
  let power = 0, absolutePower = 0;
  for (const c of result.components) {
    for (const value of [c.voltage, c.current, c.power]) expect(Number.isFinite(value)).toBe(true);
    near(c.voltage, result.nodeVoltages[c.nodeA] - result.nodeVoltages[c.nodeB]);
    near(c.power, c.voltage * c.current, 1e-12);
    kcl[c.nodeA] = (kcl[c.nodeA] ?? 0) + c.current;
    kcl[c.nodeB] = (kcl[c.nodeB] ?? 0) - c.current;
    power += c.power; absolutePower += Math.abs(c.power);
  }
  Object.values(kcl).forEach(value => near(value, 0, ABS_I));
  expect(Math.abs(power)).toBeLessThanOrEqual(1e-12 + REL * absolutePower);
  near(result.nodeVoltages['0'], 0);
  result.trace.A.forEach((row, i) => {
    const ax = row.reduce((sum, a, j) => sum + a * result.trace.x[j], 0);
    const scale = row.reduce((sum, a, j) => sum + Math.abs(a * result.trace.x[j]), Math.abs(result.trace.b[i]));
    const abs = result.trace.equations[i].unit === 'A' ? ABS_I : ABS_V;
    expect(Math.abs(ax - result.trace.b[i])).toBeLessThanOrEqual(abs + REL * scale);
  });
}
function failed(doc: CircuitDocument, code: string) {
  const result = simulateDC(doc);
  expect(result.status).toBe('failed');
  expect(result.diagnostics.map(d => d.code)).toContain(code);
  expect('components' in result).toBe(false);
  return result;
}

describe('Phase 3 independent analytical DC references', () => {
  it('Test 1: 10 V / 1 kΩ gives +10 mA resistor, −10 mA source and ±0.1 W', () => {
    const result = successful(dcDocument(basicSpecs));
    near(element(result, 'R1').current, .01, ABS_I);
    near(element(result, 'V1').current, -.01, ABS_I);
    near(element(result, 'R1').power, .1, 1e-12);
    near(element(result, 'V1').power, -.1, 1e-12);
    balances(result);
  });

  it('Test 2: series 1 kΩ + 1 kΩ gives 5 mA and middle node 5 V', () => {
    const result = successful(dcDocument([
      basicSpecs[0], { id: 'R1', kind: 'resistor', a: 'p', b: 'm', value: 1000 },
      { id: 'R2', kind: 'resistor', a: 'm', b: '0', value: 1000 },
    ]));
    near(element(result, 'R1').current, .005, ABS_I);
    near(element(result, 'R2').current, .005, ABS_I);
    near(result.nodeVoltages[element(result, 'R2').nodeA], 5);
    balances(result);
  });

  it('Test 3: parallel 1 kΩ / 2 kΩ gives total 15 mA', () => {
    const result = successful(dcDocument([...basicSpecs, { id: 'R2', kind: 'resistor', a: 'p', b: '0', value: 2000 }]));
    near(element(result, 'R1').current, .01, ABS_I);
    near(element(result, 'R2').current, .005, ABS_I);
    near(element(result, 'V1').current, -.015, ABS_I);
    balances(result);
  });

  it('Test 4: 12 V / 2 kΩ / 4 kΩ divider gives 8 V and 2 mA', () => {
    const result = successful(dcDocument([
      { ...basicSpecs[0], value: 12 }, { id: 'R1', kind: 'resistor', a: 'p', b: 'm', value: 2000 },
      { id: 'R2', kind: 'resistor', a: 'm', b: '0', value: 4000 },
    ]));
    near(element(result, 'R2').voltage, 8);
    near(element(result, 'R1').current, .002, ABS_I);
    balances(result);
  });

  it('Test 5: balanced Wheatstone bridge has zero bridge voltage/current', () => {
    const result = successful(dcDocument([
      basicSpecs[0],
      { id: 'R1', kind: 'resistor', a: 'p', b: 'l', value: 1000 },
      { id: 'R2', kind: 'resistor', a: 'l', b: '0', value: 2000 },
      { id: 'R3', kind: 'resistor', a: 'p', b: 'r', value: 2000 },
      { id: 'R4', kind: 'resistor', a: 'r', b: '0', value: 4000 },
      { id: 'R5', kind: 'resistor', a: 'l', b: 'r', value: 3300 },
    ]));
    near(element(result, 'R5').voltage, 0);
    near(element(result, 'R5').current, 0, ABS_I);
    near(element(result, 'V1').current, -.005, ABS_I);
    balances(result);
  });

  it('Test 6: independent 10 V and 4 V sources exchange 6 mA through 1 kΩ', () => {
    const result = successful(dcDocument([
      basicSpecs[0], { id: 'V2', kind: 'dc-source', a: 'q', b: '0', value: 4 },
      { id: 'R1', kind: 'resistor', a: 'p', b: 'q', value: 1000 },
    ]));
    near(element(result, 'R1').current, .006, ABS_I);
    near(element(result, 'V1').power, -.06, 1e-12);
    near(element(result, 'V2').power, .024, 1e-12);
    near(element(result, 'R1').power, .036, 1e-12);
    balances(result);
  });

  it('reference-free voltage source between two non-ground nodes stamps a supernode constraint', () => {
    const result = successful(dcDocument([
      basicSpecs[0], { id: 'V2', kind: 'dc-source', a: 'q', b: 'p', value: 4 },
      { id: 'R1', kind: 'resistor', a: 'q', b: '0', value: 1000 },
    ]));
    near(element(result, 'R1').voltage, 14);
    near(element(result, 'V2').current, -.014, ABS_I);
    balances(result);
  });

  it.each([.002, -.002, 0])('Test 7: current source 0→p %s A with 1 kΩ uses declared a→b direction', current => {
    const result = successful(dcDocument([
      { id: 'I1', kind: 'current-source', a: '0', b: 'p', value: current }, basicSpecs[1],
    ]));
    near(element(result, 'R1').voltage, current * 1000);
    near(element(result, 'R1').current, current, ABS_I);
    near(element(result, 'I1').current, current, ABS_I);
    balances(result);
  });

  it.each([0, 1])('Test 8: ideal series switch state %s uses exact open/closed behavior', closed => {
    const result = successful(dcDocument([
      basicSpecs[0], { id: 'R1', kind: 'resistor', a: 'p', b: 'm', value: 1000 },
      { id: 'S1', kind: 'switch', a: 'm', b: '0', value: closed },
    ]));
    near(element(result, 'R1').current, closed ? .01 : 0, ABS_I);
    near(element(result, 'S1').voltage, closed ? 0 : 10);
    near(element(result, 'S1').current, closed ? .01 : 0, ABS_I);
    near(element(result, 'S1').power, 0, 1e-12);
    balances(result);
  });

  it('Test 10: parameter changes and series→parallel rewiring change A/b/x, geometry does not', () => {
    const doc = dcDocument([
      basicSpecs[0], { id: 'R1', kind: 'resistor', a: 'p', b: 'm', value: 1000 },
      { id: 'R2', kind: 'resistor', a: 'm', b: '0', value: 1000 },
    ]);
    const first = successful(doc);
    const moved = rotateComponents(moveComponents(doc, ['R1'], { x: 40, y: 60 }), ['R1']);
    expect(electricalKey(moved)).toBe(electricalKey(doc));
    expect(successful(moved).trace.A).toEqual(first.trace.A);
    const changed = updateParameters(doc, 'R2', { resistance: 3000 });
    const second = successful(changed);
    expect(second.simulationRevision).not.toBe(first.simulationRevision);
    expect(second.trace.A).not.toEqual(first.trace.A);
    near(element(second, 'R1').current, .0025, ABS_I);
    near(element(second, 'R2').voltage, 7.5);
    const changedSource = successful(updateParameters(changed, 'V1', { voltage: 20 }));
    expect(changedSource.trace.b).not.toEqual(second.trace.b);
    near(element(changedSource, 'R2').voltage, 15);
    const rewired = structuredClone(doc);
    rewired.wires.find(w => w.id === 'wire-R1-b')!.to = { type: 'junction', junctionId: 'net-0' };
    rewired.wires.find(w => w.id === 'wire-R2-a')!.to = { type: 'junction', junctionId: 'net-p' };
    // The old midpoint junction is no longer part of the electrical document.
    rewired.junctions = rewired.junctions.filter(j => j.id !== 'net-m');
    const third = successful(rewired);
    expect(third.trace.A).not.toEqual(first.trace.A);
    near(element(third, 'V1').current, -.02, ABS_I);
    [first, second, changedSource, third].forEach(balances);
    expect(solveDC(compileNetlist(changed)).status).toBe('success');
  });
});

describe('Phase 3 failure diagnostics and legitimate ideal connections', () => {
  it('Test 9a: missing ground is explicit', () => failed(dcDocument(basicSpecs, false), 'missing-ground'));
  it('Test 9b: resistor island remains floating although both pins are wired', () => {
    failed(dcDocument([...basicSpecs, { id: 'R2', kind: 'resistor', a: 'u', b: 'v', value: 1000 }]), 'floating-node');
  });
  it('a current-source-only voltage path cannot anchor a floating island', () => {
    failed(dcDocument([
      { id: 'I1', kind: 'current-source', a: '0', b: 'u', value: .001 },
      { id: 'R1', kind: 'resistor', a: 'u', b: 'v', value: 1000 },
    ]), 'floating-node');
  });
  it('an open switch cannot anchor a floating island', () => {
    failed(dcDocument([
      { id: 'S1', kind: 'switch', a: '0', b: 'u', value: 0 },
      { id: 'R1', kind: 'resistor', a: 'u', b: 'v', value: 1000 },
    ]), 'floating-node');
  });
  it('an unwired component pin is identified before solution', () => {
    const doc = dcDocument(basicSpecs);
    doc.wires = doc.wires.filter(w => w.id !== 'wire-R1-b');
    failed(doc, 'unconnected-pin');
  });
  it('a failed topology compilation retains the submitted electrical revision', () => {
    const doc = dcDocument(basicSpecs);
    doc.wires[0].to = { type: 'junction', junctionId: 'missing-junction' };
    const revision = electricalKey(doc);
    const result = failed(doc, 'invalid-document');
    expect(result.documentId).toBe(doc.id);
    expect(result.simulationRevision).toBe(revision);
    expect(result.diagnostics[0].message).toContain('missing-junction');
  });
  it('Test 9c: parallel unequal voltage sources are contradictory', () => {
    failed(dcDocument([...basicSpecs, { id: 'V2', kind: 'dc-source', a: 'p', b: '0', value: 5 }]), 'conflicting-voltage-sources');
  });
  it('parallel equal voltage sources are singular, with indeterminate branch currents', () => {
    failed(dcDocument([...basicSpecs, { id: 'V2', kind: 'dc-source', a: 'p', b: '0', value: 10 }]), 'singular-matrix');
  });
  it('a three-source contradictory loop is diagnosed independently of grounding', () => {
    failed(dcDocument([
      { id: 'V1', kind: 'dc-source', a: 'p', b: '0', value: 10 },
      { id: 'V2', kind: 'dc-source', a: 'q', b: 'p', value: 5 },
      { id: 'V3', kind: 'dc-source', a: 'q', b: '0', value: 20 },
    ]), 'conflicting-voltage-sources');
  });
  it('a nonzero voltage source short is contradictory', () => {
    const doc = dcDocument(basicSpecs);
    doc.wires.push({ id: 'short-source', from: { type: 'junction', junctionId: 'net-p' }, to: { type: 'junction', junctionId: 'net-0' }, waypoints: [] });
    failed(doc, 'conflicting-voltage-sources');
  });
  it('a shunted resistor is a valid zero-current ideal connection', () => {
    const result = successful(dcDocument([
      ...basicSpecs, { id: 'R2', kind: 'resistor', a: 'p', b: 'p', value: 1000 },
    ]));
    near(element(result, 'R2').current, 0, ABS_I);
    balances(result);
  });
  it('an ordinary closed ideal switch in series is not classified as a short error', () => {
    const result = successful(dcDocument([
      { ...basicSpecs[0], a: 's' }, { id: 'S1', kind: 'switch', a: 's', b: 'p', value: 1 }, basicSpecs[1],
    ]));
    near(element(result, 'S1').current, .01, ABS_I);
    balances(result);
  });
  it.each([0, -1, NaN, Infinity, -Infinity])('resistance %s is rejected before stamping', resistance => {
    const doc = dcDocument(basicSpecs);
    doc.components.find(c => c.id === 'R1')!.parameters.resistance = resistance;
    failed(doc, 'invalid-parameter');
  });
  it.each(['dc-source', 'current-source'] as const)('NaN and Infinity %s values are rejected', kind => {
    const doc = dcDocument([{ id: 'S', kind, a: 'p', b: '0', value: 1 }, basicSpecs[1]]);
    for (const value of [NaN, Infinity, -Infinity]) {
      doc.components[0].parameters[kind === 'dc-source' ? 'voltage' : 'current'] = value;
      failed(doc, 'invalid-parameter');
    }
  });
  it('fractional switch state is rejected rather than rounded', () => {
    failed(dcDocument([...basicSpecs, { id: 'S1', kind: 'switch', a: 'p', b: '0', value: .5 }]), 'invalid-parameter');
  });
  it.each(['capacitor', 'inductor', 'diode', 'zener', 'ac-source'] as const)('unsupported %s is never ignored', kind => {
    failed(dcDocument([...basicSpecs, { id: 'U1', kind, a: 'p', b: '0' }]), 'unsupported-component');
  });
  it('unknown model versions are not treated as supported ideal models', () => {
    const netlist = compileNetlist(dcDocument(basicSpecs));
    netlist.elements[0].modelVersion = 999;
    const result = solveDC(netlist);
    expect(result.status).toBe('failed');
    expect(result.diagnostics.map(d => d.code)).toContain('unsupported-component');
  });
  it('finite inputs whose derived conductance overflows fail explicitly', () => {
    const doc = dcDocument(basicSpecs);
    doc.components.find(c => c.id === 'R1')!.parameters.resistance = Number.MIN_VALUE;
    failed(doc, 'numerical-overflow');
  });
  it('finite inputs whose calculated power overflows cannot return a successful solution', () => {
    const result = simulateDC(dcDocument([{ ...basicSpecs[0], value: 1e200 }, { ...basicSpecs[1], value: 1 }]));
    expect(result.status).toBe('failed');
    expect(result.diagnostics.some(d => /numerical|overflow/.test(d.code))).toBe(true);
  });
});

describe('general solver numerical properties', () => {
  it.each([1e12, 1e15])('catastrophic common-mode cancellation at %s V fails physical component KCL acceptance', commonMode => {
    const result = failed(dcDocument([
      { id: 'V1', kind: 'dc-source', a: 'p', b: '0', value: commonMode },
      { id: 'V2', kind: 'dc-source', a: 'q', b: '0', value: commonMode + 1 },
      { id: 'R1', kind: 'resistor', a: 'p', b: 'q', value: 3 },
    ]), 'kcl-balance-error');
    expect(result.trace?.residual?.maxScaled).toBeLessThanOrEqual(1);
    expect(result.trace?.checks?.maxKCLScaled).toBeGreaterThan(1);
    const checks = result.trace!.checks!;
    for (const [nodeId, residual] of Object.entries(checks.kcl)) {
      near(checks.kclScaled[nodeId], Math.abs(residual) / checks.kclTolerances[nodeId], 1e-12);
      expect(Number.isFinite(checks.kclTolerances[nodeId])).toBe(true);
      expect(checks.kclTolerances[nodeId]).toBeGreaterThanOrEqual(ABS_I);
    }
  });
  it('partial pivoting solves a system whose leading diagonal entry is zero', () => {
    const matrix = [[0, 2], [1, 3]], rhs = [4, 7];
    const original = structuredClone(matrix);
    const result = solveLinear(matrix, rhs);
    near(result.x[0], 1); near(result.x[1], 2);
    expect(result.pivotRows[0]).toBe(1);
    expect(matrix).toEqual(original);
    expect(rhs).toEqual([4, 7]);
  });

  it('the trace reassembles the actual A and b from component contributions', () => {
    const result = successful(dcDocument([
      ...basicSpecs, { id: 'I1', kind: 'current-source', a: '0', b: 'p', value: .002 },
    ]));
    const { trace } = result;
    const A = trace.A.map(row => row.map(() => 0)), b = trace.b.map(() => 0);
    for (const stamp of trace.stamps) {
      expect(stamp.sourceId).toBeTruthy();
      expect(stamp.equation).toBeTruthy();
      for (const entry of stamp.matrix) A[entry.row][entry.column] += entry.value;
      for (const entry of stamp.rhs) b[entry.row] += entry.value;
    }
    expect(A).toEqual(trace.A); expect(b).toEqual(trace.b);
    expect(trace.componentEquations).toHaveLength(result.components.length);
    trace.equations.forEach((equation, index) => {
      expect(equation.coefficients).toEqual(A[index]); expect(equation.rhs).toBe(b[index]);
      expect(equation.unit).toBe(equation.kind === 'kcl' ? 'A' : 'V');
    });
    trace.unknowns.forEach((unknown, index) => {
      expect(unknown.index).toBe(index);
      if (unknown.kind === 'voltage') near(trace.x[index], result.nodeVoltages[unknown.nodeId!]);
      else near(trace.x[index], element(result, unknown.componentId!).current, ABS_I);
    });
    near(element(result, 'V1').current, -.008, ABS_I);
    near(trace.residual.maxKCL, 0, ABS_I);
    expect(trace.residual.maxScaled).toBeLessThanOrEqual(1);
    expect(trace.tolerances).toEqual({ absoluteVoltage: ABS_V, absoluteCurrent: ABS_I, relative: REL });
    expect(trace.documentId).toBe(result.documentId);
    expect(trace.simulationRevision).toBe(result.simulationRevision);
    balances(result);
  });
  it.each([1e-9, 1e-3, 1, 1e3, 1e9, 1e15])('resistance scale %s Ω preserves 1 V source and I=1/R', resistance => {
    const result = successful(dcDocument([{ ...basicSpecs[0], value: 1 }, { ...basicSpecs[1], value: resistance }]));
    near(element(result, 'R1').voltage, 1);
    near(element(result, 'R1').current, 1 / resistance, ABS_I);
    balances(result);
  });
  it('does not mutate the source circuit snapshot', () => {
    const doc = dcDocument(basicSpecs);
    const snapshot = structuredClone(doc);
    successful(doc);
    expect(doc).toEqual(snapshot);
  });
});
