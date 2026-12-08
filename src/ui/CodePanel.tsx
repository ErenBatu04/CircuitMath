import { useMemo, useState } from 'react';
import type { CircuitDocument } from '../domain/types';
import type { DCResult, TransientResult } from '../engine';
import { electricalKey } from '../domain/document';
import { compileNetlist } from '../compiler/netlist';
import { findSource, SOURCES } from '../explanation/sources';
import './academic.css';

export interface CodePanelProps { document: CircuitDocument; result: DCResult | TransientResult | null; stale: boolean; sourceId: string; onSourceChange: (id: string) => void; onOpenMath: () => void; selectedTime?: number | null }
/** Small, escaped lexical highlighter. All fragments remain React text nodes. */
function highlight(line: string) {
  return line.split(/(\/\/.*$|'[^']*'|"[^"]*"|\b(?:export|import|from|const|let|function|return|if|else|for|while|throw|new|interface|type|class|number|string|boolean|null|undefined)\b|\b\d+(?:\.\d+)?\b)/g).map((token, i) => <span key={i} className={token.startsWith('//') ? 'cm-code-comment' : /^['"]/.test(token) ? 'cm-code-string' : /^(?:\d|const|let|function|return|export|import|if|else|for|while|throw|new|interface|type|class)/.test(token) ? 'cm-code-keyword' : undefined}>{token}</span>);
}
export function CodePanel({ document: circuit, result, stale, sourceId, onSourceChange, onOpenMath, selectedTime }: CodePanelProps) {
  const [page, setPage] = useState(0), [message, setMessage] = useState('');
  const current = findSource(sourceId);
  const valid = !stale && result?.status === 'success' && result.documentId === circuit.id && result.simulationRevision === electricalKey(circuit);
  const runtime = useMemo(() => {
    if (!valid || !result) return null;
    if (!('analysis' in result)) return { A: result.trace!.A, b: result.trace!.b, x: result.trace!.x };
    const step = selectedTime == null ? result.trace.steps[0] : result.trace.steps.find(step => step.time === selectedTime);
    const system = step?.eventRestart ?? step;
    return step && system ? { time: step.time, stage: step.eventRestart ? 'eventRestart: sağ-limit algebraik çözüm' : step.method, A: system.A, b: system.b, x: system.x, linearSolution: system.linearSolution } : { message: 'Bu zamanda ayrıntılı matris izi saklanmadı; yeniden çözülmez.', time: selectedTime };
  }, [valid, result, selectedTime]);
  const code = useMemo(() => {
    if (sourceId === 'runtime') return JSON.stringify(runtime ?? { message: 'Geçerli çözüm yok.' }, null, 2);
    if (sourceId !== 'data') return current?.code ?? '// Kaynak eşlemesi bulunamadı.';
    try { return JSON.stringify(compileNetlist(circuit), null, 2); }
    catch (error) { return JSON.stringify({ error: error instanceof Error ? error.message : 'Netlist üretilemedi.' }, null, 2); }
  }, [sourceId, current, circuit, runtime]);
  const lines = useMemo(() => code.split('\n'), [code]);
  const pages = Math.max(1, Math.ceil(lines.length / 100)), safePage = Math.min(page, pages - 1);
  const copy = async () => { try { if (!navigator.clipboard) throw new Error(); await navigator.clipboard.writeText(code); setMessage('Kod kopyalandı.'); } catch { setMessage('Panoya erişilemedi; kod metnini seçip kopyalayabilirsiniz.'); } };
  return <section className="cm-academic" aria-label="Gerçek algoritma ve kod paneli">
    <header className="cm-academic-toolbar"><label>Bölüm <select aria-label="Kod bölümü" value={current?.id ?? sourceId} onChange={e => { onSourceChange(e.target.value); setPage(0); }}><option value="data">Devrenin gerçek netlist verisi</option><option value="runtime">Gerçek sayısal matris verisi</option>{SOURCES.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label><button className="cm-button" onClick={() => { void copy(); }}>Kodu kopyala</button><button className="cm-button" onClick={onOpenMath}>Matematiğe dön</button></header>
    <p>{current ? <>{current.path} · {current.functions.join(', ')} · kaynak kimliği {current.fingerprint}</> : sourceId === 'data' ? 'Güncel devreden üretilmiş netlist; bu veri tek başına başarılı çözüm anlamına gelmez.' : 'Kabul edilmiş motor izinden A, b ve x; görüntüleme için yeniden çözüm yok.'}</p>
    <p>Kaynaklar bu build'de kullanılan modüllerden doğrudan alınır; sadeleştirilmiş örnek değildir. {result?.trace?.engineVersion && `Motor: ${result.trace.engineVersion}.`} {(!valid && sourceId === 'runtime') && 'Eski veya başarısız sonuç gösterilmez.'}</p>
    <nav aria-label="Kod sayfaları"><button className="cm-button" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Önceki kod sayfası</button><span> {lines.length} satır · {safePage * 100 + 1}–{Math.min(lines.length, (safePage + 1) * 100)} gösteriliyor </span><button className="cm-button" disabled={safePage === pages - 1} onClick={() => setPage(safePage + 1)}>Sonraki kod sayfası</button></nav>
    <pre className="cm-source-code" tabIndex={0} aria-label="Gerçek TypeScript kaynak kodu"><code>{lines.slice(safePage * 100, (safePage + 1) * 100).map((line, i) => <span className="cm-code-line" key={i}><span className="cm-line-number" aria-hidden="true">{safePage * 100 + i + 1}</span>{highlight(line)}{'\n'}</span>)}</code></pre><p role="status">{message}</p>
  </section>;
}
