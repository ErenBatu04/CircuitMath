import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { CircuitDocument } from '../domain/types';
import type { DCResult, TransientResult } from '../engine';
import { CATALOG, formatParameter, getDefinition } from '../domain/catalog';
import { electricalKey } from '../domain/document';
import { buildExplanation } from '../explanation/model';
import type { Explanation, ExplanationEquation } from '../explanation/types';
import { SOURCES, type SourceEntry } from '../explanation/sources';
import { buildSchematicSvg } from '../export/schematic';
import { buildScopeSvg, scopeMeasurements, si } from '../export/scope';
import { Formula } from '../ui/MathematicsPanel';
import './report.css';

/**
 * Printable academic report. Every number, equation, matrix and code listing
 * is read from the same objects the Matematik, Kod and Osiloskop panels use:
 * buildExplanation(result), SOURCES (?raw imports of the executed modules)
 * and createSignals/measure. Nothing here is a template-specific text.
 */
export const REPORT_SECTIONS = [
  { id: 'title', label: 'Devre adı', needsResult: false },
  { id: 'schematic', label: 'Devre şeması', needsResult: false },
  { id: 'components', label: 'Komponentler ve değerleri', needsResult: false },
  { id: 'analysis', label: 'Analiz türü ve parametreleri', needsResult: false },
  { id: 'kirchhoff', label: 'Kirchhoff denklemleri', needsResult: true },
  { id: 'componentEquations', label: 'Komponent denklemleri', needsResult: true },
  { id: 'mna', label: 'MNA matrisi ve çözüm vektörü', needsResult: true },
  { id: 'dae', label: 'Diferansiyel denklemler / DAE', needsResult: true },
  { id: 'numerical', label: 'Sayısal çözüm yöntemi', needsResult: true },
  { id: 'analytic', label: 'Analitik çözüm', needsResult: true },
  { id: 'comparison', label: 'Analitik–sayısal karşılaştırma', needsResult: true },
  { id: 'scope', label: 'Osiloskop grafikleri', needsResult: true },
  { id: 'measurements', label: 'Otomatik ölçümler', needsResult: true },
  { id: 'limitations', label: 'Model varsayımları ve sınırlamaları', needsResult: true },
  { id: 'code', label: 'Gerçek algoritma kodları', needsResult: true },
] as const;
export type ReportSectionId = typeof REPORT_SECTIONS[number]['id'];
export interface ReportOptions { sections: Record<ReportSectionId, boolean>; matrixLimit: number; codeLines: number; numeric: boolean; probes: boolean }
export const defaultReportOptions = (): ReportOptions => ({ sections: Object.fromEntries(REPORT_SECTIONS.map(s => [s.id, s.id !== 'code'])) as Record<ReportSectionId, boolean>, matrixLimit: 12, codeLines: 60, numeric: false, probes: true });

export interface AcademicReportProps {
  document: CircuitDocument; result: DCResult | TransientResult | null; stale: boolean; selectedTime: number | null;
  scopeView?: { start: number | null; span: number | null };
  onClose: () => void; initialOptions?: ReportOptions;
}

const n = (v: number | null | undefined) => v == null || !Number.isFinite(v) ? '—' : String(Number(v.toPrecision(8)));
const kindLabel = (kind: string) => CATALOG.find(d => d.kind === kind)?.label ?? kind;

/** Source listings referenced by the equations actually shown, deduplicated by file. */
export function reportSources(explanation: Explanation): SourceEntry[] {
  const ids = new Set<string>(['netlist', 'assembly', 'linear', explanation.analysis === 'transient' ? 'transient' : 'dc']);
  const all: ExplanationEquation[] = [...explanation.kcl, ...explanation.kvl, ...explanation.components.map(c => c.equation), ...explanation.daeEquations, ...explanation.checks];
  all.forEach(eq => ids.add(eq.sourceId));
  if (explanation.matrix?.iterations.length) ids.add('nonlinear');
  const seen = new Set<string>();
  return SOURCES.filter(s => ids.has(s.id)).filter(s => !seen.has(s.path) && !!seen.add(s.path));
}

/** MathML does not line-wrap; long machine-generated expressions are printed as wrapped text so nothing is clipped on A4. */
function ReportFormula({ expression }: { expression: string }) {
  return expression.length > 70 ? <p className="cm-report-eq-text" aria-label={expression}>{expression}</p> : <Formula expression={expression} />;
}
function Section({ id, number, title, children }: { id: string; number: number; title: string; children: ReactNode }) {
  return <section className="cm-report-section" data-section={id}><h2>{number}. {title}</h2>{children}</section>;
}
function MatrixTable({ label, values, rowLabels, colLabels, limit }: { label: string; values: number[][]; rowLabels?: string[]; colLabels?: string[]; limit: number }) {
  const rows = values.slice(0, limit), cols = Math.min(values[0]?.length ?? 0, limit);
  return <figure className="cm-report-matrix"><table aria-label={label}><thead><tr><th>{label}</th>{Array.from({ length: cols }, (_, j) => <th key={j}>{colLabels?.[j] ?? j + 1}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={i}><th>{rowLabels?.[i] ?? i + 1}</th>{row.slice(0, cols).map((v, j) => <td key={j}>{n(v)}</td>)}</tr>)}</tbody></table>
    {(values.length > limit || (values[0]?.length ?? 0) > limit) && <figcaption>{values.length} × {values[0]?.length ?? 0} matrisin ilk {rows.length} × {cols} bloğu gösterildi (rapor seçeneklerinden artırılabilir).</figcaption>}</figure>;
}

export function ReportBody({ document: circuit, result, stale, selectedTime, scopeView, options }: Omit<AcademicReportProps, 'onClose' | 'initialOptions'> & { options: ReportOptions }) {
  const valid = !stale && !!result && result.status === 'success' && result.documentId === circuit.id && result.simulationRevision === electricalKey(circuit);
  const explanation = useMemo(() => valid ? buildExplanation(circuit, result, selectedTime ?? undefined) : null, [valid, circuit, result, selectedTime]);
  const schematic = useMemo(() => buildSchematicSvg(circuit, { background: 'white', probes: options.probes }), [circuit, options.probes]);
  const scope = useMemo(() => { try { return valid ? buildScopeSvg(circuit, result, stale, { start: scopeView?.start ?? undefined, span: scopeView?.span ?? undefined }) : null; } catch (error) { return error instanceof Error ? error.message : null; } }, [valid, circuit, result, stale, scopeView]);
  const measurements = useMemo(() => { try { return valid ? scopeMeasurements(circuit, result, stale) : null; } catch { return null; } }, [valid, circuit, result, stale]);
  const on = options.sections;
  let number = 0;
  const next = () => ++number;
  const eq = (e: ExplanationEquation) => <div className="cm-report-equation" key={e.id}><strong>{e.label}</strong><ReportFormula expression={options.numeric ? e.numeric : e.symbolic} />{e.residual != null && <small>Artık: {n(e.residual)} {e.unit}</small>}</div>;
  const unknownNames = explanation?.matrix?.unknowns.map(u => u.name);
  const settings = circuit.analysisSettings;
  const missing = <p className="cm-report-missing">Geçerli ve güncel simülasyon sonucu yok; bu bölüm üretilmedi. Devreyi Başlat ile çözüp raporu yeniden açın.</p>;
  return <article className="cm-report-page" lang="tr">
    {on.title && <header className="cm-report-header"><p className="cm-report-kicker">CircuitMath · Devre analiz raporu</p><h1>{circuit.title}</h1><p>Oluşturma: {new Date().toLocaleString('tr-TR')} · Analiz: {settings.type === 'dc' ? 'DC çalışma noktası' : 'Transient'} · {circuit.components.length} komponent, {circuit.wires.length} kablo</p>{!valid && <p className="cm-report-missing">Uyarı: geçerli simülasyon sonucu yok; matematiksel bölümler rapora eklenmedi.</p>}</header>}
    {on.schematic && <Section id="schematic" number={next()} title="Devre şeması"><figure className="cm-report-figure" dangerouslySetInnerHTML={{ __html: schematic.svg }} /></Section>}
    {on.components && <Section id="components" number={next()} title="Kullanılan komponentler ve değerleri"><table><thead><tr><th>Etiket</th><th>Tür</th><th>Parametreler</th><th>Model</th></tr></thead><tbody>{circuit.components.map(c => { const d = getDefinition(c.kind); return <tr key={c.id}><td>{c.label}</td><td>{d.label}</td><td>{d.parameters.filter(p => c.parameters[p.key] !== undefined).map(p => `${p.label} = ${formatParameter(c.parameters[p.key], p)}`).join('; ') || '—'}</td><td>{c.modelId} v{c.modelVersion}</td></tr>; })}</tbody></table></Section>}
    {on.analysis && <Section id="analysis" number={next()} title="Analiz türü ve simülasyon parametreleri">{settings.type === 'dc' ? <p>DC çalışma noktası; referans düğüm toprak. Bağımsız kaynaklar sabit, kondansatörler açık devre, bobinler kısa devre kabul edilir (genel MNA modeli).</p> : <table><tbody>
      <tr><th>Yöntem</th><td>{settings.method === 'trapezoidal' ? 'Trapez' : 'Backward Euler'}</td></tr><tr><th>Başlangıç / bitiş</th><td>{si(settings.startTime, 's')} … {si(settings.endTime, 's')}</td></tr><tr><th>Zaman adımı</th><td>{si(settings.timeStep, 's')}</td></tr>
      <tr><th>Başlangıç koşulu</th><td>{settings.initialization === 'operating-point' ? 'DC çalışma noktası' : 'Kullanıcı başlangıç koşulları (komponent parametreleri)'}</td></tr><tr><th>NR en fazla iterasyon</th><td>{settings.maxIterations}</td></tr>
      <tr><th>Toleranslar</th><td>|ΔV| ≤ {settings.absoluteVoltage} V · |ΔI| ≤ {settings.absoluteCurrent} A · bağıl {settings.relative}</td></tr></tbody></table>}
      {valid && result && 'analysis' in result && <p>Kabul edilen adım: {result.summary.acceptedSteps} · en fazla NR iterasyonu: {result.summary.maxIterations} · en büyük ölçekli artık: {n(result.summary.maxResidual)}</p>}
      {explanation?.analysis === 'transient' && <p>Matris ve denklemler t = {n(explanation.selectedTime)} s için saklanan çözüm izinden alınmıştır.</p>}</Section>}
    {on.kirchhoff && <Section id="kirchhoff" number={next()} title="Kirchhoff denklemleri">{explanation ? <><h3>KCL</h3>{explanation.kcl.map(eq)}<h3>KVL</h3>{explanation.kvl.length ? explanation.kvl.map(eq) : <p>Gösterilebilen bağımsız çevre yok.</p>}</> : missing}</Section>}
    {on.componentEquations && <Section id="componentEquations" number={next()} title="Komponent denklemleri">{explanation ? explanation.components.map(c => <div key={c.id} className="cm-report-component">{eq({ ...c.equation, label: `${c.label} · ${kindLabel(c.kind)}` })}<small>V = {n(c.voltage)} V · I = {n(c.current)} A · P = {n(c.power)} W{c.region ? ` · bölge: ${c.region}` : ''}</small></div>) : missing}</Section>}
    {on.mna && <Section id="mna" number={next()} title="MNA matrisi ve çözüm vektörü">{explanation?.matrix ? <><Formula expression="A x = b" /><p>{explanation.matrix.note}</p><MatrixTable label="A" values={explanation.matrix.A} rowLabels={unknownNames} colLabels={unknownNames} limit={options.matrixLimit} /><div className="cm-report-vectors"><MatrixTable label="b" values={explanation.matrix.b.map(v => [v])} rowLabels={unknownNames} limit={options.matrixLimit} /><MatrixTable label="x" values={explanation.matrix.x.map(v => [v])} rowLabels={unknownNames} limit={options.matrixLimit} /></div><p>Ölçekli artık: {n(explanation.matrix.residual)}</p></> : explanation ? <p>Seçili zaman için kaydedilmiş matris izi yok.</p> : missing}</Section>}
    {on.dae && <Section id="dae" number={next()} title="Diferansiyel denklemler / DAE sistemi">{explanation ? explanation.dae ? <><ReportFormula expression={explanation.dae.description} />{explanation.daeEquations.map(eq)}<MatrixTable label="E" values={explanation.dae.E} limit={options.matrixLimit} /><MatrixTable label="G" values={explanation.dae.G} limit={options.matrixLimit} />{explanation.analytic.scalarODE && <><h3>Doğrulanmış skaler denklem</h3><ReportFormula expression={explanation.analytic.scalarODE} /></>}</> : <p>DC çalışma noktası türev içermez; sistem cebirseldir.</p> : missing}</Section>}
    {on.numerical && <Section id="numerical" number={next()} title="Kullanılan sayısal çözüm yöntemi">{explanation ? <><ol>{explanation.numerical.map((item, i) => <li key={i}>{item}</li>)}</ol>{!!explanation.matrix?.iterations.length && <table><thead><tr><th>NR iterasyonu</th><th>F artığı</th><th>Güncelleme</th><th>Sönüm</th></tr></thead><tbody>{explanation.matrix.iterations.map(it => <tr key={it.iteration}><td>{it.iteration}</td><td>{n(it.residual)}</td><td>{n(it.update)}</td><td>{n(it.damping)}</td></tr>)}</tbody></table>}</> : missing}</Section>}
    {on.analytic && <Section id="analytic" number={next()} title="Analitik çözüm">{explanation ? <><p>{explanation.analytic.reason}</p>{explanation.analytic.supported && <>{explanation.analytic.equation && <ReportFormula expression={explanation.analytic.equation} />}<p>Referans: {explanation.analytic.kind} · hedef: {explanation.analytic.target}</p><table><tbody>{Object.entries(explanation.analytic.parameters ?? {}).map(([k, v]) => <tr key={k}><th>{k}</th><td>{String(v)}</td></tr>)}</tbody></table></>}</> : missing}</Section>}
    {on.comparison && <Section id="comparison" number={next()} title="Analitik ve sayısal sonuçların karşılaştırılması">{explanation ? explanation.analytic.supported ? <><p>Maksimum mutlak hata: {n(explanation.analytic.maxAbsoluteError)} {explanation.analytic.unit} · maksimum bağıl hata: {n(explanation.analytic.maxRelativeError)}</p><table><thead><tr><th>t (s)</th><th>Sayısal</th><th>Analitik</th><th>Mutlak hata</th><th>Bağıl hata</th></tr></thead><tbody>{sampleRows(explanation.analytic.points, 20).map((p, i) => <tr key={i}><td>{n(p.time)}</td><td>{n(p.numeric)}</td><td>{n(p.reference)}</td><td>{n(p.absoluteError)}</td><td>{n(p.relativeError)}</td></tr>)}</tbody></table>{explanation.analytic.points.length > 20 && <p>{explanation.analytic.points.length} karşılaştırma örneğinden eşit aralıklı 20 tanesi gösterildi.</p>}</> : <p>Bu topoloji için doğrulanmış analitik referans yok; karşılaştırma yapılmadı.</p> : missing}</Section>}
    {on.scope && <Section id="scope" number={next()} title="Osiloskop grafikleri">{typeof scope === 'object' && scope ? <figure className="cm-report-figure" dangerouslySetInnerHTML={{ __html: scope.svg }} /> : <p className="cm-report-missing">{typeof scope === 'string' ? scope : 'Geçerli osiloskop sonucu yok.'}</p>}</Section>}
    {on.measurements && <Section id="measurements" number={next()} title="Otomatik ölçüm sonuçları">{measurements ? <table><thead><tr><th>Kanal</th><th>Min</th><th>Max</th><th>Vpp</th><th>Ortalama</th><th>RMS</th><th>Frekans</th><th>Periyot</th></tr></thead><tbody>{measurements.map(({ channel, measurements: m }) => <tr key={channel.id}><th style={{ color: channel.color }}>{channel.name}</th><td>{m ? si(m.min, 'V') : '—'}</td><td>{m ? si(m.max, 'V') : '—'}</td><td>{m ? si(m.peakToPeak, 'V') : '—'}</td><td>{m ? si(m.mean, 'V') : '—'}</td><td>{m ? si(m.rms, 'V') : '—'}</td><td>{m?.frequency != null ? si(m.frequency, 'Hz') : '—'}</td><td>{m?.period != null ? si(m.period, 's') : '—'}</td></tr>)}</tbody></table> : <p className="cm-report-missing">Ölçüm için geçerli sonuç ve iki probu bağlı kanal gerekir.</p>}<p>Ölçümler grafik azaltmasından bağımsız, ham çözücü örnekleri üzerinde zaman ağırlıklı integrasyonla hesaplanır. RMS DC bileşeni içerir.</p></Section>}
    {on.limitations && <Section id="limitations" number={next()} title="Model varsayımları ve sınırlamaları">{explanation ? <><ul>{explanation.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul><table><thead><tr><th>Komponent</th><th>Model varsayımı</th></tr></thead><tbody>{explanation.components.map(c => <tr key={c.id}><td>{c.label}</td><td>{c.assumptions}</td></tr>)}</tbody></table></> : missing}</Section>}
    {on.code && <Section id="code" number={next()} title="İlgili gerçek algoritma kodları">{explanation ? reportSources(explanation).map(source => { const lines = source.code.split('\n'); const shown = options.codeLines > 0 ? lines.slice(0, options.codeLines) : lines; return <div key={source.path} className="cm-report-code"><h3>{source.title} · <code>{source.path}</code></h3><p>Parmak izi {source.fingerprint} · {lines.length} satır{shown.length < lines.length ? ` · ilk ${shown.length} satır gösterildi` : ''}</p><pre>{shown.join('\n')}</pre></div>; }) : missing}</Section>}
    <footer className="cm-report-footer">CircuitMath · genel MNA motoru · sonuçlar bu tarayıcıda hesaplandı. Kaydedilen devre dosyaları simülasyon sonucu içermez.</footer>
  </article>;
}
function sampleRows<T>(rows: T[], count: number): T[] {
  if (rows.length <= count) return rows;
  return Array.from({ length: count }, (_, i) => rows[Math.round(i * (rows.length - 1) / (count - 1))]);
}

export function AcademicReport({ onClose, initialOptions, ...props }: AcademicReportProps) {
  const [options, setOptions] = useState<ReportOptions>(() => initialOptions ?? defaultReportOptions());
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeButton.current?.focus();
    const after = () => document.documentElement.classList.remove('cm-printing-report');
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('afterprint', after); after(); };
  }, []);
  const print = () => { document.documentElement.classList.add('cm-printing-report'); window.print(); };
  const toggle = (id: ReportSectionId) => setOptions(o => ({ ...o, sections: { ...o.sections, [id]: !o.sections[id] } }));
  return createPortal(<div className="cm-report-backdrop">
    <section className="cm-report-shell" role="dialog" aria-modal="true" aria-label="Akademik rapor" onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') onClose(); }}>
      <aside className="cm-report-options" aria-label="Rapor seçenekleri">
        <h2>Akademik rapor</h2>
        <p>Rapor, Matematik, Kod ve Osiloskop panellerinin gerçek verilerinden üretilir. PDF için yazdırma penceresinde “PDF olarak kaydet”i seçin.</p>
        <div className="cm-report-actions"><button className="cm-button cm-run-button" onClick={print}>Yazdır / PDF kaydet</button><button ref={closeButton} className="cm-button" onClick={onClose}>Kapat</button></div>
        <fieldset><legend>Bölümler</legend>{REPORT_SECTIONS.map(s => <label key={s.id}><input type="checkbox" checked={options.sections[s.id]} onChange={() => toggle(s.id)} />{s.label}</label>)}</fieldset>
        <fieldset><legend>Çıktı</legend>
          <label>Matris bloğu <select aria-label="Matris bloğu boyutu" value={options.matrixLimit} onChange={e => setOptions(o => ({ ...o, matrixLimit: Number(e.target.value) }))}>{[6, 12, 24, 48].map(v => <option key={v} value={v}>{v} × {v}</option>)}</select></label>
          <label>Kod satırı <select aria-label="Kod satırı sınırı" value={options.codeLines} onChange={e => setOptions(o => ({ ...o, codeLines: Number(e.target.value) }))}><option value={40}>İlk 40</option><option value={60}>İlk 60</option><option value={200}>İlk 200</option><option value={0}>Tamamı</option></select></label>
          <label>Denklem <select aria-label="Denklem gösterimi" value={options.numeric ? 'n' : 's'} onChange={e => setOptions(o => ({ ...o, numeric: e.target.value === 'n' }))}><option value="s">Sembolik</option><option value="n">Sayısal</option></select></label>
          <label><input type="checkbox" checked={options.probes} onChange={e => setOptions(o => ({ ...o, probes: e.target.checked }))} />Şemada prob etiketleri</label>
        </fieldset>
      </aside>
      <div className="cm-report-preview"><ReportBody {...props} options={options} /></div>
    </section>
  </div>, document.body);
}
export default AcademicReport;
