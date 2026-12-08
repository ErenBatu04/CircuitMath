import { readFileSync } from 'node:fs';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CodePanel } from '../src/ui/CodePanel';
import { MathematicsPanel } from '../src/ui/MathematicsPanel';
import { Oscilloscope } from '../src/ui/Oscilloscope';
import { pinEndpoint } from '../src/domain/document';
import { SOURCES, findSource, sourceFingerprint } from '../src/explanation/sources';
import { dcDocument, basicSpecs } from './dc-fixtures';
import { simulateDC, simulateTransient } from '../src/engine';
import { capacitor, resistor, transientDocument, voltage } from './transient-fixtures';

describe('Phase 6 actual build source manifest', () => {
  it('bundles exactly the current executed allowlisted modules with valid identifiers and content fingerprints', () => {
    expect(new Set(SOURCES.map(s=>s.id)).size).toBe(SOURCES.length);
    for(const source of SOURCES) {
      expect(source.path).toMatch(/^src\/(engine|instruments|compiler)\/[\w-]+\.ts$/);
      expect(source.code).toBe(readFileSync(source.path,'utf8'));
      expect(source.fingerprint).toBe(sourceFingerprint(source.code));
      expect(sourceFingerprint(source.code+' ')).not.toBe(source.fingerprint);
      source.functions.forEach(name=>expect(source.code).toContain(name));
      expect(findSource(source.id)).toBe(source); expect(findSource(source.path)?.code).toBe(source.code);
    }
    expect(findSource('missing')).toBeUndefined();
  });
  it('shows dynamic real matrices and netlist, paginates original code and copies the complete source', async () => {
    const user=userEvent.setup(),doc=dcDocument(basicSpecs),result=simulateDC(doc),copy=vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:copy}});
    function Workspace(){const[id,setId]=useState('runtime');return <CodePanel document={doc} result={result} stale={false} sourceId={id} onSourceChange={setId} onOpenMath={()=>{}}/>;}
    render(<Workspace/>);
    expect(screen.getByLabelText('Gerçek TypeScript kaynak kodu')).toHaveTextContent('0.001');
    await user.selectOptions(screen.getByLabelText('Kod bölümü'),'data'); expect(screen.getByLabelText('Gerçek TypeScript kaynak kodu')).toHaveTextContent('resistor');
    await user.selectOptions(screen.getByLabelText('Kod bölümü'),'transient');
    expect(screen.getByText(/src\/engine\/transient.ts/)).toBeInTheDocument();
    expect(screen.getByRole('button',{name:'Sonraki kod sayfası'})).toBeEnabled();
    await user.click(screen.getByRole('button',{name:'Kodu kopyala'})); expect(copy).toHaveBeenCalledWith(findSource('transient')!.code);
    await user.click(screen.getByRole('button',{name:'Sonraki kod sayfası'})); expect(screen.getByLabelText('Gerçek TypeScript kaynak kodu').querySelector('.cm-line-number')).toHaveTextContent('101');
  });
  it('never shows stale/failed matrices and tells the truth about unsaved time steps', () => {
    const doc=transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]),result=simulateTransient(doc,{endTime:.001,timeStep:.00001,maxTraceSteps:0});
    const {rerender}=render(<CodePanel document={doc} result={result} stale={false} sourceId="runtime" onSourceChange={()=>{}} onOpenMath={()=>{}} selectedTime={.00003}/>);
    expect(screen.getByLabelText('Gerçek TypeScript kaynak kodu')).toHaveTextContent('saklanmadı');
    rerender(<CodePanel document={doc} result={result} stale sourceId="runtime" onSourceChange={()=>{}} onOpenMath={()=>{}}/>);
    expect(screen.getByLabelText('Gerçek TypeScript kaynak kodu')).toHaveTextContent('Geçerli çözüm yok');
  });
});

describe('Phase 6 academic mathematics panel', () => {
  it('passes the unchanged physical cursor time to mathematical inspection after zoom', async () => {
    const user=userEvent.setup(),doc=transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]),result=simulateTransient(doc,{endTime:.01,timeStep:.00001}),inspect=vi.fn();
    doc.channels[0].positive=pinEndpoint('C1','a');doc.channels[0].negative=pinEndpoint('C1','b');
    render(<Oscilloscope document={doc} result={result} stale={false} onAdd={()=>{}} onRemove={()=>{}} onUpdate={()=>{}} onPickProbe={()=>{}} activeProbe={null} onTimeInspect={inspect}/>);
    await user.click(screen.getByRole('checkbox',{name:'İmleçleri göster'}));
    fireEvent.change(screen.getByRole('spinbutton',{name:'İmleç A zamanı (s)'}),{target:{value:'.00123'}});
    await user.click(screen.getByRole('button',{name:'Grafiği yakınlaştır'}));
    await user.click(screen.getByRole('button',{name:'A zamanını matematikte incele'})); expect(inspect).toHaveBeenCalledWith(.00123);
  });
  it('exposes topology, exact stamp entries, symbolic/numeric views and actual code links', async () => {
    const user=userEvent.setup(),doc=dcDocument(basicSpecs),result=simulateDC(doc),onCode=vi.fn();
    render(<MathematicsPanel document={doc} result={result} stale={false} selectedTime={null} onTimeChange={()=>{}} onOpenCode={onCode}/>);
    expect(screen.getByRole('table',{name:'Matematik düğüm tablosu'})).toBeInTheDocument();
    await user.click(screen.getByText('MNA matris sistemi'));
    await user.selectOptions(screen.getByLabelText('Gösterim'),'numeric');
    expect(screen.getByRole('region',{name:'A matris görünümü'})).toHaveTextContent('0.001');
    await user.selectOptions(screen.getByLabelText('Komponent damgası'),'R1');
    expect(screen.getByRole('table',{name:'R1 matris katkıları'})).toHaveTextContent('0.001');
    await user.click(screen.getByRole('button',{name:'MNA damgalama kodunu aç'})); expect(onCode).toHaveBeenCalledWith('assembly');
    await user.click(screen.getByRole('button',{name:'Netlist kodunu aç'})); expect(onCode).toHaveBeenCalledWith('netlist');
    await user.click(screen.getByText('Sonuçlar ve hata analizi'));
    await user.click(await screen.findByText('Ham çözüm izini aç'));
    await waitFor(()=>expect(JSON.parse(screen.getByLabelText('DC çözüm izi').textContent!).A).toEqual(result.status==='success'?result.trace.A:null));
  });
  it('selects actual stored steps and leaves unsaved matrix data explicitly unavailable', async () => {
    const user=userEvent.setup(),doc=transientDocument([voltage('V1','p','0',1),resistor('R1','p','n',1000),capacitor('C1','n','0',1e-6)]), result=simulateTransient(doc,{endTime:.001,timeStep:.00001,maxTraceSteps:2,traceEvery:100});
    function Workspace(){const[t,setT]=useState<number|null>(null);return <MathematicsPanel document={doc} result={result} stale={false} selectedTime={t} onTimeChange={setT} onOpenCode={()=>{}}/>;}
    render(<Workspace/>);
    const saved=result.trace.steps.at(-1)!.time;
    await user.selectOptions(screen.getByLabelText('Saklanan zaman adımı'),String(saved)); expect(screen.getByLabelText('İnceleme zamanı (s)')).toHaveValue(saved);
    fireEvent.change(screen.getByLabelText('İnceleme zamanı (s)'),{target:{value:String(result.times[3])}});
    expect(screen.getByText(/Bu zaman adımının ayrıntılı çözüm izi saklanmamış/)).toBeInTheDocument();
    await user.click(screen.getByText('MNA matris sistemi')); expect(screen.queryByRole('region',{name:'A matris görünümü'})).not.toBeInTheDocument();
  });
  it('bounds rendered matrix blocks and exposes dimensions and paging controls', async () => {
    const user=userEvent.setup(),doc=dcDocument([voltage('V1','n0','0',10),...Array.from({length:40},(_,i)=>resistor(`R${i}`,`n${i}`,i===39?'0':`n${i+1}`,1000))]),result=simulateDC(doc);
    render(<MathematicsPanel document={doc} result={result} stale={false} selectedTime={null} onTimeChange={()=>{}} onOpenCode={()=>{}}/>);
    await user.click(screen.getByText('MNA matris sistemi'));
    const matrix=screen.getByRole('region',{name:'A matris görünümü'}); expect(matrix.querySelectorAll('mtr')).toHaveLength(16); expect(matrix.querySelectorAll('mtd')).toHaveLength(256);
    fireEvent.change(screen.getByLabelText('Matris satır başlangıcı'),{target:{value:'20'}}); expect(matrix.querySelectorAll('mtr')).toHaveLength(16);
  });
});
