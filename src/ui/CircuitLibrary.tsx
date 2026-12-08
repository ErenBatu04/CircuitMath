import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { TEMPLATES, CATEGORIES } from '../library';
import type { CircuitDocument } from '../domain/types';
import { wirePoints } from '../domain/document';
import { getDefinition, formatParameter, rotatePoint } from '../domain/catalog';
import { ComponentSymbol } from '../components/ComponentSymbol';
import { labelLayout } from '../components/labelLayout';
import './library.css';

export interface CircuitLibraryProps {
  onOpen: (id: string) => void; onClose: () => void; initialCategory?: string;
  hasWork: boolean; onNew?: () => void;
}

/** Actual template geometry and shared component symbols; never a simulated waveform. */
export const CircuitPreview = memo(function CircuitPreview({ document: circuit, name }: { document: CircuitDocument; name: string }) {
  const points = [...circuit.components.map(c => c.position), ...circuit.junctions.map(j => j.position), ...circuit.wires.flatMap(w => wirePoints(circuit, w.id))];
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const minX = Math.min(0, ...xs) - 80, minY = Math.min(0, ...ys) - 65;
  const width = Math.max(240, Math.max(0, ...xs) - minX + 80), height = Math.max(150, Math.max(0, ...ys) - minY + 70);
  return <svg className="cm-library-preview" viewBox={`${minX} ${minY} ${width} ${height}`} role="img" aria-label={`${name} devre şeması önizlemesi`}>
    {circuit.wires.map(w => <path key={w.id} d={wirePoints(circuit, w.id).map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.5" />)}
    {circuit.junctions.map(j => <circle key={j.id} cx={j.position.x} cy={j.position.y} r="3" fill="currentColor" />)}
    {circuit.components.map(c => {
      const definition = getDefinition(c.kind), first = definition.parameters[0];
      const pins = definition.pins.map(pin => rotatePoint(pin.position, c.rotation));
      const height = Math.max(33, ...pins.map(p => Math.abs(p.y) + 10));
      const labels = labelLayout(pins, height);
      return <g key={c.id} transform={`translate(${c.position.x} ${c.position.y})`}>
        <g transform={`rotate(${c.rotation})`}><ComponentSymbol kind={c.kind} parameters={c.parameters} /></g>
        <text textAnchor={labels.label.anchor} x={labels.label.x} y={labels.label.y}>{c.label}</text>
        {first && <text textAnchor={labels.value.anchor} x={labels.value.x} y={labels.value.y} className="cm-library-value">{formatParameter(c.parameters[first.key], first)}</text>}
      </g>;
    })}
  </svg>;
});

export function CircuitLibrary({ onOpen, onClose, initialCategory, hasWork, onNew }: CircuitLibraryProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory && CATEGORIES.includes(initialCategory) ? initialCategory : '');
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState<string | null>(null);
  const dialog = useRef<HTMLElement>(null);
  const confirmation = useRef<HTMLElement>(null);
  const pendingTrigger = useRef<HTMLElement | null>(null);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    search.current?.focus();
    return () => previouslyFocused?.focus();
  }, []);
  const filtered = useMemo(() => {
    const words = query.toLocaleLowerCase('tr-TR').trim().split(/\s+/).filter(Boolean);
    return TEMPLATES.filter(template => (!category || template.category === category) && words.every(word => `${template.name} ${template.description} ${template.objective} ${template.category} ${template.subcategory}`.toLocaleLowerCase('tr-TR').includes(word)));
  }, [query, category]);
  const pages = Math.max(1, Math.ceil(filtered.length / 12)), currentPage = Math.min(page, pages - 1);
  const choose = (id: string) => { if (hasWork) { pendingTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setPending(id); } else if (id === '__blank__') onNew?.(); else onOpen(id); };
  const cancelPending = () => { setPending(null); pendingTrigger.current?.focus(); };
  const accept = () => { if (pending === '__blank__') onNew?.(); else if (pending) onOpen(pending); setPending(null); };
  return <div className="cm-library-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialog} className="cm-circuit-library" role="dialog" aria-modal="true" aria-label="Hazır devre kütüphanesi" onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); if (pending) cancelPending(); else onClose(); }
      if (event.key === 'Tab') {
        const focusable = Array.from((pending ? confirmation.current : dialog.current)?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]') ?? []).filter(element => element.getClientRects().length > 0);
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }}>
      <header className="cm-library-header"><div><span>DEVRELER</span><h2>Hazır devre kütüphanesi</h2><p>Bir örnek açın, değerlerini değiştirin ve gerçek sonuçlarını inceleyin.</p></div><button className="cm-button" aria-label="Devre kütüphanesini kapat" onClick={onClose}>Kapat</button></header>
      <div className="cm-library-filters"><label className="cm-library-search">Devre ara<input ref={search} type="search" aria-label="Devre ara" placeholder="Devre adı veya konu…" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} /></label><label>Kategori<select aria-label="Devre kategorisi" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}><option value="">Bütün kategoriler</option>{CATEGORIES.map(item => <option key={item} value={item}>{item}</option>)}</select></label>{onNew && <button className="cm-button" onClick={() => choose('__blank__')}>Yeni boş devre</button>}<span role="status">{filtered.length} devre</span></div>
      {pending && <section ref={confirmation} className="cm-library-replace" role="alertdialog" aria-modal="true" aria-label="Devre değişikliğini onayla"><div><h3>Mevcut devre değiştirilecek</h3><p>Oturumdaki devreniz kaydedilmemiş olabilir. Devam ederseniz yeni devre açılır. İptal ederek mevcut devrenizde kalabilirsiniz.</p><div><button autoFocus className="cm-button" onClick={cancelPending}>İptal et, mevcut devrede kal</button><button className="cm-button cm-library-open" onClick={accept}>Devam et, devreyi aç</button></div></div></section>}
      <div className="cm-library-cards" aria-label="Hazır devreler">
        {filtered.slice(currentPage * 12, (currentPage + 1) * 12).map(template => <article className="cm-library-card" key={template.id}>
          <CircuitPreview document={template.document} name={template.name} />
          <div className="cm-library-card-content"><div className="cm-library-tags"><span>{template.category}</span><span>{template.difficulty}</span></div><h3>{template.name}</h3><p>{template.description}</p><p className="cm-library-objective"><strong>Eğitim amacı:</strong> {template.objective}</p><details><summary>Teorik eğitim notu</summary><p>Bu not beklenen davranışı açıklar; güncel çözüm değildir. Gerçek sonuçları Başlat sonrası Matematik ve Osiloskop panellerinde inceleyin.</p><p>{template.theory}</p>{Object.keys(template.references).length > 0 && <><p>Başlangıç parametreleri için teorik referanslar (SI):</p><dl>{Object.entries(template.references).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{Number(value.toPrecision(7))}</dd></div>)}</dl></>}</details><footer><span>{template.document.analysisSettings.type === 'dc' ? 'DC analizi' : 'Transient analiz'} · {template.document.channels.length} kanal</span><button className="cm-button cm-library-open" aria-label={`${template.name} devresini aç`} onClick={() => choose(template.id)}>Devreyi aç</button></footer></div>
        </article>)}
        {!filtered.length && <p className="cm-library-no-match">Aramanızla eşleşen devre bulunamadı.</p>}
      </div>
      <footer className="cm-library-pagination"><button className="cm-button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Önceki devreler</button><span>Sayfa {currentPage + 1} / {pages} · {filtered.length ? currentPage * 12 + 1 : 0}–{Math.min(filtered.length, (currentPage + 1) * 12)} gösteriliyor</span><button className="cm-button" disabled={currentPage === pages - 1} onClick={() => setPage(currentPage + 1)}>Sonraki devreler</button></footer>
    </section>
  </div>;
}
export default CircuitLibrary;
