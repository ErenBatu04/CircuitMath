import { describe, expect, it, vi } from 'vitest';
import { buildExplanation } from '../src/explanation/model';
import * as engine from '../src/engine';
import { createDocument, moveComponents, updateParameters } from '../src/domain/document';
import { basicSpecs, dcDocument } from './dc-fixtures';
import { ac, capacitor, diode, inductor, resistor, transientDocument, voltage } from './transient-fixtures';
import type { CircuitDocument } from '../src/domain/types';

const near = (actual: number, expected: number, tolerance = 1e-8) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
function run(doc: CircuitDocument, options: Parameters<typeof engine.simulateTransient>[1] = {}) {
  const result = engine.simulateTransient(doc, { startTime: 0, endTime: .01, timeStep: .00001, initialization: 'user', method: 'trapezoidal', maxTraceSteps: 8, traceEvery: 100, ...options });
  expect(result.status, JSON.stringify(result.diagnostics)).toBe('success'); return result;
}
function verifyMatrix(doc: CircuitDocument, result: ReturnType<typeof engine.simulateDC> | ReturnType<typeof run>, time?: number) {
  const view = buildExplanation(doc, result, time);
  expect(view.status).toBe('valid'); expect(view.matrix).not.toBeNull();
  const m = view.matrix!;
  const raw = 'analysis' in result ? result.trace.steps.find(s => s.time === view.selectedTime)! : result.status === 'success' ? result.trace : null;
  expect(raw).not.toBeNull(); expect(m.A).toBe(raw!.A); expect(m.b).toBe(raw!.b); expect(m.x).toBe(raw!.x);
  const A = m.A.map(row => row.map(() => 0)), b = m.b.map(() => 0);
  m.stamps.forEach(stamp => { stamp.matrix.forEach(e => A[e.row][e.column] += e.value); stamp.rhs.forEach(e => b[e.row] += e.value); });
  A.forEach((row, i) => row.forEach((v, j) => near(v, m.A[i][j], 1e-9))); b.forEach((v, i) => near(v, m.b[i], 1e-9));
  m.A.forEach((row, i) => near(row.reduce((sum, v, j) => sum + v * m.linearSolution[j], 0), m.b[i], 1e-6));
  for(const cycle of view.kvl){
    const balance=new Map<string,number>();
    for(const match of cycle.symbolic.matchAll(/([+−]) v\(([^)]+)\)/g)){
      const c=view.components.find(c=>c.label===match[2])!,sign=match[1]==='+'?1:-1;
      expect(c).toBeDefined(); balance.set(c.nodeA,(balance.get(c.nodeA)??0)+sign); balance.set(c.nodeB,(balance.get(c.nodeB)??0)-sign);
    }
    expect(balance.size).toBeGreaterThan(0); expect([...balance.values()].every(v=>v===0)).toBe(true);
  }
  return view;
}

describe('Phase 6 general topology, actual matrices and equations', () => {
  it.each([
    basicSpecs,
    [voltage('V1','p','0',10),resistor('R1','p','m',1000),resistor('R2','m','0',1000)],
    [voltage('V1','p','0',10),resistor('R1','p','0',1000),resistor('R2','p','0',2000)],
    [voltage('V1','p','0',10),resistor('R1','p','m',1000),resistor('R2','m','0',2000),resistor('R3','m','n',500),resistor('R4','n','0',1500),{id:'I1',kind:'current-source' as const,a:'n',b:'0',value:.001}],
  ].map(specs=>({specs})))('uses exact solver matrices and component stamps for resistor/current/voltage networks %#', ({specs}) => {
    const doc = dcDocument(specs), result = engine.simulateDC(doc), snapshot = structuredClone(result), solve = vi.spyOn(engine,'simulateDC');
    const view = verifyMatrix(doc,result); expect(solve).not.toHaveBeenCalled(); solve.mockRestore(); expect(result).toEqual(snapshot);
    expect(view.kcl.length).toBeGreaterThan(0); view.kcl.forEach(eq => { expect(eq.unit).toBe('A'); if(eq.residual != null) near(eq.residual,0); });
    view.kvl.forEach(eq => { expect(eq.unit).toBe('V'); if(eq.residual != null) near(eq.residual,0); });
    expect(view.components.every(c => c.equation.symbolic && c.equation.numeric && c.parameters.length)).toBe(true);
  });
  it('preserves valid layout results and rejects electrical, wrong-document, missing and failed data', () => {
    const doc = dcDocument(basicSpecs), result = engine.simulateDC(doc);
    expect(buildExplanation(moveComponents(doc,['R1'],{x:20,y:20}),result).status).toBe('valid');
    expect(buildExplanation(updateParameters(doc,'R1',{resistance:2000}),result).status).toBe('stale');
    expect(buildExplanation({...doc,id:'other'},result).status).toBe('stale');
    expect(buildExplanation(doc,null).status).toBe('empty');
    expect(buildExplanation(createDocument(),engine.simulateDC(createDocument())).status).not.toBe('valid');
  });
  it('represents exact DAE E/G and stored transient matrix while refusing invented missing-step matrices', () => {
    const doc = transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]), result = run(doc);
    const view = verifyMatrix(doc,result,result.trace.steps[1].time);
    expect(view.dae).toBe(result.trace.dae); expect(view.daeEquations.length).toBeGreaterThan(0);
    expect(view.unknowns.some(u => u.unit === 'A')).toBe(true);
    const unsaved = result.times.find(t => !result.trace.steps.some(s => s.time === t))!;
    const missing = buildExplanation(doc,result,unsaved); expect(missing.traceAvailable).toBe(false); expect(missing.matrix).toBeNull();
    expect(missing.selectedTime).toBe(unsaved);
  });
  it('rejects failed and cancelled runs as explanations rather than publishing false results', () => {
    const doc=dcDocument(basicSpecs,false),failed=engine.simulateDC(doc),view=buildExplanation(doc,failed);
    expect(view.status).toBe('failed'); expect(view.matrix).toBeNull(); expect(view.analytic.supported).toBe(false);
    const dynamic=transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]),result=run(dynamic);
    expect(buildExplanation(dynamic,{...result,status:'cancelled'}).status).toBe('failed');
  });
  it('reports CPU preparation cost for 20001 points without expanding stored matrices or invoking another solve', () => {
    const doc=transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]),result=run(doc,{endTime:.1,timeStep:.000005,maxTraceSteps:8});
    const before=JSON.stringify(result.trace),start=performance.now(),view=buildExplanation(doc,result,result.times.at(-1)),elapsedMs=performance.now()-start;
    expect(view.analytic.points).toHaveLength(20001); expect(JSON.stringify(result.trace)).toBe(before); expect(view.matrix!.A).toBe(result.trace.steps.at(-1)!.A);
    console.info('EXPLANATION_BENCHMARK',JSON.stringify({points:result.times.length,storedSteps:result.trace.steps.length,elapsedMs,rcAtTau:view.analytic.evaluate!(.001),maxError:view.analytic.maxAbsoluteError}));
  });
});

describe('Phase 6 independent analytic references', () => {
  it('compares voltage and current dividers to independently calculated ratios', () => {
    const voltageDoc=dcDocument([voltage('V1','p','0',10),resistor('R1','p','n',1000),resistor('R2','n','0',3000)]);
    const va=buildExplanation(voltageDoc,engine.simulateDC(voltageDoc)).analytic; expect(va.supported,va.reason).toBe(true); near(va.points[0].reference,2.5); near(va.maxAbsoluteError!,0);
    const currentDoc=dcDocument([{id:'I1',kind:'current-source',a:'0',b:'p',value:.003},resistor('R1','p','0',1000),resistor('R2','p','0',2000)]);
    const ia=buildExplanation(currentDoc,engine.simulateDC(currentDoc)).analytic; expect(ia.supported,ia.reason).toBe(true); near(ia.points[0].reference,.002); near(ia.maxAbsoluteError!,0);
  });
  it.each([false,true])('RC charge/discharge (%s) obeys an independently computed exponential', discharge => {
    const doc = transientDocument(discharge ? [resistor('R1','n','0',1000),capacitor('C1','n','0',1e-6,1)] : [voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]), result = run(doc);
    const a = buildExplanation(doc,result).analytic; expect(a.supported,a.reason).toBe(true);
    near(a.evaluate!(.001),discharge ? Math.exp(-1) : 1-Math.exp(-1)); expect(a.maxAbsoluteError!).toBeLessThan(.00002);
  });
  it('RL current agrees with i(t)=V/R(1-exp(-Rt/L)) and uses user IC', () => {
    const doc = transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),inductor('L1','n','0',1)]), result = run(doc);
    const a=buildExplanation(doc,result).analytic; expect(a.supported,a.reason).toBe(true); near(a.evaluate!(.001),.001*(1-Math.exp(-1)),1e-10);
  });
  it.each([1,2,3])('series RLC damping R=%s has correct roots and response without fitting the numeric data', R => {
    const doc=transientDocument([voltage('V1','p','0',1),resistor('R1','p','m',R),inductor('L1','m','n',1),capacitor('C1','n','0',1)]),result=run(doc,{endTime:1,timeStep:.001});
    const a=buildExplanation(doc,result).analytic; expect(a.supported,a.reason).toBe(true);
    const alpha=R/2, t=1;
    const expected=R===2 ? 1-Math.exp(-t)*(1+t) : R<2 ? 1-Math.exp(-alpha*t)*(Math.cos(Math.sqrt(1-alpha*alpha)*t)+alpha/Math.sqrt(1-alpha*alpha)*Math.sin(Math.sqrt(1-alpha*alpha)*t)) : (()=>{const d=Math.sqrt(alpha*alpha-1),r1=-alpha+d,r2=-alpha-d;return 1+(r2*Math.exp(r1*t)-r1*Math.exp(r2*t))/(r1-r2);})();
    near(a.evaluate!(1),expected); expect(a.maxAbsoluteError!).toBeLessThan(1e-5); expect(a.parameters).toBeDefined();
  });
  it.each([.25,.5,1])('parallel RLC damping R=%s has the initial derivative prescribed by KCL', R => {
    const doc=transientDocument([resistor('R1','n','0',R),inductor('L1','n','0',1),capacitor('C1','n','0',1,1)]), result=run(doc,{endTime:1,timeStep:.001});
    const a=buildExplanation(doc,result).analytic; expect(a.supported,a.reason).toBe(true); near(a.evaluate!(0),1); near((a.evaluate!(1e-6)-a.evaluate!(0))/1e-6,-1/R,1e-4); expect(a.maxAbsoluteError!).toBeLessThan(1e-5);
  });
  it('reports smaller discretization error for trapezoidal vs backward Euler without altering solver tolerance', () => {
    const doc=transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]);
    const be=buildExplanation(doc,run(doc,{method:'backward-euler',timeStep:.00002})).analytic;
    const trap=buildExplanation(doc,run(doc,{method:'trapezoidal',timeStep:.00002})).analytic;
    expect(trap.maxAbsoluteError!).toBeLessThan(be.maxAbsoluteError!/10);
  });
  it('declines a closed form for arbitrary nonlinear networks', () => {
    const doc=transientDocument([ac('V1','p','0'),resistor('R1','p','n',1000),diode('D1','n','0')]),result=run(doc);
    const a=buildExplanation(doc,result).analytic; expect(a.supported).toBe(false); expect(a.reason.length).toBeGreaterThan(8);
  });
});

describe('Phase 6 nonlinear model and numerical trace fidelity', () => {
  it('derives explanations for biased clippers, clampers and rectifiers without template-specific identities', () => {
    const families=[
      [ac('V1','p','0'),voltage('VB','bias','0',2),resistor('R1','p','n',1000),diode('D1','n','bias')],
      [ac('V1','p','0'),capacitor('C1','p','n',1e-6),resistor('R1','n','0',1e6),diode('D1','0','n')],
      [ac('V1','p','0'),diode('D1','p','n'),resistor('R1','n','0',1000)],
    ];
    families.forEach(specs=>{const doc=transientDocument(specs),result=run(doc,{endTime:.02,timeStep:.0001}),view=verifyMatrix(doc,result,result.trace.steps.at(-1)!.time);expect(view.components).toHaveLength(specs.length);expect(view.analytic.supported).toBe(false);});
  });
  it.each(['diode','germanium-diode','schottky-diode','led','zener'] as const)('%s exposes the actual Shockley/leak model and recorded Newton iteration data', kind => {
    const doc=transientDocument([voltage('V1','p','0',kind==='zener'?-7:5),resistor('R1','p','n',1000),diode('D1','n','0',kind,{diodeModel:1})]),result=run(doc,{endTime:.001,timeStep:.0001});
    const view=verifyMatrix(doc,result,result.trace.steps[0].time), c=view.components.find(c=>c.id==='D1')!;
    expect(c.equation.numeric).toMatch(/exp|Shockley/i); expect(c.parameters.length).toBeGreaterThan(3);
    expect(view.matrix!.iterations).toEqual(result.trace.steps[0].iterations); expect(view.dae!.nonlinear).toHaveLength(1);
  });
  it.each([1,-1])('clipper polarity %s and rectification use real model values and valid KCL/KVL', sign => {
    const doc=transientDocument([ac('V1','p','0'),resistor('R1','p','n',1000),diode('D1',sign>0?'n':'0',sign>0?'0':'n')]),result=run(doc,{endTime:.02,timeStep:.0001});
    const view=verifyMatrix(doc,result,result.trace.steps.at(-1)!.time); expect(view.components.find(c=>c.id==='D1')!.assumptions).toBeTruthy();
    view.kcl.forEach(eq=>{if(eq.residual!=null)near(eq.residual,0,1e-8);});
  });
});
