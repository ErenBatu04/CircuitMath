import { createElement, useMemo, useState, type ReactNode } from 'react';
import type { CircuitDocument } from '../domain/types';
import type { DCResult, TransientResult } from '../engine';
import { buildExplanation } from '../explanation/model';
import type { ExplanationEquation, MatrixView, SourceId } from '../explanation/types';
import type { AlgebraicTrace, FailedAlgebraicTrace } from '../engine/transient-types';
import type { ComponentStamp } from '../engine/types';

export interface MathematicsPanelProps {
  document: CircuitDocument; result: DCResult | TransientResult | null; stale: boolean;
  selectedTime: number | null; onTimeChange: (time: number) => void; onOpenCode: (id: SourceId) => void;
}
const n = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? '—' : String(Number(value.toPrecision(8)));
// Array children are spread as positional arguments: MathML rows are static token lists, so React needs no keys for them.
const math = (tag: string, children: ReactNode, props: Record<string, unknown> = {}) => Array.isArray(children) ? createElement(tag, props, ...children) : createElement(tag, props, children);
const escapeTex = (text: string) => text.replace(/\\/g, '\\backslash ').replace(/[{}%$&#_]/g, char => `\\${char}`);
const tokens = (text: string) => text.match(/d(?:²)?(?:\([^)]*\)|[\p{L}_][\p{L}\p{N}_]*)\/dt(?:²)?|\d*\.?\d+(?:e[+-]?\d+)?|[\p{L}_][\p{L}\p{N}_]*|\s+|./giu) ?? [];
const derivative = (token: string) => /^d(²)?(\([^)]*\)|[\p{L}_][\p{L}\p{N}_]*)\/dt(²)?$/u.exec(token);
function mathTokens(expression: string): ReactNode[] {
  const output: ReactNode[] = [];
  tokens(expression).forEach((token, index) => {
    const diff = derivative(token);
    if (diff) {
      const d = (squared: boolean) => squared ? math('msup', [math('mi', 'd', { key: 'd' }), math('mn', '2', { key: 'two' })]) : math('mi', 'd');
      output.push(math('mfrac', [math('mrow', [d(Boolean(diff[1])), ...mathTokens(diff[2])], { key: 'num' }), math('mrow', [math('mi', 'd'), diff[3] ? math('msup', [math('mi', 't'), math('mn', '2')]) : math('mi', 't')], { key: 'den' })], { key: index }));
    } else if (token === '²' || token === '³') {
      const base = output.pop(); output.push(math('msup', [base ?? math('mi', '?'), math('mn', token === '²' ? '2' : '3')], { key: index }));
    } else if (/^\s+$/.test(token)) output.push(math('mspace', null, { key: index, width: '.2em' }));
    else if (/^\d|^\.\d/.test(token)) output.push(math('mn', token, { key: index }));
    else if (/^[\p{L}_]/u.test(token)) {
      const subscript = /^(.+?)_(.+)$/.exec(token) ?? /^([A-Za-z]+)(\d+)$/.exec(token);
      output.push(subscript ? math('msub', [math('mi', subscript[1], { key: 'base' }), math('mtext', subscript[2], { key: 'sub' })], { key: index }) : math(token.length > 5 ? 'mtext' : 'mi', token, { key: index, mathvariant: ['sin', 'cos', 'exp', 'max', 'min', 'sqrt'].includes(token) ? 'normal' : undefined }));
    } else output.push(math('mo', token, { key: index }));
  });
  return output;
}
function latexText(expression: string): string {
  const symbols: Record<string, string> = { '·': '\\cdot ', '×': '\\times ', 'Σ': '\\sum ', 'Δ': '\\Delta ', 'τ': '\\tau ', 'α': '\\alpha ', 'ω': '\\omega ', '≤': '\\le ', '≥': '\\ge ', '−': '-', '→': '\\to ', '∞': '\\infty ', '²': '^2', '³': '^3' };
  return tokens(expression).map(token => {
    const diff = derivative(token);
    if (diff) return `\\frac{d${diff[1] ? '^2' : ''}${latexText(diff[2])}}{dt${diff[3] ? '^2' : ''}}`;
    if (symbols[token]) return symbols[token];
    if (/^[\p{L}_]/u.test(token)) {
      const subscript = /^(.+?)_(.+)$/.exec(token) ?? /^([A-Za-z]+)(\d+)$/.exec(token);
      if (subscript) return `${escapeTex(subscript[1])}_{\\mathrm{${escapeTex(subscript[2])}}}`;
      if (['sin', 'cos', 'exp', 'max', 'min', 'sqrt'].includes(token)) return `\\operatorname{${token}}`;
      return token.length > 5 ? `\\mathrm{${escapeTex(token)}}` : escapeTex(token);
    }
    return escapeTex(token);
  }).join('');
}

export function Formula({ expression }: { expression: string }) {
  return <div className="cm-equation" tabIndex={0}>{math('math', math('mrow', mathTokens(expression)), { display: 'block', 'aria-label': expression })}</div>;
}
function Section({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  const [expanded, setExpanded] = useState(open);
  return <details className="cm-academic-section" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}><summary>{title}</summary>{expanded && <div className="cm-academic-section-body">{children}</div>}</details>;
}
function CopyButton({ text, label, onStatus }: { text: string; label: string; onStatus: (value: string) => void }) {
  return <button className="cm-button" onClick={() => { if (!navigator.clipboard?.writeText) { onStatus('Kopyalama kullanılamıyor; metni seçip kopyalayabilirsiniz.'); return; } void navigator.clipboard.writeText(text).then(() => onStatus('Kopyalandı.'), () => onStatus('Kopyalanamadı; metni seçip kopyalayabilirsiniz.')); }}>{label}</button>;
}
function Equation({ equation, numeric, onOpenCode, onStatus }: { equation: ExplanationEquation; numeric: boolean; onOpenCode: (id: SourceId) => void; onStatus: (value: string) => void }) {
  const text = numeric ? equation.numeric : equation.symbolic;
  return <article className="cm-academic-equation" id={`equation-${equation.id}`}><strong>{equation.label}</strong><Formula expression={text} />
    <div className="cm-academic-actions"><span>Birim: {equation.unit}</span>{equation.residual != null && <span>Artık: {n(equation.residual)} {equation.unit}</span>}<CopyButton text={text} label="Denklemi kopyala" onStatus={onStatus} /><CopyButton text={latexText(text)} label="LaTeX kopyala" onStatus={onStatus} /><button className="cm-button" onClick={() => onOpenCode(equation.sourceId)}>{equation.label} kodunu aç</button></div>{equation.note && <p>{equation.note}</p>}</article>;
}

/** The window is bounded; the source arrays and their ordering remain unchanged. */
function Matrix({ title, values, rowStart, colStart, symbolic, stamps, labels = {}, onStatus }: { title: string; values: number[][]; rowStart: number; colStart: number; symbolic?: boolean; stamps?: MatrixView['stamps']; labels?: Record<string, string>; onStatus: (value: string) => void }) {
  const rows = values.slice(rowStart, rowStart + 16), columns = values[0]?.length ?? 0;
  const displayed = rows.map((row, i) => row.slice(colStart, colStart + 16).map((value, j) => {
    if (!symbolic || !stamps) return n(value);
    const contributors = stamps.filter(stamp => stamp.matrix.some(entry => entry.row === rowStart + i && entry.column === colStart + j));
    return contributors.length ? contributors.map(stamp => `A[${labels[stamp.componentId] ?? stamp.componentId}](${rowStart + i + 1},${colStart + j + 1})`).join(' + ') : '0';
  }));
  const latex = `\\begin{bmatrix}${rows.map(row => row.slice(colStart, colStart + 16).map(value => String(value)).join(' & ')).join(' \\\\ ')}\\end{bmatrix}`;
  return <div className="cm-academic-matrix"><h4>{title} · {values.length} × {columns}</h4><p>Satırlar {rows.length ? rowStart + 1 : 0}–{rowStart + rows.length}; sütunlar {columns ? colStart + 1 : 0}–{Math.min(columns, colStart + 16)}. Görünmeyen satır/sütunlar sayfalama ile incelenir.</p>
    <div className="cm-matrix" role="region" aria-label={`${title} matris görünümü`} tabIndex={0}>{math('math', math('mrow', [math('mo', '[', { key: 'left' }), math('mtable', displayed.map((row, i) => math('mtr', row.map((cell, j) => {
      const contributors = symbolic && stamps ? stamps.filter(stamp => stamp.matrix.some(entry => entry.row === rowStart + i && entry.column === colStart + j)) : [];
      const content = contributors.length ? math('mrow', contributors.flatMap((stamp, index) => [...(index ? [math('mo', '+', { key: `plus${index}` })] : []), math('msubsup', [math('mi', 'A', { key: 'a' }), math('mtext', `${rowStart + i + 1},${colStart + j + 1}`, { key: 'rc' }), math('mtext', labels[stamp.componentId] ?? stamp.componentId, { key: 'component' })], { key: index })])) : math('mn', cell);
      return math('mtd', content, { key: j });
    }), { key: i }))), math('mo', ']', { key: 'right' })]), { display: 'block' })}</div>
    <CopyButton text={latex} label={`${title} görünür bloğu LaTeX kopyala`} onStatus={onStatus} />{symbolic && <p>A'nın üst indisi katkıyı veren komponenti, alt indeksleri satır ve sütunu belirtir. Bu gösterim kaydedilmiş damgaların sembolik toplamıdır; genel bilgisayarlı cebir çözümü değildir. Sayısal değeri damga tablosunda inceleyin.</p>}</div>;
}

function PagedMatrix({ title, values, onStatus }: { title: string; values: number[][]; onStatus: (value: string) => void }) {
  const [row, setRow] = useState(0), [col, setCol] = useState(0);
  const rowStart = Math.min(row, Math.max(0, values.length - 1)), colStart = Math.min(col, Math.max(0, (values[0]?.length ?? 1) - 1));
  return <><div className="cm-academic-actions"><label>{title} satır başlangıcı <input type="number" aria-label={`${title} satır başlangıcı`} min="1" max={values.length} value={rowStart + 1} onChange={e => { const next = Number(e.target.value); if (Number.isInteger(next) && next > 0) setRow(next - 1); }} /></label><label>{title} sütun başlangıcı <input type="number" aria-label={`${title} sütun başlangıcı`} min="1" max={values[0]?.length ?? 1} value={colStart + 1} onChange={e => { const next = Number(e.target.value); if (Number.isInteger(next) && next > 0) setCol(next - 1); }} /></label></div><Matrix title={title} values={values} rowStart={rowStart} colStart={colStart} onStatus={onStatus} /></>;
}

function MatrixInspection({ matrix, numeric, onStatus, labels }: { matrix: MatrixView; numeric: boolean; onStatus: (value: string) => void; labels: Record<string, string> }) {
  const [row, setRow] = useState(0), [col, setCol] = useState(0), [componentId, setComponentId] = useState('');
  const rowStart = Math.min(row, Math.max(0, matrix.A.length - 1)), colStart = Math.min(col, Math.max(0, (matrix.A[0]?.length ?? 1) - 1));
  const stamps = componentId ? matrix.stamps.filter(stamp => stamp.componentId === componentId) : [];
  return <><p>{matrix.note}</p><div className="cm-academic-actions"><label>Matris satır başlangıcı <input type="number" aria-label="Matris satır başlangıcı" min="1" max={matrix.A.length} value={rowStart + 1} onChange={e => { const value = Number(e.target.value); if (Number.isInteger(value) && value > 0) setRow(value - 1); }} /></label><label>Matris sütun başlangıcı <input type="number" aria-label="Matris sütun başlangıcı" min="1" max={matrix.A.length} value={colStart + 1} onChange={e => { const value = Number(e.target.value); if (Number.isInteger(value) && value > 0) setCol(value - 1); }} /></label></div>
    <Formula expression="A x = b" /><Matrix title="A" values={matrix.A} rowStart={rowStart} colStart={colStart} symbolic={!numeric} stamps={matrix.stamps} labels={labels} onStatus={onStatus} />
    <div className="cm-academic-grid"><Matrix title="b" values={matrix.b.map(v => [v])} rowStart={rowStart} colStart={0} onStatus={onStatus} /><Matrix title="x" values={matrix.x.map(v => [v])} rowStart={rowStart} colStart={0} onStatus={onStatus} /></div>
    {matrix.residualVector && <><p>A·linearSolution−b: kaydedilmiş matris/vektörden türetilmiş doğrusal artık; fiziksel F vektörü değildir.</p><Matrix title="Doğrusal artık vektörü" values={matrix.residualVector.map(value => [value])} rowStart={rowStart} colStart={0} onStatus={onStatus} /></>}<table aria-label="MNA bilinmeyenleri ve satır birimleri"><thead><tr><th>İndeks</th><th>Bilinmeyen / sütun</th><th>Birim</th><th>Satır birimi</th><th>x</th><th>Doğrusal solve vektörü</th><th>Doğrusallaştırma noktası</th></tr></thead><tbody>{matrix.unknowns.slice(rowStart, rowStart + 16).map(u => <tr key={u.index}><td>{u.index + 1}</td><td>{u.name}</td><td>{u.unit}</td><td>{matrix.rowUnits[u.index]}</td><td>{n(matrix.x[u.index])}</td><td>{n(matrix.linearSolution[u.index])}</td><td>{n(matrix.linearizationPoint?.[u.index])}</td></tr>)}</tbody></table>
    <label>Komponent damgası <select aria-label="Komponent damgası" value={componentId} onChange={e => setComponentId(e.target.value)}><option value="">Bir komponent seçin</option>{matrix.stamps.map(stamp => <option key={stamp.componentId} value={stamp.componentId}>{labels[stamp.componentId] ?? stamp.componentId} · {stamp.modelId}</option>)}</select></label>
    {stamps.map(stamp => <article key={stamp.componentId}><Formula expression={stamp.equation} /><p>{stamp.sourceId} · model sürümü {stamp.modelVersion}</p><table aria-label={`${stamp.componentId} matris katkıları`}><thead><tr><th>Satır</th><th>Sütun</th><th>ΔA</th></tr></thead><tbody>{stamp.matrix.map((entry, i) => <tr key={i}><td>{entry.row + 1}</td><td>{entry.column + 1}</td><td>{String(entry.value)}</td></tr>)}</tbody></table><p>b katkıları: {stamp.rhs.map(entry => `b[${entry.row + 1}] += ${String(entry.value)}`).join('; ') || 'Yok'}</p></article>)}
  </>;
}

const stampPreview = (stamps: ComponentStamp[]) => stamps.slice(0, 32).map(stamp => ({ ...stamp, matrix: stamp.matrix.slice(0, 32), rhs: stamp.rhs.slice(0, 32) }));
const algebraicPreview = (trace: AlgebraicTrace | FailedAlgebraicTrace) => ({ ...trace, A: trace.A.slice(0, 16).map(row => row.slice(0, 16)), b: trace.b.slice(0, 16), x: trace.x.slice(0, 16), linearSolution: trace.linearSolution.slice(0, 16), linearizationPoint: trace.linearizationPoint.slice(0, 16), stamps: stampPreview(trace.stamps) });
function tracePreview(result: DCResult | TransientResult) {
  const limits = { matrix: 'ilk 16 × 16', vectors: 'ilk 16', steps: 'ilk 3 saklanan adım', stamps: 'ilk 32 komponent, komponent başına ilk 32 katkı' };
  if ('analysis' in result) {
    const trace = result.trace;
    return { ...trace, previewLimits: limits, originalUnknownCount: trace.unknowns.length, originalStepCount: trace.steps.length, unknowns: trace.unknowns.slice(0, 16), nodeMapping: trace.nodeMapping.slice(0, 32), dae: { ...trace.dae, E: trace.dae.E.slice(0, 16).map(row => row.slice(0, 16)), G: trace.dae.G.slice(0, 16).map(row => row.slice(0, 16)), source: trace.dae.source.slice(0, 16), componentEquations: trace.dae.componentEquations.slice(0, 32), nonlinear: trace.dae.nonlinear.slice(0, 32) }, steps: trace.steps.slice(0, 3).map(step => ({ ...step, ...algebraicPreview(step), eventRestart: step.eventRestart ? algebraicPreview(step.eventRestart) : undefined })), failure: trace.failure ? { ...trace.failure, ...algebraicPreview(trace.failure) } : undefined };
  }
  const trace = result.trace;
  return { ...trace, previewLimits: limits, originalUnknownCount: trace?.unknowns?.length, A: trace?.A?.slice(0, 16).map(row => row.slice(0, 16)), b: trace?.b?.slice(0, 16), x: trace?.x?.slice(0, 16), unknowns: trace?.unknowns?.slice(0, 16), stamps: trace?.stamps ? stampPreview(trace.stamps) : undefined, equations: trace?.equations?.slice(0, 16).map(equation => ({ ...equation, coefficients: equation.coefficients.slice(0, 16) })), componentEquations: trace?.componentEquations?.slice(0, 32), nodeMapping: trace?.nodeMapping?.slice(0, 32) };
}
function RawTrace({ result }: { result: DCResult | TransientResult }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}><summary>Ham çözüm izini aç</summary>{open && <><p>Gerçek izin boyutu sınırlandırılmış önizlemesi: ilk 16 × 16 matris bloğu, ilk 16 vektör girdisi, ilk 3 saklanan adım ve ilk 32 komponent. Tam matrisler sayfalı matematik görünümünden incelenebilir. Sayısal yuvarlatma uygulanmaz.</p><pre aria-label={'analysis' in result ? 'Transient çözüm izi' : 'DC çözüm izi'} tabIndex={0}>{JSON.stringify(tracePreview(result), null, 2)}</pre></>}</details>;
}

export function MathematicsPanel({ document: circuit, result, stale, selectedTime, onTimeChange, onOpenCode }: MathematicsPanelProps) {
  const [numeric, setNumeric] = useState(false), [status, setStatus] = useState(''), [analyticPage, setAnalyticPage] = useState(0);
  const explanation = useMemo(() => buildExplanation(circuit, stale ? null : result, selectedTime ?? undefined), [circuit, result, stale, selectedTime]);
  if (stale) return <div className="cm-analysis-empty"><p>Önceki çözüm izi geçersiz</p><span>Devrenin elektriksel içeriği değişti. Başlat ile yeniden hesaplayın.</span></div>;
  if (!result || explanation.status === 'empty' || explanation.status === 'stale') return <div className="cm-analysis-empty"><p>Henüz geçerli matematiksel çözüm yok</p><span>{explanation.message}</span></div>;
  if (explanation.status === 'failed') return <div className="cm-academic" role="alert"><h3>Simülasyon tamamlanmadı</h3><p>{explanation.message}</p><ul>{result.diagnostics.map((diagnostic, i) => <li key={i}>{diagnostic.message}</li>)}</ul><p>Başarısız veya iptal edilen çalışma geçerli analitik/matematiksel sonuç gibi sunulmaz.</p><RawTrace result={result} /></div>;
  const eq = (equation: ExplanationEquation) => <Equation key={equation.id} equation={equation} numeric={numeric} onOpenCode={onOpenCode} onStatus={setStatus} />;
  const analyticStart = Math.min(analyticPage * 20, Math.max(0, explanation.analytic.points.length - 1));
  return <section className="cm-academic" aria-label="Matematiksel çözüm"><header className="cm-academic-header"><div><h3>Gerçek devreden matematiksel çözüm</h3><p>{explanation.message}</p></div><label>Gösterim <select aria-label="Gösterim" value={numeric ? 'numeric' : 'symbolic'} onChange={e => setNumeric(e.target.value === 'numeric')}><option value="symbolic">Sembolik</option><option value="numeric">Sayısal</option></select></label></header>
    {explanation.analysis === 'transient' && <div className="cm-academic-actions"><label>İnceleme zamanı (s) <input aria-label="İnceleme zamanı (s)" type="number" step="any" value={selectedTime ?? explanation.selectedTime ?? ''} onChange={e => { if (e.target.value !== '' && Number.isFinite(Number(e.target.value))) onTimeChange(Number(e.target.value)); }} /></label><label>Saklanan zaman adımı <select aria-label="Saklanan zaman adımı" value={explanation.availableSteps.some(step => step.time === explanation.selectedTime) ? String(explanation.selectedTime) : ''} onChange={e => { if (e.target.value !== '') onTimeChange(Number(e.target.value)); }}><option value="">Zaman seçin</option>{explanation.availableSteps.map(step => <option key={step.time} value={step.time}>{n(step.time)} s · h={n(step.h)} · {step.method}</option>)}</select></label><span>İstenen t={n(explanation.requestedTime ?? selectedTime)} s; seçili ham örnek: {explanation.sampleIndex ?? 'yok'} · t={n(explanation.selectedTime)} s</span>{!explanation.traceAvailable && <strong>Bu zaman adımının ayrıntılı çözüm izi saklanmamış; matris/iterasyon üretilmez.</strong>}</div>}
    <Section title="Devre topolojisi" open><p>Referans düğümü: {explanation.nodes.find(node => node.reference)?.id ?? 'Yok'}. Düğüm kimlikleri gerçek netlist eşlemesinden gelir.</p><table aria-label="Matematik düğüm tablosu"><thead><tr><th>Düğüm</th><th>Uçlar</th><th>V</th></tr></thead><tbody>{explanation.nodes.map(node => <tr key={node.id}><td>{node.id}{node.reference ? ' · referans' : ''}</td><td>{node.terminals.join(', ')}</td><td>{n(node.voltage)}</td></tr>)}</tbody></table><table aria-label="Matematik komponent bağlantıları"><thead><tr><th>Komponent</th><th>Uçlar / ölçüm yönü</th><th>Gerilim (V)</th><th>Akım (A)</th><th>Güç (W)</th></tr></thead><tbody>{explanation.components.map(component => <tr key={component.id}><td>{component.label}</td><td>{component.terminals && Object.keys(component.terminals).length > 2 ? Object.entries(component.terminals).map(([pin, node]) => `${pin}: ${node}`).join(" · ") : `${component.nodeA} → ${component.nodeB}`}</td><td>{n(component.voltage)}</td><td>{n(component.current)}</td><td>{n(component.power)}</td></tr>)}</tbody></table><button className="cm-button" onClick={() => onOpenCode('netlist')}>Netlist kodunu aç</button></Section>
    <Section title="Temel elektriksel denklemler">{explanation.components.map(component => <details key={component.id}><summary>{component.label} · {component.kind}</summary>{eq(component.equation)}<p>{component.assumptions}</p><table aria-label={`${component.label} model parametreleri`}><thead><tr><th>Parametre</th><th>Değer</th><th>Birim</th></tr></thead><tbody>{component.parameters.map(parameter => <tr key={parameter.name}><td>{parameter.name}</td><td>{String(parameter.value)}</td><td>{parameter.unit}</td></tr>)}</tbody></table></details>)}</Section>
    <Section title="Kirchhoff yasaları"><h4>Kirchhoff Akım Yasası · KCL</h4>{explanation.kcl.map(eq)}<h4>Kirchhoff Gerilim Yasası · KVL</h4><p>Çevreler elektriksel grafikten türetilir; işaretler dalların A → B yönündedir.</p>{explanation.kvl.length ? explanation.kvl.map(eq) : <p>Gösterilebilen bağımsız çevre yok.</p>}</Section>
    <Section title="MNA matris sistemi">{explanation.matrix ? <MatrixInspection matrix={explanation.matrix} numeric={numeric} onStatus={setStatus} labels={Object.fromEntries(explanation.components.map(c => [c.id, c.label]))} /> : <p>Seçili zaman için kaydedilmiş matris yok.</p>}<button className="cm-button" onClick={() => onOpenCode('assembly')}>MNA damgalama kodunu aç</button></Section>
    <Section title="Diferansiyel denklemler ve DAE sistemi">{explanation.dae ? <><Formula expression={explanation.dae.description} /><p>DAE, türev içeren dinamik denklemler ile cebirsel bağlantı kısıtlarını birlikte taşır. Her devre tek bir skaler ODE'ye indirgenmez.</p>{explanation.daeEquations.map(eq)}<PagedMatrix title="E" values={explanation.dae.E} onStatus={setStatus} /><PagedMatrix title="G" values={explanation.dae.G} onStatus={setStatus} />{explanation.analytic.scalarODE && <><h4>Topolojiye özgü doğrulanmış skaler denklem</h4><Formula expression={explanation.analytic.scalarODE} /></>}</> : <p>DC çalışma noktası türev içermez; sistem cebirseldir.</p>}</Section>
    <Section title="Sayısal çözüm adımları"><ol>{explanation.numerical.map((item, i) => <li key={i}>{item}</li>)}</ol>{explanation.matrix?.pivotRows && <p>Gerçek pivot satırları (sıfır tabanlı): {explanation.matrix.pivotRows.join(', ')}</p>}{explanation.matrix && <><p>Ölçekli artık: {n(explanation.matrix.residual)} · Saklanmayan NR iterasyonu: {explanation.matrix.omittedIterations}</p>{!!explanation.matrix.iterations.length && <table aria-label="Newton-Raphson iterasyonları"><thead><tr><th>İterasyon</th><th>F artığı</th><th>Güncelleme</th><th>Sönüm</th><th>Gerilim limiti</th><th>Doğrusal artık</th></tr></thead><tbody>{explanation.matrix.iterations.map(iteration => <tr key={iteration.iteration}><td>{iteration.iteration}</td><td>{n(iteration.residual)}</td><td>{n(iteration.update)}</td><td>{n(iteration.damping)}</td><td>{iteration.voltageLimited ? 'Evet' : 'Hayır'}</td><td>{n(iteration.linearResidual)}</td></tr>)}</tbody></table>}</>}<p>Eliminasyonun her ara matrisi ve her NR vektörü kaydedilmez; gösterilmeyen ayrıntılar geçmişten uydurulmaz.</p><button className="cm-button" onClick={() => onOpenCode('linear')}>Doğrusal çözüm kodunu aç</button><button className="cm-button" onClick={() => onOpenCode('transient')}>Zaman integrasyonu kodunu aç</button><button className="cm-button" onClick={() => onOpenCode('nonlinear')}>Doğrusal olmayan model kodunu aç</button></Section>
    <Section title="Analitik çözüm ve karşılaştırma"><p>{explanation.analytic.reason}</p>{explanation.analytic.supported && <><p>Bağımsız analitik referans: {explanation.analytic.kind} · {explanation.analytic.target}</p>{explanation.analytic.equation && <Formula expression={explanation.analytic.equation} />}<dl>{Object.entries(explanation.analytic.parameters ?? {}).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}</dl><p>Maksimum mutlak hata: {n(explanation.analytic.maxAbsoluteError)} {explanation.analytic.unit}; maksimum bağıl hata: {n(explanation.analytic.maxRelativeError)}. Sıfır referans çevresinde bağıl hata tanımsız olabilir.</p><p>Ayrıklaştırma hatası, doğrusal çözüm artığından farklıdır. Zaman adımının etkisini karşılaştırmak için aynı başlangıç koşullarıyla daha küçük adımlı bir simülasyon gerekir; bu panel yeniden çözüm yapmaz.</p><table aria-label="Analitik karşılaştırma"><thead><tr><th>t (s)</th><th>Sayısal</th><th>Analitik</th><th>Mutlak hata</th><th>Bağıl hata</th></tr></thead><tbody>{explanation.analytic.points.slice(analyticStart, analyticStart + 20).map((point, i) => <tr key={i}><td>{n(point.time)}</td><td>{n(point.numeric)}</td><td>{n(point.reference)}</td><td>{n(point.absoluteError)}</td><td>{n(point.relativeError)}</td></tr>)}</tbody></table><div className="cm-academic-actions"><button className="cm-button" disabled={analyticPage === 0} onClick={() => setAnalyticPage(page => page - 1)}>Önceki karşılaştırmalar</button><span>{explanation.analytic.points.length} örnek; {analyticStart + 1}–{Math.min(analyticStart + 20, explanation.analytic.points.length)} gösteriliyor</span><button className="cm-button" disabled={analyticStart + 20 >= explanation.analytic.points.length} onClick={() => setAnalyticPage(page => page + 1)}>Sonraki karşılaştırmalar</button></div></>}</Section>
    <Section title="Sonuçlar ve hata analizi">{explanation.checks.map(eq)}<ul>{explanation.limitations.map((limitation, i) => <li key={i}>{limitation}</li>)}</ul><p>Tablolarda gösterilen sayılar yuvarlatılır. Doğrulama motorun tam duyarlıklı verisini ve fiziksel birimlere özgü toleranslarını kullanır.</p><RawTrace result={result} /></Section>
    {status && <p role="status">{status}</p>}
  </section>;
}

export default MathematicsPanel;

