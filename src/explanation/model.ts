import { compileNetlist } from '../compiler/netlist';
import { electricalKey } from '../domain/document';
import { getDefinition } from '../domain/catalog';
import type { CircuitDocument, ComponentKind } from '../domain/types';
import { diodeEquation, DIODE_KINDS, diodeParameters } from '../engine/nonlinear';
import { advancedEquation, ADVANCED_KINDS, NONLINEAR_ADVANCED } from '../engine/advanced';
import { sourceValue } from '../engine/waveforms';
import { resolveProbeNode } from '../instruments/scope';
import { analyticReference, terminals } from './analytic';
import type { AnalyticReference, Explanation, ExplanationEquation, ExplanationResult, MatrixView, ExplainedComponent, SourceId } from './types';
export type * from './types';
const analyticCache=new WeakMap<ExplanationResult,AnalyticReference>();
const n=(value:number)=>Number(value.toPrecision(9)).toString();
const operatingUnit=(key:string)=>['vBE','vBC','vCE','vGS','vDS','thresholdVoltage','effectiveOverdrive','differentialInput','targetOutput','positiveRail','negativeRail','railMidpoint','vOut','primaryVoltage','secondaryVoltage','coilVoltage','contactVoltage'].includes(key)?' V':['iC','iB','iE','iD','iG','iS','outputCurrent','primaryCurrent','secondaryCurrent','coilCurrent','contactCurrent','pickupCurrent','dropoutCurrent'].includes(key)?' A':['gm','gds'].includes(key)?' S':['resistance','upperResistance','lowerResistance','coilResistance','contactResistance'].includes(key)?' Ω':key==='power'?' W':key==='coilEnergy'?' J':'';
const eq=(id:string,label:string,symbolic:string,numeric:string,unit:string,sourceId:SourceId,note?:string):ExplanationEquation=>({id,label,symbolic,numeric,unit,sourceId,note});
/** Read-only view. Never executes a solver, creates a second matrix or fills absent trace. */
export function buildExplanation(document:CircuitDocument,result:ExplanationResult|null,time?:number):Explanation {
  const transient=result!==null&&'analysis'in result;
  const out:Explanation={status:!result?'empty':'valid',message:'Gerçek çözüm izi ve netlist; akım a→b, v=Va−Vb, pozitif p=v·i tüketimdir.',analysis:transient?'transient':'dc',netlist:null,nodes:[],unknowns:[],components:[],kcl:[],kvl:[],matrix:null,dae:null,daeEquations:[],numerical:[],availableSteps:[],selectedTime:null,sampleIndex:null,traceAvailable:false,checks:[],analytic:{supported:false,reason:'Geçerli çözüm bekleniyor.',points:[]},limitations:[]};
  if(!result){out.message='Henüz çözüm yok. Devreyi Başlat ile çözün.';return out;}
  if(result.documentId!==document.id||result.simulationRevision!==electricalKey(document)){out.status='stale';out.message='Önceki çözüm izi geçersiz; elektriksel devre veya analiz ayarları değişti.';return out;}
  try{out.netlist=compileNetlist(document);}catch{out.status='failed';out.message='Netlist doğrulanamadı.';return out;}
  if(result.status!=='success'){out.status='failed';out.message=`${result.status==='cancelled'?'Durdurulmuş/kısmi':'Başarısız'} simülasyon. Kabul edilmemiş sonuçlar matematiksel başarı olarak gösterilmez. ${result.diagnostics.map(d=>d.message).join(' ')}`;out.limitations.push('Başarısız adımın ham izi varsa önceki sonuç panelinde incelenebilir; geçerli çözüm/analitik karşılaştırma üretilmez.');return out;}
  const net=out.netlist, trace=result.trace;
  if(net.elements.some(e=>Object.keys(e.terminals).length>2))out.message='Gerçek çözüm izi ve netlist. Her terminal akımı komponent içine pozitif; çok terminalli güç P=Σ Vpin·Ipin. İki uçlu V/I gösterimleri belirtilen terminal çiftine aittir.';
  out.unknowns=trace.unknowns;
  let index=0;
  if('analysis'in result){
    const requested=Number.isFinite(time)?time!:result.times[0];let lo=0,hi=result.times.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(result.times[mid]<requested)lo=mid+1;else hi=mid;}
    index=Math.min(lo,result.times.length-1);if(index>0&&Math.abs(result.times[index-1]-requested)<Math.abs(result.times[index]-requested))index--;
    out.selectedTime=result.times[index];out.sampleIndex=index;out.availableSteps=result.trace.steps.map(s=>({time:s.time,h:s.h,method:s.method}));
    out.dae=result.trace.dae;
    out.requestedTime=Number.isFinite(time)?time!:out.selectedTime;
    const timeTolerance=8*Number.EPSILON*Math.max(Math.abs(out.selectedTime!),result.settings.timeStep,Number.MIN_VALUE);
    const snapped=time!==undefined&&Math.abs(time-out.selectedTime!)>timeTolerance;
    if(snapped)out.limitations.push(`İstenen t=${time} s; ham örnek değerleri en yakın t=${out.selectedTime} s noktasından gösteriliyor. Bu istenen anda matris kaydı yok; interpolasyonla matris üretilmez.`);
    const step=snapped?undefined:result.trace.steps.find(s=>Math.abs(s.time-out.selectedTime!)<=timeTolerance);
    if(step){
      // At a source discontinuity, published node series is the right-side restart.
      const chosen=step.eventRestart??step;
      const stage=step.eventRestart?'user':step.method;
      const relayTransition=Boolean(step.eventRestart&&Object.keys(chosen.relayStates??{}).some(id=>chosen.relayStates![id]!==step.relayStates?.[id]));
      const eventLabel=relayTransition?'Röle kontak olayı':'Kaynak olayı';
      const rowUnits=trace.unknowns.map(u=>{const e=net.elements.find(e=>e.id===u.componentId);if(u.kind==='voltage')return 'A';if(e?.kind==='capacitor'||e?.kind==='polarized-capacitor')return stage==='user'?'V':'A';if(e?.kind==='inductor'||e?.kind==='relay')return stage==='user'?'A':'V';return 'V';});
      out.matrix={A:chosen.A,b:chosen.b,x:chosen.x,linearSolution:chosen.linearSolution,linearizationPoint:chosen.linearizationPoint,stamps:chosen.stamps,unknowns:trace.unknowns,rowUnits,residual:chosen.residual,iterations:chosen.iterations,omittedIterations:chosen.omittedIterations,note:step.eventRestart?`${eventLabel}: sağ-limit algebraik restart matrisi; h=0, C/L ve röle bobin durumları korunur.`:'Saklanan gerçek A,b,x; nonlinear A son doğrusallaştırmanın Jacobian eşdeğeridir. A·linearSolution=b; sönümlü x fiziksel kabul çözümüdür.'};
      out.traceAvailable=true;
      const h=step.h;
      out.numerical.push(`Seçili kabul zamanı ${n(step.time)} s; h=${n(step.eventRestart?0:h)} s; yöntem ${step.eventRestart?'event-restart':step.method}.${step.eventRestart?` ${eventLabel}; olay öncesi integrasyon h=${n(h)} s.`:''}`);
      if(step.eventRestart)out.limitations.push(`${eventLabel}: olay öncesi integrasyon matrisi ve sağ-limit restart aynı kayıt içindedir; burada yayınlanan örneğe ait sağ-limit gösterilir. Röle geçişi varsa eşzamanlı kaynak kenarı da bu restartta çözülmüş olabilir.`);
      for(const s of chosen.stamps.filter(s=>net.elements.some(e=>e.id===s.componentId&&['capacitor','polarized-capacitor','inductor','relay'].includes(e.kind))))out.numerical.push(`${net.elements.find(e=>e.id===s.componentId)?.label}: ${s.equation}; kayıtlı RHS katkıları: ${s.rhs.map(r=>`b[${r.row}]+=${n(r.value)}`).join(', ')||'0'}.`);
    }else out.limitations.push(`t=${n(out.selectedTime!)} s ham örneği var; bu adımın ayrıntılı matrisi/NR izi saklanmadı. Yakındaki saklanan adımlardan birini seçin. Yeniden çözülmedi.`);
    out.limitations.push(`${result.trace.omittedSteps} zaman adımının ayrıntısı saklanmadı; ${result.trace.steps.length} kayıt / sınır ${result.trace.maxTraceSteps}. Her NR iterasyonunun tam vektörü/Jacobian'ı saklanmaz; son16 özet sınırı korunur.`);
    out.numerical.push(`Başlangıç: ${result.settings.initialization}; t0=${result.settings.startTime} s; nominal h=${result.settings.timeStep} s; Newton max=${result.settings.maxIterations}; absV=${result.settings.absoluteVoltage} V, absI=${result.settings.absoluteCurrent} A, rel=${result.settings.relative}.`);
    out.numerical.push('Backward Euler: iC=C/h(vC−vCprev); vL=L/h(iL−iLprev). Trapez: iC=2C/h(vC−vCprev)−iCprev; vL=2L/h(iL−iLprev)−vLprev. RHS geçmiş katkıları yukarıdaki gerçek damgalardan okunur.');
    out.numerical.push('Newton: J(xk) Δx=−F(xk), doğrusal solve, yönlü junction limiti ve fiziksel artık ile backtracking damping. Hem artık hem birimli güncelleme ve terminal KCL/güç kontrolü geçmelidir. Saklanan linearizationPoint son lineerleştirme tahminidir; ilk tahminin bütün geçmişi saklanmaz.');
    out.checks.push(eq('convergence','Sayısal yakınsama','scaled residual ≤ 1',`Çalışma maks. ölçekli artık=${n(result.summary.maxResidual)}; maks. iterasyon=${result.summary.maxIterations}`,'boyutsuz','transient'));
  }else{
    const nonlinear=result.trace.nonlinear;
    out.matrix={A:result.trace.A,b:result.trace.b,x:result.trace.x,linearSolution:nonlinear?.linearSolution??result.trace.x,linearizationPoint:nonlinear?.linearizationPoint,stamps:result.trace.stamps,unknowns:trace.unknowns,rowUnits:result.trace.equations.map(e=>e.unit),residual:result.trace.residual.maxScaled,iterations:nonlinear?.iterations??[],omittedIterations:nonlinear?.omittedIterations??0,pivotRows:result.trace.solver.pivotRows,note:nonlinear?'Gerçek DC Newton izi: A son kaydedilmiş Jacobian eşdeğeridir; A·linearSolution=b. x fiziksel kabul çözümü, linearizationPoint damga noktasıdır.':'Doğrudan gerçek DC trace referansı; görüntüleme için yeniden çözüm yok.'};out.traceAvailable=true;
    if(nonlinear)out.numerical.push('DC çalışma noktası genel Newton-Raphson yoluyla çözüldü. Fiziksel artık ve birimli güncelleme birlikte denetlenir; kaydedilmiş son doğrusallaştırma, damping ve iterasyonlar aşağıdadır.');
    out.numerical.push('Gerçek algoritma: satır/sütun ölçekleme, kısmi satır pivotlu Gauss eliminasyonu, geri yerine koyma ve ölçeklerin geri alınması. Açık matris tersi hesaplanmaz.');
    out.numerical.push(`Pivot satır seçimleri (0 tabanlı): ${result.trace.solver.pivotRows.join(', ')}; ölçekli pivot eşiği=${result.trace.solver.pivotThreshold}. Ara eliminasyon matrisleri saklanmadı; algoritma kodundan incelenebilir.`);
    out.checks.push(eq('linear-residual','MNA artık kontrolü','r=A x−b',`maxScaled=${n(result.trace.residual.maxScaled)}; max|r|=${n(result.trace.residual.maxAbsolute)} (satıra göre A/V)`,'A / V','linear'));
  }
  out.numerical.push('Matris çözüm hatası, fiziksel model hatası ve zaman ayrıklaştırma hatası farklıdır. Ekrandaki değerler yuvarlanır; kontroller tam duyarlıklı veridedir.');
  const voltage=(id:string)=>'analysis'in result?result.nodeVoltages[id][index]:result.nodeVoltages[id];
  out.nodes=net.nodes.map(node=>({id:node.id,reference:node.id===net.referenceNodeId,terminals:node.terminals,voltage:voltage(node.id)}));
  out.components=net.elements.map(e=>{
    const [a,b]=terminals(e),v=voltage(a)-voltage(b),i='analysis'in result?result.componentCurrents[e.id][index]:result.components.find(c=>c.componentId===e.id)!.current;
    const dcComponent='analysis'in result?undefined:result.components.find(c=>c.componentId===e.id);
    const savedCurrents='analysis'in result?result.terminalCurrents?.[e.id]:undefined;
    const terminalCurrents='analysis'in result?(savedCurrents?Object.fromEntries(Object.entries(savedCurrents).map(([pin,values])=>[pin,values[index]])):undefined):dcComponent?.terminalCurrents;
    const region='analysis'in result?result.componentRegions?.[e.id]?.[index]:dcComponent?.region;
    const savedPoint='analysis'in result?result.operatingPoints?.[e.id]:undefined;
    const operatingPoint='analysis'in result?(savedPoint?Object.fromEntries(Object.entries(savedPoint).map(([key,values])=>[key,values[index]])):undefined):dcComponent?.operatingPoint;
    const power='analysis'in result?(result.componentPowers?.[e.id]?.[index]??v*i):(dcComponent?.power??v*i);
    const def=getDefinition(e.kind as ComponentKind),params=def.parameters.flatMap(p=>e.parameters[p.key]===undefined?[]:[{name:p.label,value:e.parameters[p.key],unit:p.unit}]);
    let symbolic='v=R i',numeric=`${n(v)} V=${e.parameters.resistance} Ω · ${n(i)} A`,unit='V',sourceId:SourceId='models',assumptions='İdeal doğrusal model; SI birimleri, akım a→b.';
    if(e.kind==='capacitor'||e.kind==='polarized-capacitor'){symbolic='i=C dv/dt';numeric=`i=${e.parameters.capacitance} F · dv/dt; IC=${e.parameters.initialVoltage??0} V (yalnız user modunda)`;unit='A';sourceId='transient';assumptions=e.kind==='polarized-capacitor'?'İdeal polarize C; a pozitif, b negatif. Ters gerilim uyarısı hasar modeli değildir. ESR/kaçak yok.':'İdeal C, ESR/kaçak/parazitik yok; vC süreklidir.';}
    else if(e.kind==='inductor'){symbolic='v=L di/dt';numeric=`v=${e.parameters.inductance} H · di/dt; IC=${e.parameters.initialCurrent??0} A (yalnız user modunda)`;sourceId='transient';assumptions='İdeal L; seri direnç/doyum/parazitik yok; iL süreklidir.';}
    else if(DIODE_KINDS.has(e.kind)){
      const p=diodeParameters(e);symbolic=p.model===0?'i=g_off v+max((v−Vf)/Ron,0)':'i=g_off v+Is[exp(v/(n Vt))−1]';
      if(e.kind==='zener')symbolic+=p.model===0?'−max((−v−Vz)/Ron,0)':'−Iz[exp((−v−Vz)/(n Vt))−exp(−Vz/(n Vt))]';
      numeric=diodeEquation(e);unit='A';sourceId='nonlinear';assumptions=p.model===0?'Eğitim modeli: sonlu Ron, açık g_off; ideal sabit düşüm modeli değildir.':'Shockley + açık kaçak; zener ters üstel kolu varsa açık parametrelidir. Termal/kapasitif/recovery etkiler yok; üretici modeli değildir.';
      params.push(...Object.entries(p).map(([name,value])=>({name:`etkin ${name}`,value,unit:['vf','vt','vz'].includes(name)?'V':['Is','iz'].includes(name)?'A':name==='ron'?'Ω':name==='goff'?'S':'1'})));
    }else if(e.kind.includes('source')){const current=e.kind.includes('current'),value=sourceValue(e,out.selectedTime??0);unit=current?'A':'V';sourceId=e.kind.startsWith('ac-')?'waveforms':'models';symbolic=current?'i=Is(t)':'Va−Vb=Vs(t)';numeric=`${e.label}(${out.selectedTime??0} s)=${n(value)} ${unit}`;if(e.kind.startsWith('ac-')){const p=e.parameters;symbolic+=(p.waveform??0)===1?'; u=offset+A·(uφ<duty ? 1 : −1), uφ=frac(ft+φ/2π)':(p.waveform??0)===2?'; u=offset+(2A/π) asin(sin(2πft+φ))':'; u=offset+A sin(2πft+φ)';}assumptions='İdeal bağımsız kaynak; faz radyan, frekans Hz. Kare sağdan süreklidir; üçgen sıfırdan yükselir.';}
    else if(e.kind==='switch'){symbolic=e.parameters.closed?'v=0':'i=0';numeric=e.parameters.closed?'Kapalı: Va−Vb=0 V':'Açık: i=0 A';assumptions='İdeal açık/kapalı; küçük/büyük yaklaşık direnç kullanılmaz.';}
    if(ADVANCED_KINDS.has(e.kind)){
      symbolic=advancedEquation(e);unit='terminal denklemlerine göre A / V';sourceId=e.kind==='relay'?'relay':'advanced';assumptions=def.description??'Eğitim modeli; gerçek kaynak kodundaki model sınırları geçerlidir.';
      numeric=`${symbolic}; ${Object.entries(operatingPoint??{}).map(([key,value])=>`${key}=${n(value)}${operatingUnit(key)}`).join('; ')}${region?`; bölge=${region}`:''}`;
      if(terminalCurrents)numeric+=`; ${Object.entries(terminalCurrents).map(([pin,value])=>`I_${pin}=${n(value)} A`).join('; ')}; P=${n(power)} W`;
      if(Object.keys(e.terminals).length>2)assumptions+=' Her terminal akımı komponent içine pozitif; P=Σ Vpin·Ipin. Tek V/I alanı yalnız gösterim çiftidir, bütün komponenti iki terminale indirgemez.';
    }
    return {id:e.id,label:e.label,kind:e.kind,nodeA:a,nodeB:b,equation:eq(e.id,e.label,symbolic,numeric,unit,sourceId),parameters:params,assumptions,voltage:v,current:i,power,terminals:e.terminals,terminalCurrents,region,operatingPoint};
  });
  for(const c of out.components.filter(c=>c.terminalCurrents)){
    const componentSource:SourceId=c.kind==='relay'?'relay':ADVANCED_KINDS.has(c.kind)?'advanced':DIODE_KINDS.has(c.kind)?'nonlinear':['capacitor','polarized-capacitor','inductor'].includes(c.kind)?'transient':c.kind.startsWith('ac-')?'waveforms':'models';
    const currents=Object.entries(c.terminalCurrents!);
    const currentSum=currents.reduce((sum,[,value])=>sum+value,0);
    out.checks.push({...eq(`terminal-kcl-${c.id}`,`${c.label} terminal KCL`,currents.map(([pin])=>`I_${pin}`).join(' + ')+'=0',currents.map(([pin,value])=>`I_${pin}=${n(value)} A`).join('; '),'A',componentSource,'Akımlar kabul edilmiş gerçek motor sonucundan okunur; tüm terminaller komponent içine pozitiftir.'),residual:currentSum});
    out.checks.push(eq(`terminal-power-${c.id}`,`${c.label} terminal gücü`,'P=Σ Vpin Ipin',Object.entries(c.terminals!).map(([pin,node])=>`V_${pin}=${n(voltage(node))} V`).join('; ')+`; P=${n(c.power)} W`,'W',componentSource));
    const stamp=out.matrix?.stamps.find(s=>s.componentId===c.id);
    if(ADVANCED_KINDS.has(c.kind)&&stamp)out.checks.push(eq(`jacobian-${c.id}`,`${c.label} gerçek Newton/matris katkısı`,NONLINEAR_ADVANCED.has(c.kind)?'J_terminal=∂I_terminal/∂V_terminal; J(xk) Δx=−F(xk)':'A_component x=b_component; gerçek modelin doğrusal MNA katkısı',stamp.matrix.map(entry=>`A[${entry.row},${entry.column}]+=${n(entry.value)}`).join('; ')||'Matris katkısı yok','satıra/sütuna göre S / 1 / Ω',c.kind==='relay'||c.kind==='transformer'||c.kind==='ammeter'?'transient':'advanced',`${stamp.sourceId}; kayıtlı gerçek bileşen damgası. Nonlinear katsayılar kaydedilen doğrusallaştırma noktasına aittir; son çalışma noktası Jacobianı olarak yeniden adlandırılmaz. RHS: ${stamp.rhs.map(entry=>`b[${entry.row}]+=${n(entry.value)}`).join('; ')||'0'}`));
  }
  for(const node of out.nodes){
    const branches=out.components.flatMap(c=>c.terminalCurrents?Object.entries(c.terminals!).flatMap(([pin,terminalNode])=>terminalNode===node.id?[{name:`I(${c.label}.${pin})`,value:c.terminalCurrents![pin]}]:[]):Object.keys(c.terminals??{}).length>2?[]:c.nodeA===c.nodeB?[]:c.nodeA===node.id?[{name:`i(${c.label})`,value:c.current}]:c.nodeB===node.id?[{name:`−i(${c.label})`,value:-c.current}]:[]);
    const missing=out.components.some(c=>!c.terminalCurrents&&Object.keys(c.terminals??{}).length>2&&Object.values(c.terminals!).includes(node.id));
    if(missing){out.limitations.push(`${node.id}: çok terminal akımları bu sonuçta kaydedilmemiş; eksik KCL hesabı üretilmedi.`);continue;}
    const residual=branches.reduce((sum,branch)=>sum+branch.value,0);
    out.kcl.push({...eq(`kcl-${node.id}`,`${node.id} KCL`,branches.map(branch=>branch.name).join(' + ')+'=0',branches.map(branch=>`(${n(branch.value)})`).join(' + ')+'=0','A','assembly'),residual});
  }
  // Two-terminal branch loops remain valid. A multiport must not become a fictitious single branch.
  out.kvl=cycleEquations(out.components.filter(c=>Object.keys(c.terminals??{}).length===2));
  if(out.components.some(c=>Object.keys(c.terminals??{}).length>2))out.limitations.push('KVL çevre tablosu iki terminalli dallarla sınırlıdır; çok terminalli elemanın tek gösterim çifti sahte bir dal kabul edilmez. Gerçek çok terminal kısıtları ve bağlı MNA/DAE matrisi model denklemlerinde gösterilir.');
  for (const channel of document.channels) {
    const positive = resolveProbeNode(document, result, channel.positive), negative = resolveProbeNode(document, result, channel.negative);
    if (positive !== null && negative !== null) out.checks.push(eq(`probe-${channel.id}`, `${channel.name} diferansiyel prob`, `V(${positive})−V(${negative})`, `${n(voltage(positive))}−(${n(voltage(negative))})=${n(voltage(positive)-voltage(negative))} V`, 'V', 'scope', 'İdeal bağımsız diferansiyel ölçüm; devreyi yüklemez.'));
  }
  if(out.dae){
    const relays=net.elements.filter(e=>e.kind==='relay');
    const corrections=relays.map(e=>{
      const component=out.components.find(c=>c.id===e.id)!;
      const reference=out.dae!.relayReferenceStates?.[e.id]??e.parameters.initialClosed===1;
      const closed=component.operatingPoint?.closed===1;
      const referenceConductance=1/(reference?e.parameters.onResistance:e.parameters.offResistance),conductance=1/(closed?e.parameters.onResistance:e.parameters.offResistance);
      return {e,reference,closed,referenceConductance,conductance,delta:conductance-referenceConductance};
    });
    out.daeEquations.push(eq('dae','Bağlı DAE sistemi',relays.length?'F(t,x,x′,q)=E x′+G_ref x+ΔG(q,qref)x+f(x)−s(t)=0':out.dae.nonlinear.length?'F(t,x,x′)=E x′+G x+f(x)−s(t)=0':'E x′+G x=s(t)',out.dae.description,'satır başına A/V','transient','E/G/s(t0) doğrudan motor trace verisidir; s(t) zaman kaynağı denklemlerinden gelir. E tekil olabilir, algebraik kısıtlar sebebiyle genel sistem ODE değildir. Röle varsa saklanan G=G_ref(qref); seçili kabul edilmiş q için aşağıdaki ΔG kontak düzeltmesi gerekir.'));
    for(const {e,reference,closed,referenceConductance,conductance,delta} of corrections){
      out.daeEquations.push(eq(`relay-dae-${e.id}`,`${e.label} kontak durumuna bağlı DAE`,'Icom=g(q)(Vcom−Vno); ΔIcom=[g(q)−g(qref)](Vcom−Vno); ΔIno=−ΔIcom',`qref=${reference?1:0}; q(t)=${closed?1:0}; g_ref=${n(referenceConductance)} S; g(q)=${n(conductance)} S; Δg=${n(delta)} S`,'A; S','relay','q motorun kabul edilmiş örneğinden okunur; Newton içinde sabittir. Çekme/bırakma eşikleri arasında önceki q korunur. Geçiş zamanı kabul ızgarasına nicemlenir, kontak değişiminde bobin akımı/C/L durumları korunarak algebraik restart yapılır.'));
    }
    out.dae.E.forEach((row,r)=>{
      const unknown=out.unknowns[r];
      const nonlinear=unknown?.kind==='voltage'?out.dae!.nonlinear.flatMap(e=>{
        const label=net.elements.find(c=>c.id===e.componentId)?.label??e.componentId;
        if(e.terminals)return Object.entries(e.terminals).flatMap(([pin,node])=>node===unknown.nodeId?[`+ I(${label}.${pin})`]:[]);
        return e.nodeA===e.nodeB?[]:e.nodeA===unknown.nodeId?[`+ i(${label})`]:e.nodeB===unknown.nodeId?[`− i(${label})`]:[];
      }):[];
      const relayTerms=unknown?.kind==='voltage'?corrections.flatMap(({e,delta})=>delta===0?[]:([[e.terminals.com,1],[e.terminals.no,-1]] as const).flatMap(([node,sign])=>node===unknown.nodeId?[`+ ${n(sign*delta)} (V(${e.terminals.com})−V(${e.terminals.no}))`]:[])):[];
      out.daeEquations.push(eq(`dae-${r}`,`DAE satır ${r}`,`${row.flatMap((v,j)=>v?[`${n(v)} d(${out.unknowns[j]?.name})/dt`]:[]).join(' + ')||'0'} + ${out.dae!.G[r].flatMap((v,j)=>v?[`${n(v)} ${out.unknowns[j]?.name}`]:[]).join(' + ')||'0'} ${nonlinear.join(' ')} ${relayTerms.join(' ')}=s_${r}(t)`,`s_${r}(t0)=${n(out.dae!.source[r])}` ,out.dae!.rowUnits[r],'transient'));
    });
  }
  const totalPower=out.components.reduce((s,c)=>s+c.power,0);
  out.checks.push(eq('power','Güç / enerji',transient?'Σ p=0; pC=d(C v²/2)/dt; pL=d(L i²/2)/dt':'Σ v i=0',`Σp=${n(totalPower)} W`,'W',transient?'transient':'dc',transient?'Toplam C/L terminal güçlerini içerir. Yalnız direnç/kaynak güçleri sıfıra zorlanmaz. Ayrık enerji farkı anlık güçten yöntem hatası kadar farklı olabilir.':undefined));
  if('analysis'in result){
    const storage=out.components.filter(c=>c.kind==='capacitor'||c.kind==='polarized-capacitor'||c.kind==='inductor'||c.kind==='relay');
    const energyAt=(sample:number)=>storage.reduce((sum,c)=>{const e=net.elements.find(e=>e.id===c.id)!,capacitive=c.kind==='capacitor'||c.kind==='polarized-capacitor';const value=capacitive?result.componentVoltages[c.id][sample]:result.componentCurrents[c.id][sample];return sum+.5*(capacitive?e.parameters.capacitance:c.kind==='relay'?e.parameters.coilInductance:e.parameters.inductance)*value*value;},0);
    const energy=energyAt(index),storagePower=storage.reduce((sum,c)=>{if(c.kind!=='relay')return sum+c.power;const e=net.elements.find(e=>e.id===c.id)!;return sum+c.voltage*c.current-e.parameters.coilResistance*c.current*c.current;},0);
    out.checks.push(eq('energy','Depolanan enerji','W=C vC²/2+L iL²/2',`W(t)=${n(energy)} J; pC+pL=${n(storagePower)} W${index>0?`; ΔW/Δt=${n((energy-energyAt(index-1))/(result.times[index]-result.times[index-1]))} W`:''}`,'J; W','transient','ΔW/Δt ardışık kabul örneklerinden türetilen ayrık sekanttır; anlık pC+pL ile aynı olması zorunlu değildir. Rölede yalnız bobinin manyetik enerjisi depolanır: pL=Vbobin·Ibobin−Rbobin·Ibobin²; kontak kaybı depolama gücüne eklenmez. Başlangıçta önceki örnek yoktur.'));
  }
  if(out.matrix){
    const m=out.matrix;
    m.residualVector=m.A.map((row,i)=>row.reduce((sum,a,j)=>sum+a*m.linearSolution[j],0)-m.b[i]);
    out.checks.push(eq('matrix','Seçili matris doğrulaması','r_linear=A x_linear−b',`Kayıttan türetilen r=[${m.residualVector.map(n).join(', ')}]; kayıtlı ölçekli kabul artığı=${n(m.residual)}`,'satıra göre A/V','linear','A·linearSolution−b vektörü görüntüleme sırasında kayıtlı A,b,linearSolution üzerinden hesaplanır, yeni solve değildir. Nonlinear durumda linearSolution ile sönümlü fiziksel x farklı olabilir.'));
  }
  let analytic=analyticCache.get(result);
  if(!analytic){analytic=analyticReference(net,result);analyticCache.set(result,analytic);}
  out.analytic=analytic;
  return out;
}

/** Fundamental cycles of a spanning forest. Edges are actual components, signs follow traversals. */
function cycleEquations(components:ExplainedComponent[]):ExplanationEquation[]{
  const parent=new Map<string,string>(),adj=new Map<string,{to:string;c:ExplainedComponent;sign:number}[]>();
  function find(n:string):string{if(!parent.has(n))parent.set(n,n);const p=parent.get(n)!;if(p!==n)parent.set(n,find(p));return parent.get(n)!;}
  const cycles:ExplanationEquation[]=[];
  for(const c of components){const a=c.nodeA,b=c.nodeB;
    if(find(a)!==find(b)){parent.set(find(a),find(b));adj.set(a,[...(adj.get(a)??[]),{to:b,c,sign:1}]);adj.set(b,[...(adj.get(b)??[]),{to:a,c,sign:-1}]);continue;}
    const queue:[string,{c:ExplainedComponent;sign:number}[]][]=[[b,[]]],seen=new Set<string>();let path:{c:ExplainedComponent;sign:number}[]|null=null;
    while(queue.length){const [node,p]=queue.shift()!;if(node===a){path=p;break;}if(seen.has(node))continue;seen.add(node);for(const e of adj.get(node)??[])if(!seen.has(e.to))queue.push([e.to,[...p,{c:e.c,sign:e.sign}]]);}
    if(!path)continue;const edges=[{c,sign:1},...path],residual=edges.reduce((s,e)=>s+e.sign*e.c.voltage,0);
    cycles.push({...eq(`kvl-${cycles.length}`,`Bağımsız çevre ${cycles.length+1}`,edges.map(e=>`${e.sign>0?'+':'−'} v(${e.c.label})`).join(' ')+'=0',edges.map(e=>`${e.sign>0?'+':'−'} (${n(e.c.voltage)})`).join(' ')+'=0','V','netlist','Spanning forest + tek chord çevresi; gerilimlerin topolojik KVL kontrolüdür, bağımsız model doğruluğu kanıtı değildir.'),residual});
  }
  return cycles;
}
/** Symbolic coefficient from recorded component stamps, without allocating another dense matrix. */
export function symbolicCell(matrix:MatrixView,row:number,column:number):string {
  return matrix.stamps.flatMap(s=>s.matrix.filter(e=>e.row===row&&e.column===column&&e.value!==0).map(e=>`${e.value<0?'−':'+'} a(${s.componentId})`)).join(' ')||'0';
}
