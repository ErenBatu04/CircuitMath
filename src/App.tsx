import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Shell } from './ui/Shell';
import { Icon } from './ui/icons';
import { ComponentLibrary } from './components/ComponentLibrary';
import { CircuitEditor, type Viewport } from './editor/CircuitEditor';
import { useCircuitEditor } from './state/useCircuitEditor';
import { electricalKey, serializeDocument } from './domain/document';
import { compileNetlist } from './compiler/netlist';
import { simulateDC, simulateTransientAsync, type DCResult, type TransientResult } from './engine';
import { DCMeasurements } from './ui/DCResults';
import { AnalysisSettings } from './ui/AnalysisSettings';
import { TransientMeasurements } from './ui/TransientResults';
import { Oscilloscope } from './ui/Oscilloscope';
import type { ProbeTarget } from './domain/types';
import './app.css';
import './ui/academic.css';
import { instantiateTemplate, getTemplate } from './library';
import { CircuitLibrary } from './ui/CircuitLibrary';
import { bootWorkspace, usePersistence } from './state/usePersistence';
import { CircuitFileError, FILE_EXTENSION, MAX_FILE_BYTES, fileBaseName, parseCircuitFile, serializeCircuitFile, type CircuitFile, type WorkspaceView } from './persistence/format';
import { ConfirmDialog, ExportDialog, NameDialog, SavedCircuitsDialog, STORAGE_NOTE, type SchematicChoice, type ScopeChoice } from './ui/FileDialogs';
import { buildScopeCsv, buildScopeSvg, scopeExportData } from './export/scope';
const MathematicsPanel = lazy(() => import('./ui/MathematicsPanel').then(module => ({ default: module.MathematicsPanel })));
const CodePanel = lazy(() => import('./ui/CodePanel').then(module => ({ default: module.CodePanel })));
const AcademicReport = lazy(() => import('./report/AcademicReport').then(module => ({ default: module.AcademicReport })));

/** File.text() with a FileReader fallback for older engines. Content is parsed as data only. */
const readText = (file: File): Promise<string> => typeof file.text === 'function' ? file.text() : new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result ?? '')); reader.onerror = () => reject(new Error('Dosya okunamadı.')); reader.readAsText(file); });
type Pending ={ action: () => void; title: string; confirmLabel: string } | null;
type Dialog = null | 'saved' | 'saveAs' | 'export-schematic' | 'export-scope' | 'report' | 'share';

export default function App() {
  const [boot] = useState(() => bootWorkspace());
  const controller = useCircuitEditor(boot.record?.file.document);
  const [inspector, setInspector] = useState<'document' | 'netlist' | null>(null);
  const { document } = controller;
  const [libraryCategory, setLibraryCategory] = useState<string | null>(null);
  const [scopePreset, setScopePreset] = useState<{documentId:string;timeDiv:number}|null>(() => boot.record?.file.view.scope.timeDiv ? { documentId: boot.record.file.document.id, timeDiv: boot.record.file.view.scope.timeDiv } : null);
  const [editorPreset, setEditorPreset] = useState<{ documentId: string; viewport: Viewport } | null>(() => boot.record?.file.view.editor ? { documentId: boot.record.file.document.id, viewport: boot.record.file.view.editor } : null);
  const scopeView = useRef<{ timeDiv: number | null; start: number | null; span: number | null }>({ timeDiv: boot.record?.file.view.scope.timeDiv ?? null, start: null, span: null });
  const editorView = useRef<Viewport | null>(boot.record?.file.view.editor ?? null);
  const currentView = (): WorkspaceView => ({ scope: { timeDiv: scopeView.current.timeDiv }, editor: editorView.current });
  const persistence = usePersistence(document, boot, currentView);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const resetSimulation = () => { abort.current?.abort(); job.current++; setRunning(false); setResult(null); setActiveProbe(null); setRuntimeError(''); };
  /** Ask before discarding unsaved changes; otherwise run immediately. */
  const guard = (action: () => void, title = 'Kaydedilmemiş değişiklikler', confirmLabel = 'Kaydetmeden devam et') => { if (persistence.dirty) setPending({ action, title, confirmLabel }); else action(); };
  const openTemplate = (id: string) => { const next = instantiateTemplate(id); resetSimulation(); controller.openDocument(next); persistence.opened(next, null); scopeView.current.timeDiv = getTemplate(id)!.scope.timeDiv; setScopePreset({documentId:next.id,timeDiv:getTemplate(id)!.scope.timeDiv}); setLibraryCategory(null); openTab('scope'); };
  const openFile = (file: CircuitFile, savedId: string | null) => {
    resetSimulation();
    controller.openDocument(file.document);
    persistence.opened(file.document, savedId, { id: file.circuit.id, createdAt: file.circuit.createdAt });
    scopeView.current = { timeDiv: file.view.scope.timeDiv, start: null, span: null };
    editorView.current = file.view.editor;
    setScopePreset(file.view.scope.timeDiv ? { documentId: file.document.id, timeDiv: file.view.scope.timeDiv } : null);
    setEditorPreset(file.view.editor ? { documentId: file.document.id, viewport: file.view.editor } : null);
    setLibraryCategory(null); setDialog(null);
  };
  const newCircuit = () => { resetSimulation(); controller.newDocument(); persistence.opened(null, null); scopeView.current = { timeDiv: null, start: null, span: null }; editorView.current = null; setScopePreset(null); setEditorPreset(null); setLibraryCategory(null); setDialog(null); };
  const [activeProbe, setActiveProbe] = useState<{ id: string; polarity: 'positive' | 'negative' } | null>(null);
  useEffect(() => { if (activeProbe && !document.channels.some(c => c.id === activeProbe.id)) setActiveProbe(null); }, [activeProbe, document.channels]);
  const connectProbe = (target: ProbeTarget) => {
    if (!activeProbe) return;
    controller.setProbe(activeProbe.id, activeProbe.polarity, target);
    setActiveProbe(null);
  };
  const [result, setResult] = useState<DCResult | TransientResult | null>(null);
  const [selectedTime, setSelectedTime] = useState<number | null>(null);
  const [sourceId, setSourceId] = useState('models');
  const [requestedTab, setRequestedTab] = useState<{ id: string; serial: number } | null>(null);
  const openTab = (id: string) => setRequestedTab(old => ({ id, serial: (old?.serial ?? 0) + 1 }));
  useEffect(() => setSelectedTime(null), [result]);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [runtimeError, setRuntimeError] = useState('');
  const abort = useRef<AbortController | null>(null), job = useRef(0), runningIdentity = useRef('');
  const identity = document.id + '|' + electricalKey(document);
  useEffect(() => { if (runningIdentity.current !== identity) abort.current?.abort(); }, [identity]);
  useEffect(() => () => { job.current++; abort.current?.abort(); }, []);
  const stale = result !== null && (result.documentId !== document.id || result.simulationRevision !== electricalKey(document));
  const transient = document.analysisSettings.type === 'transient';
  const transientResult = result && 'analysis' in result ? result as TransientResult : null;
  const dcResult = result && !('analysis' in result) ? result as DCResult : null;
  const simulationStatus = running ? 'Transient analiz çalışıyor' : runtimeError ? 'Simülasyon hatası' : stale ? 'Sonuçlar geçersiz · yeniden hesaplayın' : !result ? `${transient ? 'Transient' : 'DC'} çözümü bekleniyor` : result.status === 'cancelled' ? 'Transient analiz durduruldu' : `${transient ? 'Transient' : 'DC'} çözümü ${result.status === 'success' ? 'tamamlandı' : 'başarısız'}`;
  const exportStale = stale || running || !!runtimeError;
  const run = async () => {
    abort.current?.abort();
    const id = ++job.current, snapshot = structuredClone(document);
    runningIdentity.current = identity;
    setRuntimeError('');
    if (snapshot.analysisSettings.type === 'dc') { setResult(simulateDC(snapshot)); return; }
    const controller = new AbortController(); abort.current = controller;
    setRunning(true); setResult(null); setProgress('Başlangıç koşulları hesaplanıyor');
    try {
      const value = await simulateTransientAsync(snapshot, undefined, { signal: controller.signal, onProgress: (steps, time) => { if (id === job.current) setProgress(`${steps} kabul adımı · t=${Number(time.toPrecision(6))} s`); } });
      if (id === job.current) setResult(value);
    } catch (error) { if (id === job.current) setRuntimeError(error instanceof Error ? error.message : 'Beklenmeyen simülasyon hatası'); }
    finally { if (id === job.current) { setRunning(false); abort.current = null; } }
  };

  const say = (text: string, error = false) => setNotice({ text, error });
  const saveNamed = (name: string, asNew: boolean) => {
    const file = persistence.save(name, asNew);
    if (document.title !== file.document.title) controller.setTitle(file.document.title);
    setDialog(null);
    say(`“${file.circuit.name}” bu tarayıcıya kaydedildi.`);
  };
  const save = () => { if (!persistence.savedId) { setDialog('saveAs'); return; } try { saveNamed(document.title, false); } catch (error) { say(error instanceof Error ? error.message : 'Kayıt başarısız.', true); } };
  const download = async (content: Blob, name: string) => { const { downloadBlob } = await import('./export/schematic'); downloadBlob(content, name); };
  const exportJson = async () => {
    try {
      const file = persistence.exportFile();
      await download(new Blob([serializeCircuitFile(file)], { type: 'application/json' }), `${fileBaseName(document.title)}${FILE_EXTENSION}`);
      say(`Devre ${fileBaseName(document.title)}${FILE_EXTENSION} olarak indirildi.`);
    } catch (error) { say(error instanceof Error ? error.message : 'JSON dışa aktarılamadı.', true); }
  };
  const importJson = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_FILE_BYTES) throw new CircuitFileError(`Dosya çok büyük (${(file.size / 1e6).toFixed(1)} MB). En fazla ${(MAX_FILE_BYTES / 1e6).toFixed(0)} MB.`);
      const parsed = parseCircuitFile(await readText(file));
      guard(() => { openFile(parsed, null); say(`“${parsed.circuit.name}” içe aktarıldı. Sonuçlar dosyada saklanmaz; Başlat ile yeniden hesaplayın.`); }, 'İçe aktarmadan önce', 'Kaydetmeden içe aktar');
    } catch (error) { say(`İçe aktarılamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'} Mevcut devreniz değişmedi.`, true); }
  };
  const exportSchematic = async (choice: SchematicChoice) => {
    const { buildSchematicSvg, svgToPngBlob, downloadBlob } = await import('./export/schematic');
    if (!document.components.length) throw new Error('Dışa aktarılacak komponent yok.');
    const built = buildSchematicSvg(document, { background: choice.background, probes: choice.probes });
    const base = `${fileBaseName(document.title)}-sema`;
    if (choice.format === 'svg') downloadBlob(new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`);
    else downloadBlob(await svgToPngBlob(built.svg, built.width, built.height, 2), `${base}.png`);
  };
  const exportScope = async (choice: ScopeChoice) => {
    const base = `${fileBaseName(document.title)}-osiloskop`;
    const { downloadBlob, svgToPngBlob } = await import('./export/schematic');
    if (choice.format === 'csv') { downloadBlob(new Blob([buildScopeCsv(document, result, exportStale)], { type: 'text/csv;charset=utf-8' }), `${base}.csv`); return; }
    const range = choice.range === 'view' && scopeView.current.start !== null && scopeView.current.span !== null ? { start: scopeView.current.start, span: scopeView.current.span } : {};
    const chart = buildScopeSvg(document, result, exportStale, range);
    if (choice.format === 'svg') downloadBlob(new Blob([chart.svg], { type: 'image/svg+xml;charset=utf-8' }), `${base}.svg`);
    else downloadBlob(await svgToPngBlob(chart.svg, chart.width, chart.height, 2), `${base}.png`);
  };
  const scopeIssue = dialog !== 'export-scope' ? null : (() => { try { scopeExportData(document, result, exportStale); return null; } catch (error) { return error instanceof Error ? error.message : 'Geçerli sonuç yok.'; } })();

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 's') { event.preventDefault(); if (event.shiftKey) setDialog('saveAs'); else save(); }
      else if (key === 'o' && !event.shiftKey) { event.preventDefault(); setDialog('saved'); }
      else if (key === 'o' && event.shiftKey) { event.preventDefault(); importInput.current?.click(); }
      else if (key === 'e' && event.shiftKey) { event.preventDefault(); void exportJson(); }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });

  const item = (label: string, onClick: () => void, close: () => void, shortcut?: string, disabled = false) => <button role="menuitem" disabled={disabled} onClick={() => { close(); onClick(); }}><span>{label}</span>{shortcut && <span className="cm-menu-shortcut">{shortcut}</span>}</button>;
  const persistStatus = persistence.status.text ? <span className={`cm-persist-status ${persistence.status.kind === 'error' ? 'is-error' : ''}`} role={persistence.status.kind === 'error' ? 'alert' : undefined} data-testid="autosave-status"> · {persistence.status.text}</span> : null;

  return <>
    <Shell documentTitle={document.title} onNew={() => { if (document.components.length) setLibraryCategory('Tümü'); else newCircuit(); }} onLibraryOpen={category => setLibraryCategory(category ?? 'Tümü')}
      requestedTab={requestedTab}
      onSave={save} saveTitle={persistence.savedId ? 'Kaydet (Ctrl+S)' : 'Kaydet — ad verin (Ctrl+S)'} documentDirty={persistence.dirty} persistenceStatus={persistStatus}
      fileMenu={close => <>
        <div className="cm-menu-divider" /><p className="cm-menu-label">DOSYA</p>
        {item('Yeni devre', () => guard(newCircuit), close)}
        {item('Devreyi aç / Kayıtlı devreler', () => setDialog('saved'), close, 'Ctrl+O')}
        {item('Kaydet', save, close, 'Ctrl+S')}
        {item('Farklı kaydet', () => setDialog('saveAs'), close, 'Ctrl+Shift+S')}
        {item('JSON içe aktar', () => importInput.current?.click(), close, 'Ctrl+Shift+O')}
        {item('JSON dışa aktar', () => { void exportJson(); }, close, 'Ctrl+Shift+E')}
        {item('Paylaş (JSON dosyası)', () => setDialog('share'), close)}
        <div className="cm-menu-divider" /><p className="cm-menu-label">DIŞA AKTAR</p>
        {item('Devre şemasını indir (PNG/SVG)', () => setDialog('export-schematic'), close, undefined, !document.components.length)}
        {item('Osiloskop grafiğini indir (PNG/SVG)', () => setDialog('export-scope'), close)}
        {item('CSV sonuçlarını indir', () => setDialog('export-scope'), close)}
        {item('Akademik rapor oluştur', () => setDialog('report'), close, undefined, !document.components.length)}
      </>}
      status={`${document.components.length} komponent · ${document.wires.length} kablo · ${simulationStatus}`}
      simulationStatus={simulationStatus} onRun={() => { void run(); }} onStop={() => abort.current?.abort()} running={running} runDisabled={document.components.length === 0}
      scope={active => <Oscilloscope key={document.id} initialTimeDiv={scopePreset?.documentId === document.id ? scopePreset.timeDiv : undefined} active={active} document={document} result={result} stale={stale || running || !!runtimeError} onAdd={controller.addChannel} onRemove={controller.removeChannel} onUpdate={controller.updateChannel} onUpdateMany={controller.updateChannels} onPickProbe={(id, polarity) => setActiveProbe({ id, polarity })} activeProbe={activeProbe} onTimeInspect={time => { setSelectedTime(time); openTab('math'); }}
        onViewChange={view => { const changed = view.timeDiv !== scopeView.current.timeDiv; scopeView.current = { timeDiv: view.timeDiv, start: view.start, span: view.span }; if (changed) persistence.viewChanged(); }} />}
      measurements={runtimeError ? <div className="cm-dc-results" role="alert">{runtimeError}</div> : transient ? <TransientMeasurements result={transientResult} stale={stale} running={running} progress={progress} /> : <DCMeasurements result={dcResult} stale={stale} />}
      mathematics={<Suspense fallback={<p>Matematik paneli yükleniyor…</p>}><MathematicsPanel document={document} result={result} stale={stale || running || !!runtimeError} selectedTime={selectedTime} onTimeChange={setSelectedTime} onOpenCode={id => { setSourceId(id); openTab('code'); }} /></Suspense>}
      code={<Suspense fallback={<p>Kaynak kodu yükleniyor…</p>}><CodePanel document={document} result={result} stale={stale || running || !!runtimeError} selectedTime={selectedTime} sourceId={sourceId} onSourceChange={setSourceId} onOpenMath={() => openTab('math')} /></Suspense>}
      library={<ComponentLibrary onAdd={kind => controller.addComponent(kind, { x: 240 + (document.components.length % 4) * 120, y: 160 + (Math.floor(document.components.length / 4) % 4) * 100 })} />}
      toolbar={<>
        <button className="cm-button cm-icon-button" aria-label="Geri al" title="Geri al (Ctrl+Z)" disabled={!controller.canUndo} onClick={controller.undo}><Icon name="undo" size={16} /></button>
        <button className="cm-button cm-icon-button" aria-label="İleri al" title="İleri al (Ctrl+Y)" disabled={!controller.canRedo} onClick={controller.redo}><Icon name="redo" size={16} /></button>
        <button className="cm-button" aria-label="Devre verisini incele" title="JSON ve topoloji netlisti" onClick={() => setInspector('document')}><Icon name="code" size={15} /><span>Veri</span></button>
        <button className="cm-button" aria-label="Analiz ayarlarını aç" onClick={() => setAnalysisOpen(true)}><Icon name="settings" size={15} /><span>{transient ? 'Transient' : 'DC'}</span></button>
      </>}>
      <CircuitEditor key={document.id} controller={controller} activeProbe={activeProbe} onConnectProbe={connectProbe} onPickProbe={(id, polarity) => setActiveProbe({ id, polarity })} onCancelProbe={() => setActiveProbe(null)}
        initialViewport={editorPreset?.documentId === document.id ? editorPreset.viewport : null} onViewportChange={viewport => { editorView.current = viewport; }} />
    </Shell>
    <input ref={importInput} type="file" accept=".json,application/json" hidden aria-label="CircuitMath JSON dosyası seç" data-testid="import-input" onChange={event => { void importJson(event.currentTarget); }} />
    {notice && <div className={`cm-app-notice ${notice.error ? 'is-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.text}<button className="cm-button" aria-label="Bildirimi kapat" onClick={() => setNotice(null)}>×</button></div>}
    {libraryCategory !== null && <CircuitLibrary initialCategory={libraryCategory} hasWork={document.components.length > 0} onOpen={openTemplate} onClose={() => setLibraryCategory(null)} onNew={() => { newCircuit(); }} />}
    {analysisOpen && <AnalysisSettings settings={document.analysisSettings} onApply={controller.updateAnalysisSettings} onClose={() => setAnalysisOpen(false)} />}
    {dialog === 'saved' && persistence.repository && <SavedCircuitsDialog repository={persistence.repository} currentId={persistence.savedId} onClose={() => setDialog(null)}
      onOpen={id => { try { const file = persistence.repository!.load(id); guard(() => { openFile(file, id); say(`“${file.circuit.name}” açıldı.`); }, 'Başka devre açmadan önce', 'Kaydetmeden aç'); } catch (error) { say(error instanceof Error ? error.message : 'Devre açılamadı.', true); } }}
      onNew={() => guard(newCircuit)} onRenamed={summary => { if (summary.id === persistence.savedId) { controller.setTitle(summary.name); const saved = persistence.repository!.load(summary.id); persistence.opened(saved.document, summary.id, { createdAt: saved.circuit.createdAt }); } }} onDeleted={id => { if (id === persistence.savedId) persistence.opened(null, null); }} />}
    {dialog === 'saved' && !persistence.repository && <ConfirmDialog title="Yerel kayıt kullanılamıyor" text={<p>Bu tarayıcıda depolama erişimi yok. Devreyi JSON olarak dışa aktarabilirsiniz.</p>} confirmLabel="JSON dışa aktar" onCancel={() => setDialog(null)} onConfirm={() => { setDialog(null); void exportJson(); }} />}
    {dialog === 'saveAs' && <NameDialog title="Farklı kaydet" initial={document.title} confirmLabel="Kaydet" note={<p>{STORAGE_NOTE}</p>} onCancel={() => setDialog(null)} onSubmit={name => saveNamed(name, true)} />}
    {(dialog === 'export-schematic' || dialog === 'export-scope') && <ExportDialog initial={dialog === 'export-schematic' ? 'schematic' : 'scope'} scopeIssue={scopeIssue} onSchematic={exportSchematic} onScope={exportScope} onClose={() => setDialog(null)} />}
    {dialog === 'share' && <ConfirmDialog title="Devreyi paylaş" confirmLabel="JSON dosyasını indir" onCancel={() => setDialog(null)} onConfirm={() => { setDialog(null); void exportJson(); }} text={<><p>CircuitMath sunucu veya hesap kullanmaz; paylaşım dosya ile yapılır. İndirilen <code>{FILE_EXTENSION}</code> dosyasını e-posta, ders platformu veya bulut sürücüsüyle gönderin. Alıcı “JSON içe aktar” ile açar ve devreyi kendi tarayıcısında yeniden çözer.</p><p>Bağlantı (URL) ile paylaşım bu sürümde yoktur: devre verisi adres çubuğunda, tarayıcı geçmişinde ve sunucu kayıtlarında görünebilir ve büyük devrelerde URL sınırları aşılır.</p></>} />}
    {dialog === 'report' && <Suspense fallback={null}><AcademicReport document={document} result={result} stale={exportStale} selectedTime={selectedTime} scopeView={{ start: scopeView.current.start, span: scopeView.current.span }} onClose={() => setDialog(null)} /></Suspense>}
    {pending && <ConfirmDialog title={pending.title} confirmLabel={pending.confirmLabel} onCancel={() => setPending(null)} onConfirm={() => { const action = pending.action; setPending(null); action(); }}
      text={<p>Açık devrede kaydedilmemiş değişiklikler var. Devam ederseniz bu değişiklikler kayıtlı devreye yazılmaz (otomatik kayıt yeni çalışma alanıyla değiştirilir). Önce kaydetmek için Vazgeç'i seçip Ctrl+S kullanın.</p>} />}
    {inspector && <div className="cm-inspector-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setInspector(null); }}>
      <section className="cm-inspector" role="dialog" aria-modal="true" aria-label="Devre verisi" onKeyDown={event => { if (event.key === 'Escape') setInspector(null); }}>
        <header><h2>Devre verisi</h2><button autoFocus className="cm-button" aria-label="Devre verisini kapat" onClick={() => setInspector(null)}>Kapat</button></header>
        <nav aria-label="Veri biçimi"><button className="cm-button" aria-pressed={inspector === 'document'} onClick={() => setInspector('document')}>Devre JSON</button><button className="cm-button" aria-pressed={inspector === 'netlist'} onClick={() => setInspector('netlist')}>Topoloji netlisti</button></nav>
        <p>Devre verisi ve elektriksel bağlantılar. Bu pencere salt okunurdur; Başlat düğmesi seçili analizi hesaplar.</p>
        <pre tabIndex={0} aria-label={inspector === 'document' ? 'Devre JSON içeriği' : 'Netlist içeriği'}>{inspector === 'document' ? serializeDocument(document) : JSON.stringify(compileNetlist(document), null, 2)}</pre>
      </section>
    </div>}
  </>;
}
