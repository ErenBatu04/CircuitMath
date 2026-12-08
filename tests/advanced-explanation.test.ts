import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getDefinition } from '../src/domain/catalog';
import { createDocument, pinEndpoint, setProbe } from '../src/domain/document';
import type { CircuitDocument, ComponentKind } from '../src/domain/types';
import { simulateDC, simulateTransient } from '../src/engine';
import { advancedEquation, advancedEvaluation } from '../src/engine/advanced';
import { buildExplanation } from '../src/explanation/model';
import { findSource } from '../src/explanation/sources';

type Spec={ id:string;kind:ComponentKind;pins:Record<string,string>;parameters?:Record<string,number> };
function circuit(specs:Spec[]):CircuitDocument {
  const doc=createDocument();
  const nets=[...new Set(['0',...specs.flatMap(s=>Object.values(s.pins))])];
  doc.junctions=nets.map((id,i)=>({id:`net-${id}`,position:{x:i*120,y:300}}));
  for(const [i,s] of [...specs,{id:'GND',kind:'ground' as const,pins:{ref:'0'}}].entries()){
    const d=getDefinition(s.kind);
    doc.components.push({id:s.id,label:s.id,kind:s.kind,modelId:d.modelId,modelVersion:1,position:{x:i*120,y:100},rotation:0,parameters:{...Object.fromEntries(d.parameters.map(p=>[p.key,p.defaultValue])),...('parameters'in s?s.parameters:{})}});
    for(const pin of d.pins)doc.wires.push({id:`w-${s.id}-${pin.id}`,from:pinEndpoint(s.id,pin.id),to:{type:'junction',junctionId:`net-${s.pins[pin.id]}`},waypoints:[]});
  }
  return doc;
}
const supply=(id:string,a:string,b:string,voltage:number):Spec=>({id,kind:'dc-source',pins:{a,b},parameters:{voltage}});
const resistor=(id:string,a:string,b:string,resistance:number):Spec=>({id,kind:'resistor',pins:{a,b},parameters:{resistance}});
function solved(doc:CircuitDocument){
  const result=simulateDC(doc);
  expect(result.status,JSON.stringify(result.diagnostics)).toBe('success');
  if(result.status!=='success')throw new Error('fixture failed');
  const view=buildExplanation(doc,result);
  expect(view.status).toBe('valid');
  expect(view.matrix!.A).toBe(result.trace.A);
  expect(view.matrix!.linearSolution).toBe(result.trace.nonlinear?.linearSolution??result.trace.x);
  return {result,view};
}

describe('Phase8A actual multi-terminal mathematics and code',()=>{
  it.each(['npn','pnp'] as const)('explains %s terminal current KCL including its base, actual operating region and Ebers–Moll parameters',kind=>{
    const sign=kind==='npn'?1:-1;
    const doc=circuit([supply('VB','b','0',sign*.6),supply('VC','c','0',sign*5),{id:'Q1',kind,pins:{b:'b',c:'c',e:'0'}}]);
    const {view,result}=solved(doc),q=view.components.find(c=>c.id==='Q1')!,raw=result.components.find(c=>c.componentId==='Q1')!;
    expect(q.region).toBe('forward-active');expect(q.operatingPoint).toEqual(raw.operatingPoint);
    expect(q.terminalCurrents).toEqual(raw.terminalCurrents);expect(q.power).toBe(raw.power);
    expect(q.equation.symbolic).toBe(advancedEquation(view.netlist!.elements.find(e=>e.id==='Q1')!));
    expect(q.equation.sourceId).toBe('advanced');expect(q.equation.numeric).toContain('I_b=');
    expect(view.kcl.find(e=>e.symbolic.includes('Q1.b'))).toBeDefined();
    view.kcl.forEach(e=>expect(Math.abs(e.residual!)).toBeLessThan(1e-9));
    expect(view.checks.find(e=>e.id==='terminal-kcl-Q1')!.residual).toBeCloseTo(0,14);
    expect(view.checks.find(e=>e.id==='jacobian-Q1')!.numeric).toContain('A[');
    expect(view.analytic.supported).toBe(false);
    expect(view.kvl.every(e=>!e.symbolic.includes('v(Q1)'))).toBe(true);
  });
  it.each(['nmos','pmos'] as const)('reads %s VGS/VDS, zero gate current and model region from actual solve',kind=>{
    const sign=kind==='nmos'?1:-1;
    const {view}=solved(circuit([supply('VG','g','0',sign*2),supply('VD','d','0',sign*4),{id:'M1',kind,pins:{g:'g',d:'d',s:'0'}}]));
    const m=view.components.find(c=>c.id==='M1')!;
    expect(m.region).toBe('saturation');expect(m.operatingPoint!.vGS).toBe(sign*2);expect(m.operatingPoint!.vDS).toBe(sign*4);
    expect(m.terminalCurrents!.g).toBe(0);expect(m.equation.numeric).toContain('I_g=0 A');
    expect(m.assumptions).toContain('kapasitans yoktur');
  });
  it('accounts for every op-amp supply terminal and real dissipation instead of multiplying one output pair',()=>{
    const {view,result}=solved(circuit([supply('VP','vp','0',5),supply('VN','vn','0',-5),supply('VI','in','0',.00001),resistor('RL','out','0',1000),{id:'U1',kind:'opamp',pins:{plus:'in',minus:'0',out:'out',vp:'vp',vn:'vn'}}]));
    const u=view.components.find(c=>c.id==='U1')!,raw=result.components.find(c=>c.componentId==='U1')!;
    expect(u.power).toBe(raw.power);expect(u.power).not.toBe(u.voltage*u.current);
    expect(Object.keys(u.terminalCurrents!)).toHaveLength(5);
    expect(u.equation.numeric).toContain('I_vp=');expect(u.equation.numeric).toContain('I_vn=');
    expect(u.operatingPoint!.differentialInput).toBeCloseTo(.00001,12);
    expect(view.checks.find(e=>e.id==='terminal-power-U1')!.numeric).toContain('V_vp=5 V');
    expect(view.checks.find(e=>e.id==='power')!.numeric).toContain('Σp=');
    expect(Math.abs(view.components.reduce((sum,c)=>sum+c.power,0))).toBeLessThan(1e-9);
  });
  it('shows transformer dot/ratio/power constraints and records no imaginary two-terminal transformer loop',()=>{
    const {view}=solved(circuit([supply('VP','p','0',10),resistor('RL','s','0',100),{id:'T1',kind:'transformer',pins:{p1:'p',p2:'0',s1:'s',s2:'0'}}]));
    const t=view.components.find(c=>c.id==='T1')!;
    expect(t.equation.symbolic).toContain('n=Np/Ns=2');expect(t.equation.symbolic).toContain('Pp+Ps=0');
    expect(t.equation.symbolic).toContain('p1/s1');expect(Math.abs(t.power)).toBeLessThan(1e-12);
    expect(Object.keys(t.terminalCurrents!)).toHaveLength(4);
    expect(view.kvl.every(e=>!e.symbolic.includes('v(T1)'))).toBe(true);
  });
  it('explains potentiometer loaded-wiper current using all three actual branches',()=>{
    const {view}=solved(circuit([supply('V1','p','0',10),resistor('RL','w','0',1000),{id:'RV1',kind:'potentiometer',pins:{a:'p',w:'w',b:'0'}}]));
    const p=view.components.find(c=>c.id==='RV1')!;
    expect(p.terminalCurrents!.w).not.toBe(0);expect(p.equation.symbolic).toContain('Iw=−Ia−Ib');
    expect(view.kcl.some(e=>e.symbolic.includes('RV1.w'))).toBe(true);
    view.kcl.forEach(e=>expect(Math.abs(e.residual!)).toBeLessThan(1e-9));
  });
  it('maps ideal meters and resistive lamp to real source files without claiming extra physical behavior',()=>{
    const {view}=solved(circuit([supply('V1','p','0',10),{id:'AM1',kind:'ammeter',pins:{a:'p',b:'n'}},{id:'L1',kind:'lamp',pins:{a:'n',b:'0'}},{id:'VM1',kind:'voltmeter',pins:{a:'n',b:'0'}}]));
    expect(view.components.find(c=>c.id==='VM1')!.current).toBe(0);
    expect(view.components.find(c=>c.id==='AM1')!.current).toBeCloseTo(.1,12);
    expect(view.components.find(c=>c.id==='L1')!.power).toBeCloseTo(1,12);
    const source=findSource('advanced')!;
    expect(source.code).toBe(readFileSync(source.path,'utf8'));
    expect(findSource('src/engine/advanced.ts#advancedEquation')).toBe(source);
    for(const name of source.functions)expect(source.code).toContain(name);
  });
  it('uses accepted per-terminal transient series for DAE KCL and independent differential probes',()=>{
    let doc=circuit([supply('VG','g','0',2),supply('VD','d','0',4),{id:'M1',kind:'nmos',pins:{g:'g',d:'d',s:'0'}}]);
    doc=setProbe(doc,doc.channels[0].id,'positive',pinEndpoint('M1','g'));
    doc=setProbe(doc,doc.channels[0].id,'negative',pinEndpoint('M1','s'));
    const result=simulateTransient(doc,{endTime:.0001,timeStep:.00001,traceEvery:1,maxTraceSteps:12});
    expect(result.status,JSON.stringify(result.diagnostics)).toBe('success');
    const view=buildExplanation(doc,result,result.times.at(-1));
    expect(view.status).toBe('valid');
    const m=view.components.find(c=>c.id==='M1')!;
    expect(m.terminalCurrents!.d).toBe(result.terminalCurrents!.M1.d.at(-1));
    expect(m.power).toBe(result.componentPowers!.M1.at(-1));
    expect(view.daeEquations.some(e=>e.symbolic.includes('I(M1.d)'))).toBe(true);
    expect(view.checks.find(e=>e.id===`probe-${doc.channels[0].id}`)!.numeric).toContain('=2 V');
    expect(view.matrix!.A).toBe(result.trace.steps.at(-1)!.A);
    expect(view.matrix!.linearSolution).toBe(result.trace.steps.at(-1)!.linearSolution);
  });
  it('uses the polar capacitor constitutive equation, real IC row units, reverse warning and positive stored energy',()=>{
    const doc=circuit([supply('V1','p','0',-1),resistor('R1','p','n',1000),{id:'C1',kind:'polarized-capacitor',pins:{a:'n',b:'0'}}]);
    const result=simulateTransient(doc,{endTime:.001,timeStep:.00001,initialization:'user',traceEvery:1,maxTraceSteps:2});
    expect(result.status,JSON.stringify(result.diagnostics)).toBe('success');
    const initial=buildExplanation(doc,result,0),last=buildExplanation(doc,result,.001);
    const branch=initial.unknowns.find(u=>u.componentId==='C1')!;
    expect(initial.matrix!.rowUnits[branch.index]).toBe('V');
    expect(last.components.find(c=>c.id==='C1')!.equation.symbolic).toBe('i=C dv/dt');
    expect(last.components.find(c=>c.id==='C1')!.assumptions).toContain('hasar modeli değildir');
    expect(result.diagnostics.some(d=>d.code==='reverse-polarity')).toBe(true);
    const energy=.5e-6*result.componentVoltages.C1.at(-1)!**2;
    expect(last.checks.find(e=>e.id==='energy')!.numeric).toContain(`W(t)=${Number(energy.toPrecision(9))} J`);
  });
  it('independently checks terminal conservation, reference invariance and absorption for reciprocal transistors and powered opamp',()=>{
    const cases:{kind:ComponentKind;v:Record<string,number>}[]=[];
    for(const sign of [1,-1]){
      for(const b of [-.2,0,.3,.65,.75])for(const c of [-.1,.1,3])cases.push({kind:sign===1?'npn':'pnp',v:{b:sign*b,c:sign*c,e:0}});
      for(const g of [0,1,2,3])for(const d of [-2,0,.2,4])cases.push({kind:sign===1?'nmos':'pmos',v:{g:sign*g,d:sign*d,s:0}});
    }
    for(const differential of [-.001,-.00001,0,.00001,.001])for(const output of [-20,-1,0,1,20])cases.push({kind:'opamp',v:{plus:differential,minus:0,out:output,vp:15,vn:-15}});
    for(const {kind,v} of cases){
      const d=getDefinition(kind),element={id:'X',kind,label:'X',terminals:Object.fromEntries(d.pins.map(pin=>[pin.id,pin.id])),modelId:d.modelId,modelVersion:1,parameters:Object.fromEntries(d.parameters.map(p=>[p.key,p.defaultValue]))};
      const r=advancedEvaluation(element,v),shifted=advancedEvaluation(element,Object.fromEntries(Object.entries(v).map(([pin,value])=>[pin,value+2])));
      const absoluteCurrent=Object.values(r.currents).reduce((sum,i)=>sum+Math.abs(i),0);
      expect(Math.abs(Object.values(r.currents).reduce((sum,i)=>sum+i,0))).toBeLessThanOrEqual(1e-12+1e-12*absoluteCurrent);
      const power=Object.entries(r.currents).reduce((sum,[pin,current])=>sum+v[pin]*current,0);
      expect(power).toBeGreaterThanOrEqual(-1e-12-1e-12*absoluteCurrent);
      for(const [pin,current] of Object.entries(r.currents))expect(Math.abs(current-shifted.currents[pin])).toBeLessThanOrEqual(1e-8+1e-9*Math.abs(current));
    }
  });
  it('distinguishes recorded nonlinear DC physical residual from the final linearized matrix residual',()=>{
    const doc=circuit([supply('VB','p','0',2),supply('VC','c','0',5),resistor('RB','p','b',10000),{id:'Q1',kind:'npn',pins:{b:'b',c:'c',e:'0'}}]);
    const {result,view}=solved(doc);
    const kcl=new Map(view.nodes.map(node=>[node.id,0]));
    for(const e of view.netlist!.elements){
      const component=result.components.find(c=>c.componentId===e.id)!;
      for(const [pin,current] of Object.entries(component.terminalCurrents!))kcl.set(e.terminals[pin],kcl.get(e.terminals[pin])!+current);
    }
    for(const unknown of result.trace.unknowns.filter(u=>u.kind==='voltage'))expect(Math.abs(result.trace.residual.rows[unknown.index].value-kcl.get(unknown.nodeId!)!)).toBeLessThan(1e-12);
    const matrix=view.matrix!;
    expect(matrix.linearizationPoint).toBe(result.trace.nonlinear!.linearizationPoint);
    expect(matrix.linearSolution).toBe(result.trace.nonlinear!.linearSolution);
    matrix.residualVector!.forEach(value=>expect(Math.abs(value)).toBeLessThan(1e-9));
    expect(view.checks.find(e=>e.id==='matrix')!.note).toContain('fiziksel x farklı olabilir');
  });
  it('explains actual relay q-dependent DAE correction, magnetic energy and same-time current-preserving restart',()=>{
    const doc=circuit([supply('VCOIL','cp','0',3),supply('VLOAD','com','0',5),resistor('RL','no','0',100),{id:'K1',kind:'relay',pins:{cp:'cp',cn:'0',com:'com',no:'no'}}]);
    const result=simulateTransient(doc,{endTime:.002,timeStep:.0001,initialization:'user',traceEvery:1,maxTraceSteps:32});
    expect(result.status,JSON.stringify(result.diagnostics)).toBe('success');
    const view=buildExplanation(doc,result,result.times.at(-1)),k=view.components.find(c=>c.id==='K1')!;
    expect(view.status).toBe('valid');expect(k.region).toBe('closed');expect(k.operatingPoint!.closed).toBe(1);
    expect(k.equation.sourceId).toBe('relay');expect(k.equation.symbolic).toContain('retains accepted q');
    expect(Object.keys(k.terminalCurrents!)).toHaveLength(4);
    expect(view.dae!.relayReferenceStates!.K1).toBe(false);
    expect(view.daeEquations.find(e=>e.id==='dae')!.symbolic).toContain('ΔG(q,qref)');
    const correction=view.daeEquations.find(e=>e.id==='relay-dae-K1')!;
    expect(correction.numeric).toContain('qref=0; q(t)=1');
    const no=k.terminals!.no,row=view.unknowns.find(u=>u.nodeId===no)!.index;
    expect(view.daeEquations.find(e=>e.id===`dae-${row}`)!.symbolic).toContain(`(V(${k.terminals!.com})−V(${no}))`);
    const energy=.5*.1*k.current*k.current;
    expect(view.checks.find(e=>e.id==='energy')!.numeric).toContain(`W(t)=${Number(energy.toPrecision(9))} J`);
    expect(view.checks.find(e=>e.id==='energy')!.note).toContain('kontak kaybı');
    const transition=result.trace.steps.find(step=>step.eventRestart?.relayStates?.K1&&!step.relayStates?.K1)!;
    expect(transition).toBeDefined();
    const switched=buildExplanation(doc,result,transition.time),coilUnknown=view.unknowns.find(u=>u.componentId==='K1')!;
    expect(switched.matrix!.A).toBe(transition.eventRestart!.A);expect(switched.matrix!.rowUnits[coilUnknown.index]).toBe('A');
    expect(switched.matrix!.note).toContain('Röle kontak olayı');
    expect(switched.numerical.some(line=>line.includes('h=0 s')&&line.includes('Röle kontak olayı'))).toBe(true);
    expect(transition.x[coilUnknown.index]).toBeCloseTo(transition.eventRestart!.x[coilUnknown.index],12);
    expect(findSource('relay')!.code).toBe(readFileSync('src/engine/relay.ts','utf8'));
  });
});
