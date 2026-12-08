import { describe, expect, it } from 'vitest';
import { PHASE7_TEMPLATES as TEMPLATES, PHASE7_CATEGORIES as CATEGORIES, instantiateTemplate } from '../src/library';
import { compileNetlist } from '../src/compiler/netlist';
import { parseDocument, serializeDocument, updateParameters, deleteSelection, addComponent, electricalKey } from '../src/domain/document';
import { simulateDC, simulateTransient, type DCResult, type TransientResult } from '../src/engine';
import { createSignals, measure, sampleAt } from '../src/instruments/scope';
import { buildExplanation } from '../src/explanation/model';
import type { CircuitDocument } from '../src/domain/types';

type Result = DCResult | TransientResult;
const solved = new Map<string, { doc: CircuitDocument; result: Result }>();
function run(id: string) {
  if (solved.has(id)) return solved.get(id)!;
  const doc = instantiateTemplate(id), result = doc.analysisSettings.type === 'dc' ? simulateDC(doc) : simulateTransient(doc);
  expect(result.status, id + JSON.stringify(result.diagnostics)).toBe('success');
  const value = { doc, result }; solved.set(id, value); return value;
}
const near = (actual: number, expected: number, abs = 1e-7) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(abs);
const ids = (doc: CircuitDocument) => [doc.id, ...doc.components.map(c => c.id), ...doc.wires.map(w => w.id), ...doc.junctions.map(j => j.id), ...doc.channels.map(c => c.id)];

describe('Phase 7 production circuit templates through the general engine', () => {
  it('contains the complete 50-template requested inventory in six categories', () => {
    expect(TEMPLATES).toHaveLength(50); expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(50); expect(CATEGORIES).toHaveLength(6);
    for (const template of TEMPLATES) {
      for (const key of ['name', 'category', 'subcategory', 'description', 'objective', 'difficulty', 'theory'] as const) expect(template[key]).toBeTruthy();
      expect(Object.isFrozen(template)).toBe(true); expect(Object.isFrozen(template.document)).toBe(true);
    }
  });
  it.each(TEMPLATES)('$id has valid topology, a successful finite solve, real probes and compatible mathematics', template => {
    const { doc, result } = run(template.id);
    expect(parseDocument(serializeDocument(doc))).toEqual(doc);
    const net = compileNetlist(doc); expect(net.simulationReady, JSON.stringify(net.diagnostics)).toBe(true); expect(net.referenceNodeId).toBe('0');
    expect(result.status).toBe('success');
    if (result.status !== 'success') return;
    const arrays = 'analysis' in result ? Object.values(result.nodeVoltages).flat() : Object.values(result.nodeVoltages);
    expect(arrays.every(Number.isFinite)).toBe(true);
    const signals = createSignals(doc, result); expect(signals.size).toBe(doc.channels.length); expect(signals.size).toBeGreaterThan(0);
    for (const signal of signals.values()) { const m = measure(signal)!; expect(m).not.toBeNull(); expect(Number.isFinite(m.rms)).toBe(true); }
    const explanation = buildExplanation(doc, result); expect(explanation.status).toBe('valid'); expect(explanation.matrix).not.toBeNull();
    explanation.kcl.forEach(eq => { if(eq.residual !== undefined) near(eq.residual, 0, 1e-6); });
    explanation.kvl.forEach(eq => { if(eq.residual !== undefined) near(eq.residual, 0, 1e-7); });
    // Independent Ohm's-law check on the actual terminal data, not displayed/theoretical metadata.
    for (const resistor of doc.components.filter(c => c.kind === 'resistor')) {
      if ('analysis' in result) {
        for (let i=0;i<result.times.length;i++) near(result.componentVoltages[resistor.id][i], resistor.parameters.resistance * result.componentCurrents[resistor.id][i], 1e-7);
      } else {
        const c = result.components.find(c => c.componentId === resistor.id)!; near(c.voltage, resistor.parameters.resistance*c.current);
      }
    }
  });
  it.each(TEMPLATES)('$id opens independent editable copies without mutating the immutable original', template => {
    const snapshot = serializeDocument(template.document), a = instantiateTemplate(template.id), b = instantiateTemplate(template.id);
    const all = ids(a); expect(new Set(all).size).toBe(all.length); expect(ids(b).some(id => all.includes(id))).toBe(false);
    const resistor = a.components.find(c => c.kind === 'resistor')!;
    const changed = updateParameters(a, resistor.id, { ...resistor.parameters, resistance: resistor.parameters.resistance * 1.1 });
    expect(electricalKey(changed)).not.toBe(electricalKey(a));
    const result = changed.analysisSettings.type === 'dc' ? simulateDC(changed) : simulateTransient(changed);
    expect(result.status, template.id+JSON.stringify(result.diagnostics)).toBe('success');
    const added = addComponent(changed, 'resistor', { x: 1000, y: 1000 });
    const removed = deleteSelection(added, [added.components.at(-1)!.id]);
    expect(compileNetlist(removed).elements).toEqual(compileNetlist(changed).elements);
    expect(serializeDocument(template.document)).toBe(snapshot); expect(a.components.find(c=>c.id===resistor.id)!.parameters.resistance).toBe(resistor.parameters.resistance);
  });
  it('reports actual complete-library setup and simulation cost without an arbitrary channel/template cap', () => {
    const start=performance.now(); for(const template of TEMPLATES) run(template.id);
    console.info('LIBRARY_BENCHMARK',JSON.stringify({templates:TEMPLATES.length,remainingCacheSetupMs:performance.now()-start,transient: [...solved.values()].filter(v=>'analysis'in v.result).map(v=>({title:v.doc.title,samples:'analysis'in v.result?v.result.times.length:0,engineMs:'analysis'in v.result?v.result.summary.elapsedMs:0}))}));
  });
});

function series(id:string,label:string,quantity:'voltage'|'current'='voltage') {
  const {doc,result}=run(id),component=doc.components.find(c=>c.label===label)!;
  if(!('analysis'in result)) throw new Error('Transient required');
  return {doc,result,values:quantity==='voltage'?result.componentVoltages[component.id]:result.componentCurrents[component.id]};
}
describe('Phase 7 independent mathematical references for production templates',()=>{
  it.each([['dc-resistor',10],['series',5],['mixed',10/3],['divider',20/3],['thevenin',10/3],['norton',10/3],['superposition',5],['max-power',5]] as const)('%s agrees with independent resistor-network references', (id,expected)=>{
    const {doc,result}=run(id); const signals=[...createSignals(doc,result).values()];
    near(signals.at(-1)!.valueAtIndex(0),expected);
  });
  it.each([1,-1])('%s series/parallel clippers and both DC-bias variants use actual loaded diode thresholds',sign=>{
    for(const parallel of [false,true])for(const biased of [false,true]){
      const id=`${sign>0?'positive':'negative'}-${parallel?'parallel':'series'}${biased?'-bias':''}`;
      const {doc,result}=run(id);if(!('analysis'in result))throw new Error('Transient required');
      const signal=[...createSignals(doc,result).values()].at(-1)!,bias=biased?2*sign:0;
      result.times.forEach((t,i)=>{
        const vin=5*Math.sin(2*Math.PI*50*t);
        const expected=parallel?(sign*(vin-bias)>.7?(vin+1000*(bias+sign*.7))/1001:vin):bias+sign*Math.min(sign*(vin-bias)+.7,0)*1000/1001;
        near(signal.valueAtIndex(i),expected,2e-7);
      });
    }
  });
  it.each([1,-1])('%s clampers settle with RC much greater than a period, including DC bias',sign=>{
    for(const biased of [false,true]){
      const {doc,result}=run(`${sign>0?'positive':'negative'}-clamper${biased?'-bias':''}`),signal=[...createSignals(doc,result).values()].at(-1)!;
      const values=measure(signal,.18,.2)!; const clamped=sign>0?values.min:values.max,expected=biased?sign*(2-.7):-sign*.7;
      near(clamped,expected,.04); expect(values.peakToPeak).toBeGreaterThan(9.7); expect(values.peakToPeak).toBeLessThan(10.1);
    }
  });
  it.each([1,-1])('%s half-wave rectifier matches the finite-Ron independent transfer',sign=>{
    const {doc,result}=run(`${sign>0?'positive':'negative'}-half-wave`);if(!('analysis'in result))throw new Error('Transient required');
    const signal=[...createSignals(doc,result).values()].at(-1)!;
    result.times.forEach((t,i)=>near(signal.valueAtIndex(i),sign*Math.max(sign*5*Math.sin(2*Math.PI*50*t)-.7,0)*1000/1001,1e-7));
    near(measure(signal)!.period!,.02,1e-6);
  });
  it('bridge output has two loaded diode drops and twice the input repetition frequency',()=>{
    const {doc,result}=run('bridge');if(!('analysis'in result))throw new Error('Transient required');
    const signal=[...createSignals(doc,result).values()].at(-1)!;
    result.times.forEach((t,i)=>near(signal.valueAtIndex(i),Math.max(Math.abs(10*Math.sin(2*Math.PI*50*t))-1.4,0)*1000/1002,2e-7));
    near(measure(signal)!.frequency!,100,.01);
  });
  it.each(['half-filter','bridge-filter'])('%s capacitor storage preserves positive output and bounded ripple',id=>{
    const {doc,result}=run(id),signals=createSignals(doc,result),output=signals.get(doc.channels.find(c=>c.name==='Vout')!.id)!;
    const m=measure(output,.18,.2)!;expect(m.min).toBeGreaterThan(id==='half-filter'?8.9:8.3);expect(m.max).toBeLessThan(id==='half-filter'?9.31:8.61);expect(m.peakToPeak).toBeLessThan(.4);
  });
  it('zener regulator satisfies independent KCL including finite breakdown slope and load',()=>{
    const {doc,result}=run('zener-regulator'),signal=[...createSignals(doc,result).values()].at(-1)!;
    near(signal.valueAtIndex(0),(12/470+5.1)/(1/470+1/2000+1+1e-12),1e-8);
  });
  it.each([['rc-charge',false],['rc-discharge',true]] as const)('%s has actual RC time constant and expected charge exponential',(id,discharge)=>{
    const {result,values}=series(id,'C1');const i=result.times.findIndex(t=>Math.abs(t-.001)<1e-12);expect(i).toBeGreaterThanOrEqual(0);near(values[i],discharge?Math.exp(-1):1-Math.exp(-1),2e-5);
  });
  it.each([['rl-step',false],['rl-natural',true]] as const)('%s has L/R time constant and expected current exponential',(id,natural)=>{
    const {result,values}=series(id,'L1','current');const i=result.times.findIndex(t=>Math.abs(t-.001)<1e-12);near(values[i],.001*(natural?Math.exp(-1):1-Math.exp(-1)),2e-8);
  });
  it.each(['rlc-series','rlc-over','rlc-critical','rlc-under'])('%s damping class and capacitor step response follow its actual R/L/C',id=>{
    const {doc,result,values}=series(id,'C1'),R=doc.components.find(c=>c.kind==='resistor')!.parameters.resistance,L=.1,C=100e-6,a=R/(2*L),w0=1/Math.sqrt(L*C),t=.005,i=result.times.findIndex(v=>Math.abs(v-t)<1e-12);
    let expected:number;
    if(Math.abs(a-w0)<1e-9)expected=1-(1+a*t)*Math.exp(-a*t);
    else if(a<w0){const w=Math.sqrt(w0*w0-a*a);expected=1-Math.exp(-a*t)*(Math.cos(w*t)+a/w*Math.sin(w*t));}
    else {const d=Math.sqrt(a*a-w0*w0),r1=-a+d,r2=-a-d;expected=1+(r2*Math.exp(r1*t)-r1*Math.exp(r2*t))/(r1-r2);}
    near(values[i],expected,2e-5);
  });
  it('parallel RLC current-step voltage agrees with the independent underdamped natural modes',()=>{
    const {result,values}=series('rlc-parallel','C1'),t=.005,a=50,w=Math.sqrt(1/(.1*100e-6)-a*a),i=result.times.findIndex(v=>Math.abs(v-t)<1e-12);
    near(values[i],.001/(100e-6*w)*Math.exp(-a*t)*Math.sin(w*t),2e-6);
  });
  it.each(['rc-low','rc-high','rl-low','rl-high','rlc-bandpass','rlc-notch'])('%s steady single-frequency magnitude agrees with complex-impedance reference without an AC sweep',id=>{
    const {doc,result}=run(id);if(!('analysis'in result))throw new Error('Transient required');
    const source=doc.components.find(c=>c.kind==='ac-source')!,f=source.parameters.frequency,w=2*Math.PI*f;
    const signal=createSignals(doc,result).get(doc.channels.find(c=>c.name==='Vout')!.id)!;
    const t=result.times.at(-1)!-1/f,amplitude=Math.hypot(sampleAt(signal,t)!,sampleAt(signal,t+1/(4*f))!);
    let expected:number;
    if(id==='rc-low'||id==='rl-low')expected=1/Math.sqrt(1+(w*.001)**2);
    else if(id==='rc-high'||id==='rl-high')expected=w*.001/Math.sqrt(1+(w*.001)**2);
    else {const reactance=w*.1-1/(w*10e-6);expected=(id==='rlc-bandpass'?100:Math.abs(reactance))/Math.hypot(100,reactance);}
    near(amplitude,expected,.003);
  });
});
