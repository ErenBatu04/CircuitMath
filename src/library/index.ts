import { createDocument, createChannel, newId, endpointPosition } from '../domain/document';
import { getDefinition } from '../domain/catalog';
import type { CircuitDocument, ComponentKind, Endpoint, ProbeTarget } from '../domain/types';
import { DEFAULT_TRANSIENT_SETTINGS } from '../engine/transient';
import { advancedTemplates, ADVANCED_CATEGORIES } from './advanced';
export const PHASE7_CATEGORIES = ['Temel devreler','Kırpıcılar','Kenetleyiciler','Doğrultucular','Dinamik devreler','Filtreler'];
export const CATEGORIES = [...PHASE7_CATEGORIES, ...ADVANCED_CATEGORIES];
export interface CircuitTemplate { id:string;name:string;category:string;subcategory:string;description:string;objective:string;difficulty:'Başlangıç'|'Orta'|'İleri';theory:string;references:Record<string,number>;document:CircuitDocument;scope:{timeDiv:number} }
type Part={id:string;kind:ComponentKind;a:string;b:string;p:Record<string,number>};
const R=(id:string,a:string,b:string,resistance=1000):Part=>({id,kind:'resistor',a,b,p:{resistance}});
const V=(id:string,a:string,b:string,voltage=10):Part=>({id,kind:'dc-source',a,b,p:{voltage}});
const I=(id:string,a:string,b:string,current=.01):Part=>({id,kind:'current-source',a,b,p:{current}});
const A=(id='V1',a='p',b='0',amplitude=5,frequency=50):Part=>({id,kind:'ac-source',a,b,p:{amplitude,frequency}});
const C=(id:string,a:string,b:string,capacitance=1e-6,initialVoltage=0):Part=>({id,kind:'capacitor',a,b,p:{capacitance,initialVoltage}});
const L=(id:string,a:string,b:string,inductance=1,initialCurrent=0):Part=>({id,kind:'inductor',a,b,p:{inductance,initialCurrent}});
const D=(id:string,a:string,b:string,zener=false):Part=>({id,kind:zener?'zener':'diode',a,b,p:{diodeModel:0}});
function freeze<T>(value:T):T {if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
function documentFor(id:string,name:string,parts:Part[],dynamic:boolean,end=.06,h=.0001,probes:[string,string,string][]=[['Vin','p','0'],['Vout','n','0']]):CircuitDocument {
 const doc=createDocument();doc.id=`template-${id}`;doc.title=name;
 doc.analysisSettings=dynamic?{type:'transient',reference:'ground',...DEFAULT_TRANSIENT_SETTINGS,endTime:end,timeStep:h,initialization:'user',method:'trapezoidal',maxTraceSteps:8,traceEvery:Math.max(1,Math.floor(end/h/7))}:{type:'dc',reference:'ground'};
 if(doc.analysisSettings.type==='transient'&&parts.some(p=>p.kind==='diode'||p.kind==='zener'))doc.analysisSettings.method='backward-euler';
 const nodes=[...new Set(parts.flatMap(p=>[p.a,p.b]))];
 const wheatstone=parts.some(p=>p.id==='R5')&&nodes.includes('m');
 const twoNodes=nodes.length===2,rectifierBridge=nodes.includes('q');
 const positions:Record<string,{x:number;y:number}>=wheatstone?{p:{x:420,y:100},n:{x:240,y:280},m:{x:600,y:280},'0':{x:420,y:460}}:{p:{x:200,y:100},m:{x:440,y:100},n:{x:680,y:100},q:{x:200,y:460},'0':{x:680,y:460},bias:{x:440,y:460},bp:{x:440,y:300},bn:{x:440,y:580}};
 if(rectifierBridge)Object.assign(positions,{p:{x:440,y:100},q:{x:440,y:460},n:{x:680,y:280},'0':{x:200,y:280}});
 if(twoNodes){positions[nodes.find(n=>n!=='0')!]={x:440,y:100};positions['0']={x:440,y:460};}
 doc.junctions=nodes.map((node,i)=>({id:`net-${node}`,position:positions[node]??{x:200+i*160,y:280}}));
 const groups=new Map<string,Part[]>();parts.forEach(p=>{const key=[p.a,p.b].sort().join('|');groups.set(key,[...(groups.get(key)??[]),p]);});
 doc.components=parts.map(part=>{
  const def=getDefinition(part.kind),a=positions[part.a],b=positions[part.b],group=groups.get([part.a,part.b].sort().join('|'))!;
  const slot=group.indexOf(part)-(group.length-1)/2;
  let x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  if(Math.abs(a.y-b.y)>Math.abs(a.x-b.x))x+=slot*160;else y+=slot*140;
  // The independent supply occupies the outer left side of a voltage-fed loop.
  if(part.kind.includes('source')&&part.id==='V1'&&!twoNodes){x=80;y=280;}
  const vertical=Math.abs(a.y-b.y)>Math.abs(a.x-b.x)||part.kind.includes('source')&&part.id==='V1'&&!twoNodes;
  if(rectifierBridge&&part.id==='RL')y=600;
  if(rectifierBridge&&part.id==='C1')y=760;
  const rotation=(vertical?(b.y>=a.y?90:270):(b.x>=a.x?0:180)) as 0|90|180|270;
  return {id:part.id,label:part.id,kind:part.kind,modelId:def.modelId,modelVersion:1,rotation,position:{x,y},parameters:{...Object.fromEntries(def.parameters.map(p=>[p.key,p.defaultValue])),...part.p}};
 });
 const ground=positions['0'];
 doc.components.push({id:'GND',label:'GND',kind:'ground',modelId:'ground.ideal',modelVersion:1,rotation:0,position:{x:ground.x,y:ground.y+40},parameters:{}});
 parts.forEach(part=>{const def=getDefinition(part.kind),component=doc.components.find(c=>c.id===part.id)!;
  [part.a,part.b].forEach((node,i)=>{const from:Endpoint={type:'pin',componentId:part.id,pinId:def.pins[i].id},to:Endpoint={type:'junction',junctionId:`net-${node}`};const pin=endpointPosition(doc,from)!,j=positions[node];
   const vertical=component.rotation===90||component.rotation===270;
   doc.wires.push({id:`w-${part.id}-${i}`,from,to,waypoints:[vertical?{x:pin.x,y:j.y}:{x:j.x,y:pin.y}]});
  });
 });
 doc.wires.push({id:'w-ground',from:{type:'pin',componentId:'GND',pinId:'ref'},to:{type:'junction',junctionId:'net-0'},waypoints:[]});
 const valid=probes.filter(([,a,b])=>nodes.includes(a)&&nodes.includes(b));
 doc.channels=valid.map(([name,a,b],i)=>({...createChannel(i+1),id:`ch-${id}-${i}`,name,voltsPerDiv:2,positive:{type:'junction',junctionId:`net-${a}`} as ProbeTarget,negative:{type:'junction',junctionId:`net-${b}`} as ProbeTarget}));doc.nextChannelOrdinal=doc.channels.length+1;return doc;
}
const records:CircuitTemplate[]=[];
function add(id:string,name:string,category:string,parts:Part[],theory:string,options:{dynamic?:boolean;end?:number;h?:number;probes?:[string,string,string][];refs?:Record<string,number>}={}){const dynamic=options.dynamic??category!=='Temel devreler';const document=documentFor(id,name,parts,dynamic,options.end,options.h,options.probes);records.push({id,name,category,subcategory:category,description:theory.split('.')[0]+'.',objective:`${name} üzerinde gerçek düğüm gerilimlerini, akım yönlerini ve model denklemlerini incelemek.`,difficulty:parts.length>5?'İleri':dynamic?'Orta':'Başlangıç',theory,references:options.refs??{},document,scope:{timeDiv:dynamic?(options.end??.06)/10:.1}});}
const basic=(id:string,name:string,parts:Part[],note:string,probes:[string,string,string][]=[['Vin','p','0'],['Vout','n','0']])=>add(id,name,CATEGORIES[0],parts,note,{probes});
basic('dc-resistor','Tek dirençli DC devre',[V('V1','p','0'),R('R1','p','0')],'10 V / 1 kΩ = 10 mA. Pozitif güç dirençte tüketimdir.');
basic('series','Seri direnç devresi',[V('V1','p','0'),R('R1','p','n'),R('R2','n','0')],'Eşit 1 kΩ dirençler 10 V gerilimi ikiye böler; akım 5 mA.');
basic('parallel','Paralel direnç devresi',[V('V1','p','0'),R('R1','p','0'),R('R2','p','0',2000)],'Her iki dirençte 10 V vardır; kollar 10 mA ve 5 mA çeker.');
basic('mixed','Seri-paralel karma devre',[V('V1','p','0'),R('R1','p','n'),R('R2','n','0'),R('R3','n','0')],'R2∥R3=500 Ω; çıkış 10/3 V.');
basic('divider','Gerilim bölücü',[V('V1','p','0'),R('R1','p','n'),R('R2','n','0',2000)],'Vout=Vin R2/(R1+R2)=20/3 V.');
basic('current-divider','Akım bölücü',[I('I1','0','p'),R('R1','p','0'),R('R2','p','0',2000)],'10 mA iletkenlik oranıyla bölünür; kollar 20/3 mA ve 10/3 mA.');
const bridge=[V('V1','p','0'),R('R1','p','n'),R('R2','n','0'),R('R3','p','m'),R('R4','m','0'),R('R5','n','m')];
basic('kirchhoff-nodes','Çok düğümlü Kirchhoff devresi',bridge,'Düğüm akımlarının işaretli toplamı sıfırdır; simetrik orta düğümler 5 V.');
basic('kirchhoff-loops','Çok çevreli Kirchhoff devresi',bridge,'Çevre denklemleri gerçek bağlantı grafiğinden türetilir; köprü kolunda simetride akım sıfırdır.');
basic('thevenin','Thevenin eşdeğeri',[V('Vth','p','0',5),R('Rth','p','n',500),R('RL','n','0',1000)],'10 V ve iki 1 kΩ bölücünün port eşdeğeri Vth=5 V, Rth=500 Ω. RL=1 kΩ ile Vout=10/3 V. Bu eşdeğer öğretim örneğidir; otomatik port çıkarımı yapılmaz.');
basic('norton','Norton eşdeğeri',[I('In','0','p',.01),R('Rn','p','0',500),R('RL','p','0',1000)],'Thevenin Vth=5 V/Rth=500 Ω ile eşdeğer In=10 mA, Rn=500 Ω; yük gerilimi 10/3 V. Otomatik eşdeğer çıkarımı yoktur.');
basic('wheatstone','Wheatstone köprüsü',bridge,'Dengeli köprüde R1/R2=R3/R4 olduğundan orta düğümler eşittir ve köprü akımı sıfırdır.',[['Vin','p','0'],['Vbridge','n','m']]);
basic('superposition','Süperpozisyon örneği',[V('V1','p','0',10),V('V2','m','0',5),R('R1','p','n'),R('R2','m','n'),R('R3','n','0')],'Doğrusal ağda Vout=(10+5)/3=5 V. Kaynakları tek tek 0 V yaparak katkıları manuel inceleyin; otomatik süperpozisyon analizi yoktur.');
basic('max-power','Maksimum güç transferi örneği',[V('V1','p','0',10),R('Rs','p','n'),R('RL','n','0')],'RL=Rs=1 kΩ koşulunda yük gücü V²/(4Rs)=25 mW olur. RL değerini değiştirerek karşılaştırın; otomatik sweep yoktur.');
for(const sign of [1,-1]){
 const prefix=sign>0?'Pozitif':'Negatif',s=sign>0?'positive':'negative';
 for(const parallel of [false,true])for(const bias of [false,true]){
  const name=`${prefix}${bias?' DC kaynaklı':''} ${parallel?'paralel':'seri'} kırpıcı`;
  // Positive naming means the positive half-wave is removed/limited.
  const parts=parallel?[A(),R('R1','p','n'),D('D1',sign>0?'n':bias?'bias':'0',sign>0?(bias?'bias':'0'):'n')]:[A(),D('D1',sign>0?'n':'p',sign>0?'p':'n'),R('RL','n',bias?'bias':'0')];
  if(bias)parts.push(V('Vbias','bias','0',sign*2));
  add(`${s}-${parallel?'parallel':'series'}${bias?'-bias':''}`,name,CATEGORIES[1],parts,`${prefix} yarı dalga ${parallel?'sınırlanır':'geçirilmez'}; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. ${bias?'Bias kaynağı '+sign*2+' V; eşik kaynak polaritesiyle birlikte değişir.':'Giriş 5 Vtepe, 50 Hz.'}`);
 }
 add(`${s}-clamper`,`${prefix} kenetleyici`,CATEGORIES[2],[A(),C('C1','p','n'),R('RL','n','0',1e6),D('D1',sign>0?'0':'n',sign>0?'n':'0')],`Çıkış ${sign>0?'pozitif':'negatif'} yöne kaydırılır. RC=1 s ≫ T=.02 s; ilk şarj geçişi ile son çevrimdeki kenetleme farklıdır. Diyot düşümü ve yük ripple oluşturur.`,{end:.2,h:.000025,refs:{tau:1,period:.02}});
 add(`${s}-clamper-bias`,`DC kaynaklı ${prefix.toLocaleLowerCase('tr')} kenetleyici`,CATEGORIES[2],[A(),C('C1','p','n'),R('RL','n','0',1e6),V('Vbias','bias','0',sign*2),D('D1',sign>0?'bias':'n',sign>0?'n':'bias')],`Bias ${sign*2} V; ${sign>0?'alt':'üst'} kenet seviyesi yaklaşık ${sign*(2-.7)} V. RC=1 s; ilk geçiş ve periyodik yerleşme ayrı incelenir.`,{end:.2,h:.000025,refs:{tau:1}});
 add(`${s}-half-wave`,`${prefix} yarım dalga doğrultucu`,CATEGORIES[3],[A(),D('D1',sign>0?'p':'n',sign>0?'n':'p'),R('RL','n','0')],`${prefix} yarı dalga geçirilir; çıkışın tekrar frekansı 50 Hz. Sonlu diyot düşümüyle tepe yaklaşık ${sign*4.3} V; ideal sıfır düşüm ortalama referansı ${sign*5/Math.PI} V, gerçek model bununla aynı değildir.`);
}
add('double-clipper','Çift taraflı kırpıcı',CATEGORIES[1],[A(),R('R1','p','n'),V('VBp','bp','0',2),V('VBn','bn','0',-2),D('D1','n','bp'),D('D2','bn','n')],'Çıkış yaklaşık ±2.7 V ile sınırlanır; sonlu iletim direnci nedeniyle eşik ötesinde küçük eğim vardır.');
add('zener-limiter','Zener diyotlu gerilim sınırlayıcı',CATEGORIES[1],[A('V1','p','0',10),R('R1','p','n'),D('ZD1','0','n',true)],'Pozitif kırılma yaklaşık 5.1 V, negatif ileri iletim yaklaşık −.7 V. Sonlu Ron/kaçak modele dahildir.');
function rectifier(bridge:boolean,filter:boolean):Part[]{return bridge?[A('V1','p','q',10),D('D1','p','n'),D('D2','q','n'),D('D3','0','p'),D('D4','0','q'),R('RL','n','0',filter?10000:1000),...(filter?[C('C1','n','0',100e-6)]:[])]:[A('V1','p','0',10),D('D1','p','n'),R('RL','n','0',10000),C('C1','n','0',100e-6)];}
add('bridge','Tam dalga köprü doğrultucu',CATEGORIES[3],rectifier(true,false),'İki diyot seri iletir; tepe yaklaşık 10−1.4=8.6 V, tekrar frekansı 100 Hz. Trafo taklit edilmez.',{probes:[['Vin','p','q'],['Vout','n','0']]});
for(const bridge of [false,true])add(bridge?'bridge-filter':'half-filter',`Kondansatör filtreli ${bridge?'köprü':'yarım dalga'} doğrultucu`,CATEGORIES[3],rectifier(bridge,true),`C=100 µF ve RL=10 kΩ ile RC=1 s. Kondansatör tepelerde şarj olur; arada boşalır. Ripple yaklaşık I/(f_r C), f_r=${bridge?100:50} Hz; bu küçük ripple referansıdır.`,{end:.2,probes:[['Vin','p',bridge?'q':'0'],['Vout','n','0'],['VC1','n','0']],refs:{tau:1,rippleFrequency:bridge?100:50}});
add('zener-regulator','Zener diyotlu gerilim regülatörü',CATEGORIES[3],[V('V1','p','0',12),R('Rs','p','n',470),D('ZD1','0','n',true),R('RL','n','0',2000)],'Zener ters kırılmada yaklaşık 5.1 V sağlar. Seri direnç akımı yük ve zener arasında bölünür; kaynak/yük değişiminde regülasyon koşulu kontrol edilmelidir.');
const dynamic=(id:string,name:string,parts:Part[],note:string,refs:Record<string,number>={},probes:[string,string,string][]=[['Vin','p','0'],['Vout','n','0']])=>add(id,name,CATEGORIES[4],parts,note,{end:.01,h:.00001,refs,probes});
dynamic('rc-charge','RC şarj devresi',[V('V1','p','0',1),R('R1','p','n'),C('C1','n','0')],'RC=1 ms; vC=1−exp(−t/RC), user vC0=0.',{tau:.001});
dynamic('rc-discharge','RC deşarj devresi',[R('R1','n','0'),C('C1','n','0',1e-6,1)],'Kaynak yok; user vC0=1 V. vC=exp(−t/RC), RC=1 ms.',{tau:.001},[['VC1','n','0']]);
dynamic('rc-ac','AC kaynaklı RC devresi',[A('V1','p','0',1,100),R('R1','p','n'),C('C1','n','0')],'RC=1 ms; sinüzoidal geçici rejim sonrasında çıkış genliği/fazı düşük geçiren transferle belirlenir.',{tau:.001});
dynamic('rl-step','RL geçici rejim devresi',[V('V1','p','0',1),R('R1','p','n'),L('L1','n','0')],'L/R=1 ms; iL=1 mA(1−exp(−t/τ)), vL=exp(−t/τ).',{tau:.001});
dynamic('rl-natural','RL doğal tepki devresi',[R('R1','n','0'),L('L1','n','0',1,.001)],'Başlangıç iL=1 mA; iL=i0 exp(−tR/L). Kaynaksız enerji dirençte harcanır.',{tau:.001},[['VL1','n','0']]);
dynamic('rl-ac','AC kaynaklı RL devresi',[A('V1','p','0',1,100),R('R1','p','n'),L('L1','n','0')],'L/R=1 ms; bobin gerilimi yüksek frekanslarda girişe yaklaşır.',{tau:.001});
const rlc=(r=20)=>[V('V1','p','0',1),R('R1','p','m',r),L('L1','m','n',.1),C('C1','n','0',100e-6)];
for(const [id,name,r] of [['rlc-series','Seri RLC devresi',20],['rlc-over','Aşırı sönümlü RLC',100],['rlc-critical','Kritik sönümlü RLC',2*Math.sqrt(.1/100e-6)],['rlc-under','Az sönümlü RLC',10]] as const)dynamic(id,name,rlc(r),`L=.1 H,C=100 µF; ω0=1/√LC=${1/Math.sqrt(.1*100e-6)} rad/s; α=R/2L=${r/.2}. α ile ω0 karşılaştırılarak sönüm sınıfı doğrulanır.`,{omega0:1/Math.sqrt(.1*100e-6),alpha:r/.2},[['Vin','p','0'],['VR1','p','m'],['VL1','m','n'],['VC1','n','0']]);
dynamic('rlc-parallel','Paralel RLC devresi',[I('I1','0','n',.001),R('R1','n','0',100),L('L1','n','0',.1),C('C1','n','0',100e-6)],'Paralel RLC: α=1/(2RC)=50 s⁻¹, ω0≈316.23 rad/s. Başlangıç vC=iL=0; bağlı DAE çözülür.',{alpha:50,omega0:1/Math.sqrt(.1*100e-6)},[['Vout','n','0']]);
const filters:[string,string,Part[],string,Record<string,number>,[string,string,string][]?][]=[
 ['rc-low','RC alçak geçiren filtre',[A('V1','p','0',1,100),R('R1','p','n'),C('C1','n','0')],'Çıkış C üzerindedir; fc=1/(2πRC).',{cutoff:1/(2*Math.PI*.001)}],
 ['rc-high','RC yüksek geçiren filtre',[A('V1','p','0',1,100),C('C1','p','n'),R('R1','n','0')],'Çıkış R üzerindedir; fc=1/(2πRC).',{cutoff:1/(2*Math.PI*.001)}],
 ['rl-low','RL alçak geçiren filtre',[A('V1','p','0',1,100),L('L1','p','n'),R('R1','n','0')],'Çıkış R üzerindedir; fc=R/(2πL).',{cutoff:1000/(2*Math.PI)}],
 ['rl-high','RL yüksek geçiren filtre',[A('V1','p','0',1,100),R('R1','p','n'),L('L1','n','0')],'Çıkış L üzerindedir; fc=R/(2πL).',{cutoff:1000/(2*Math.PI)}],
 ['rlc-bandpass','RLC bant geçiren filtre',[A('V1','p','0',1,160),L('L1','p','m',.1),C('C1','m','n',10e-6),R('R1','n','0',100)],'Seri RLC, çıkış R. f0=1/(2π√LC).',{resonance:1/(2*Math.PI*Math.sqrt(.1*10e-6))}],
 ['rlc-notch','RLC bant durduran filtre',[A('V1','p','0',1,160),R('R1','p','n',100),L('L1','n','m',.1),C('C1','m','0',10e-6)],'Çıkış seri LC toplamıdır. Rezonansta ideal LC toplam empedansı sıfır olur; f0=1/(2π√LC).',{resonance:1/(2*Math.PI*Math.sqrt(.1*10e-6))}],
];
for(const [id,name,parts,note,refs]of filters)add(id,name,CATEGORIES[5],parts,note+' Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.',{end:.1,h:.00005,refs});
export const PHASE7_TEMPLATES: readonly CircuitTemplate[] = freeze(records);
export const ADVANCED_TEMPLATES: readonly CircuitTemplate[] = freeze(advancedTemplates());
export const TEMPLATES:readonly CircuitTemplate[]=freeze([...PHASE7_TEMPLATES, ...ADVANCED_TEMPLATES]);
export const getTemplate=(id:string)=>TEMPLATES.find(t=>t.id===id);
export function searchTemplates(query='',category='Tümü'){const q=query.toLocaleLowerCase('tr').trim();return TEMPLATES.filter(t=>(category==='Tümü'||t.category===category)&&`${t.name} ${t.description} ${t.objective}`.toLocaleLowerCase('tr').includes(q));}
export function instantiateTemplate(id:string):CircuitDocument {
 const template=getTemplate(id);if(!template)throw new Error('Hazır devre bulunamadı');const doc=structuredClone(template.document),map=new Map<string,string>();
 [...doc.components,...doc.junctions,...doc.wires,...doc.channels].forEach(x=>map.set(x.id,newId('instance')));
 const endpoint=(e:ProbeTarget):ProbeTarget=>e.type==='pin'?{...e,componentId:map.get(e.componentId)!}:e.type==='junction'?{...e,junctionId:map.get(e.junctionId)!}:{...e,wireId:map.get(e.wireId)!};
 doc.id=newId('doc');doc.revision=0;doc.components.forEach(c=>c.id=map.get(c.id)!);doc.junctions.forEach(j=>j.id=map.get(j.id)!);doc.wires.forEach(w=>{w.id=map.get(w.id)!;w.from=endpoint(w.from) as Endpoint;w.to=endpoint(w.to) as Endpoint;});doc.channels.forEach(c=>{c.id=map.get(c.id)!;c.positive=c.positive?endpoint(c.positive):null;c.negative=c.negative?endpoint(c.negative):null;});return doc;
}
