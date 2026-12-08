import type { TopologyNetlist } from '../compiler/netlist';
import type { AnalyticReference, ExplanationResult } from './types';
import { sourceValue } from '../engine/waveforms';
import { primaryTerminals } from '../engine/advanced';
type Element=TopologyNetlist['elements'][number];
/** A display pair only. Multi-terminal KCL/power must use every terminal, never this pair. */
export const terminals=(e:Element):[string,string]=>primaryTerminals(e);
const unsupported=(reason:string):AnalyticReference=>({supported:false,reason,points:[]});
/** Closed-form independent scalar reference, never a substitute for the MNA engine. */
export function analyticReference(net:TopologyNetlist,result:ExplanationResult):AnalyticReference {
  if(result.status!=='success')return unsupported('Başarısız/kısmi çalışma için analitik karşılaştırma yapılmaz.');
  const elements=net.elements;
  if(elements.some(e=>!['resistor','capacitor','inductor','dc-source','current-source','ac-source','ac-current-source'].includes(e.kind)))return unsupported('Bu topoloji/model için güvenilir kapalı form referans uygulanmadı; genel MNA/DAE geçerlidir.');
  const transient='analysis'in result;
  const sources=elements.filter(e=>e.kind.includes('source'));
  if(sources.length>1)return unsupported('Bu bağımsız referans tek kaynaklı doğrulanmış seri/paralel topolojilerle sınırlıdır.');
  const R=elements.filter(e=>e.kind==='resistor'), C=elements.filter(e=>e.kind==='capacitor'), L=elements.filter(e=>e.kind==='inductor');
  const first=elements[0];if(!first)return unsupported('Devre boş.');
  const t0=transient?result.times[0]:0;
  const times=transient?result.times:[0];
  const currentAt=(e:Element,i:number)=>transient?result.componentCurrents[e.id][i]:(result.components.find(c=>c.componentId===e.id)?.current??NaN);
  const voltageAt=(e:Element,i:number)=>transient?result.componentVoltages[e.id][i]:(result.components.find(c=>c.componentId===e.id)?.voltage??NaN);
  function finish(kind:string,target:Element,unit:'V'|'A',equation:string,scalarODE:string,evaluate:(t:number)=>number,parameters:Record<string,number|string>={}):AnalyticReference {
    const points=times.map((time,i)=>{const reference=evaluate(time),numeric=unit==='V'?voltageAt(target,i):currentAt(target,i),absoluteError=Math.abs(numeric-reference);return {time,numeric,reference,absoluteError,relativeError:Math.abs(reference)>1e-12?absoluteError/Math.abs(reference):null};});
    if(points.some(p=>!Number.isFinite(p.reference)||!Number.isFinite(p.numeric)))return unsupported('Analitik referans bu parametre ölçeğinde sayısal aralığı aştı.');
    return {supported:true,reason:'Bağımsız kapalı form referans; topoloji, kaynak yönü ve başlangıç koşulları doğrulandı. Motor yeniden çözülmedi.',kind,target:target.label,unit,equation,scalarODE,parameters,points,evaluate,maxAbsoluteError:points.reduce((m,p)=>Math.max(m,p.absoluteError),0),maxRelativeError:points.reduce((m,p)=>p.relativeError===null?m:Math.max(m,p.relativeError),0)};
  }
  // A series loop is proved by a unique path through every other element.
  function seriesPath(target:Element):Map<string,number>|null {
    const [a,b]=terminals(target),rest=elements.filter(e=>e!==target),used=new Set<string>(),signs=new Map<string,number>();let node=b;
    while(used.size<rest.length){const choices=rest.filter(e=>!used.has(e.id)&&terminals(e).includes(node));if(choices.length!==1)return null;const e=choices[0],[ea,eb]=terminals(e);signs.set(e.id,node===ea?1:-1);node=node===ea?eb:ea;used.add(e.id);if(node===a&&used.size<rest.length)return null;}
    return node===a?signs:null;
  }
  function parallel(target:Element):Map<string,number>|null {
    const [a,b]=terminals(target),signs=new Map<string,number>();for(const e of elements){const [ea,eb]=terminals(e);if(ea===a&&eb===b)signs.set(e.id,1);else if(ea===b&&eb===a)signs.set(e.id,-1);else return null;}return signs;
  }
  const source=sources[0];
  if(!C.length&&!L.length&&R.length&&source){
    const target=R[0],s=seriesPath(target),p=parallel(target),r=R.reduce((sum,e)=>sum+e.parameters.resistance,0),g=R.reduce((sum,e)=>sum+1/e.parameters.resistance,0);
    if(s&&['dc-source','ac-source'].includes(source.kind))return finish('Seri direnç / gerilim bölücü',target,'V','v_R(t)=R/ΣR · U(t)','ΣR · i(t)=U(t)',t=>target.parameters.resistance/r*-s.get(source.id)!*sourceValue(source,t),{Rtotal:r});
    if(p&&['dc-source','ac-source'].includes(source.kind))return finish('Paralel direnç / gerilim kaynağı',target,'V','v_R(t)=U(t)','i_R=v_R/R',t=>p.get(source.id)!*sourceValue(source,t));
    if(p&&['current-source','ac-current-source'].includes(source.kind))return finish('Paralel direnç / akım bölücü',target,'A','i_R(t)=G_R/ΣG · J(t)','ΣG · v(t)=J(t)',t=>-p.get(source.id)!*sourceValue(source,t)/(g*target.parameters.resistance),{Gtotal:g});
    if(s&&['current-source','ac-current-source'].includes(source.kind))return finish('Seri direnç / akım kaynağı',target,'A','i_R(t)=i_s(t)','i_R=i_s',t=>s.get(source.id)!*sourceValue(source,t));
    return unsupported('Genel direnç ağı MNA ile açıklanır; bağımsız kapalı form bu seri/paralel tanımanın dışındadır.');
  }
  if(!transient||C.length>1||L.length>1||!R.length)return unsupported('Analitik dinamik referans bir C/bir L ve saf seri veya paralel tek kaynak topolojisini gerektirir.');
  if(source&&!['dc-source','current-source'].includes(source.kind))return unsupported('Zamanla değişen kaynaklı dinamik devrede genel DAE sunulur; geçici rejim+faz uyumlu analitik referans burada uygulanmadı.');
  const user=result.settings.initialization==='user';
  const target=C[0]??L[0],series=seriesPath(target),para=parallel(target),r=R.reduce((sum,e)=>sum+e.parameters.resistance,0),g=R.reduce((sum,e)=>sum+1/e.parameters.resistance,0);
  const c=C[0]?.parameters.capacitance,l=L[0]?.parameters.inductance;
  const v0=C.length?(user?(C[0].parameters.initialVoltage??0):0):0;
  const i0=L.length?(user?(L[0].parameters.initialCurrent??0):0):0;
  const shifted=(f:(t:number)=>number)=>(time:number)=>f(time-t0);
  function secondOrder(value0:number,derivative0:number,equilibrium:number,alpha:number,omega0:number){
    const delta=alpha*alpha-omega0*omega0,z=value0-equilibrium;
    const eps=64*Number.EPSILON*Math.max(alpha*alpha,omega0*omega0);
    let f:(t:number)=>number,kind:string,root1:string,root2:string;
    if(Math.abs(delta)<=eps){kind='Kritik sönümlü';root1=root2=String(-alpha);f=t=>equilibrium+(z+(derivative0+alpha*z)*t)*Math.exp(-alpha*t);}
    else if(delta>0){kind='Aşırı sönümlü';const d=Math.sqrt(delta),r1=-omega0*omega0/(alpha+d),r2=-alpha-d,A=(derivative0-r2*z)/(r1-r2),B=z-A;root1=String(r1);root2=String(r2);f=t=>equilibrium+A*Math.exp(r1*t)+B*Math.exp(r2*t);}
    else{kind='Az sönümlü';const w=Math.sqrt(-delta);root1=`${-alpha}+j${w}`;root2=`${-alpha}-j${w}`;f=t=>equilibrium+Math.exp(-alpha*t)*(z*Math.cos(w*t)+(derivative0+alpha*z)/w*Math.sin(w*t));}
    return {f:shifted(f),parameters:{alpha,omega0,zeta:alpha/omega0,root1,root2,damping:kind,initialValue:value0,initialDerivative:derivative0,characteristic:`s²+${2*alpha}s+${omega0*omega0}=0`}};
  }
  if(series&&(!source||source.kind==='dc-source')){
    const u=source?-series.get(source.id)!*source.parameters.voltage:0;
    if(C.length&&!L.length){const initial=user?v0:u,tau=r*c;return finish('RC seri',target,'V','vC=U+(vC0−U) exp(−(t−t0)/RC)','R C dvC/dt+vC=U',shifted(t=>u+(initial-u)*Math.exp(-t/tau)),{tau,initialValue:initial,input:u,R:r,C:c});}
    if(L.length&&!C.length){const initial=user?i0:u/r,tau=l/r;return finish('RL seri',target,'A','iL=U/R+(iL0−U/R) exp(−(t−t0)R/L)','L diL/dt+R iL=U',shifted(t=>u/r+(initial-u/r)*Math.exp(-t/tau)),{tau,initialValue:initial,input:u,R:r,L:l});}
    if(C.length&&L.length){const initial=user?v0:u,derivative=user?series.get(L[0].id)!*i0/c:0,sol=secondOrder(initial,derivative,u,r/(2*l),1/Math.sqrt(l*c));return finish('RLC seri',target,'V','vC=U+iki karakteristik mod; q=C vC','L C d²vC/dt²+R C dvC/dt+vC=U; L q″+R q′+q/C=U',sol.f,{...sol.parameters,R:r,L:l,C:c,input:u});}
  }
  if(para&&(!source||source.kind==='current-source')){
    const J=source?-para.get(source.id)!*source.parameters.current:0,rp=1/g;
    if(C.length&&!L.length){const initial=user?v0:J*rp,tau=rp*c;return finish('RC paralel',target,'V','vC=J R+(vC0−J R) exp(−(t−t0)/RC)','C dv/dt+v/R=J',shifted(t=>J*rp+(initial-J*rp)*Math.exp(-t/tau)),{tau,R:rp,C:c});}
    if(L.length&&!C.length){const initial=user?i0:J,tau=l/rp;return finish('RL paralel',target,'A','iL=J+(iL0−J) exp(−(t−t0)R/L)','(L/R) diL/dt+iL=J',shifted(t=>J+(initial-J)*Math.exp(-t/tau)),{tau,R:rp,L:l});}
    if(C.length&&L.length){const initial=user?v0:0,il=user?para.get(L[0].id)!*i0:J,derivative=(J-initial/rp-il)/c,sol=secondOrder(initial,derivative,0,1/(2*rp*c),1/Math.sqrt(l*c));return finish('RLC paralel',target,'V','vC=iki karakteristik mod','C v″+(1/R) v′+v/L=0; C v′+v/R+iL=J',sol.f,{...sol.parameters,R:rp,L:l,C:c,input:J});}
  }
  return unsupported('Topoloji saf seri çevrim veya aynı iki düğüme bağlı paralel ağ olarak doğrulanmadı; bağlı genel DAE gösterilir.');
}
