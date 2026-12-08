import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CircuitRepository, SavedSummary } from '../persistence/storage';
import './files.css';

const dateText = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }); };
const message = (error: unknown) => error instanceof Error ? error.message : 'Beklenmeyen hata';

export function Modal({ label, onClose, children, wide = false }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = ref.current?.querySelector<HTMLElement>('[data-autofocus], input, button');
    first?.focus();
    return () => previous?.focus();
  }, []);
  return <div className="cm-file-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={ref} className={`cm-file-dialog ${wide ? 'is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={label} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); onClose(); } }}>
      {children}
    </section>
  </div>;
}

export function ConfirmDialog({ title, text, confirmLabel, danger = false, onConfirm, onCancel }: { title: string; text: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return <Modal label={title} onClose={onCancel}>
    <h2>{title}</h2><div className="cm-file-text">{text}</div>
    <div className="cm-file-buttons"><button className="cm-button" data-autofocus onClick={onCancel}>Vazgeç</button><button className={`cm-button ${danger ? 'cm-danger-button' : 'cm-run-button'}`} onClick={onConfirm}>{confirmLabel}</button></div>
  </Modal>;
}

export function NameDialog({ title, initial, confirmLabel, onSubmit, onCancel, note }: { title: string; initial: string; confirmLabel: string; onSubmit: (name: string) => void; onCancel: () => void; note?: ReactNode }) {
  const [name, setName] = useState(initial), [error, setError] = useState('');
  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) { setError('Devre adı boş olamaz.'); return; }
    if (trimmed.length > 120) { setError('Devre adı en fazla 120 karakter olabilir.'); return; }
    try { onSubmit(trimmed); } catch (e) { setError(message(e)); }
  };
  return <Modal label={title} onClose={onCancel}>
    <h2>{title}</h2>
    <form onSubmit={event => { event.preventDefault(); submit(); }}>
      <label className="cm-file-field">Devre adı<input value={name} maxLength={120} aria-invalid={!!error} onChange={event => { setName(event.target.value); setError(''); }} onFocus={event => event.currentTarget.select()} /></label>
      {error && <p className="cm-file-error" role="alert">{error}</p>}
      {note && <div className="cm-file-text">{note}</div>}
      <div className="cm-file-buttons"><button type="button" className="cm-button" onClick={onCancel}>Vazgeç</button><button type="submit" className="cm-button cm-run-button">{confirmLabel}</button></div>
    </form>
  </Modal>;
}

export const STORAGE_NOTE = 'Kayıtlar yalnızca bu tarayıcıda (localStorage) tutulur. Tarayıcı verileri/site verileri silinirse veya gizli pencere kapanırsa kaybolabilir. Kalıcı yedek ve paylaşım için JSON olarak dışa aktarın.';

export interface SavedCircuitsDialogProps {
  repository: CircuitRepository; currentId: string | null;
  onOpen: (id: string) => void; onNew: () => void; onClose: () => void;
  onRenamed: (summary: SavedSummary) => void; onDeleted: (id: string) => void;
}
export function SavedCircuitsDialog({ repository, currentId, onOpen, onNew, onClose, onRenamed, onDeleted }: SavedCircuitsDialogProps) {
  const [query, setQuery] = useState(''), [version, setVersion] = useState(0);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [renaming, setRenaming] = useState<SavedSummary | null>(null), [deleting, setDeleting] = useState<SavedSummary | null>(null);
  const items = useMemo(() => { try { return repository.list(query); } catch (e) { setStatus({ text: message(e), error: true }); return []; } }, [repository, query, version]);
  const refresh = () => setVersion(v => v + 1);
  const act = (fn: () => string) => { try { setStatus({ text: fn(), error: false }); refresh(); } catch (e) { setStatus({ text: message(e), error: true }); } };
  if (renaming) return <NameDialog title="Devreyi yeniden adlandır" initial={renaming.name} confirmLabel="Yeniden adlandır" onCancel={() => setRenaming(null)} onSubmit={name => { const s = repository.rename(renaming.id, name); onRenamed(s); setRenaming(null); setStatus({ text: `“${s.name}” olarak yeniden adlandırıldı.`, error: false }); refresh(); }} />;
  if (deleting) return <ConfirmDialog title="Kayıtlı devreyi sil" danger confirmLabel="Kalıcı olarak sil" text={<p>“{deleting.name}” bu tarayıcıdan kalıcı olarak silinecek. Bu işlem geri alınamaz.{deleting.id === currentId ? ' Açık çalışma alanınız korunur ancak kayıtlı devre bağlantısı kalkar.' : ''}</p>} onCancel={() => setDeleting(null)} onConfirm={() => { const d = deleting; setDeleting(null); act(() => { repository.remove(d.id); onDeleted(d.id); return `“${d.name}” silindi.`; }); }} />;
  return <Modal label="Kayıtlı devreler" onClose={onClose} wide>
    <header className="cm-file-header"><h2>Kayıtlı devreler</h2><button className="cm-button" aria-label="Kayıtlı devreleri kapat" onClick={onClose}>Kapat</button></header>
    <div className="cm-file-toolbar"><input type="search" aria-label="Kayıtlı devre ara" placeholder="Devre ara…" value={query} onChange={event => setQuery(event.target.value)} data-autofocus /><button className="cm-button" onClick={onNew}>Yeni boş devre</button></div>
    {status && <p className={status.error ? 'cm-file-error' : 'cm-file-ok'} role={status.error ? 'alert' : 'status'}>{status.text}</p>}
    {items.length ? <table className="cm-file-table" aria-label="Kayıtlı devre listesi"><thead><tr><th>Ad</th><th>Analiz</th><th>Komponent</th><th>Oluşturma</th><th>Son değişiklik</th><th><span className="cm-visually-hidden">İşlemler</span></th></tr></thead>
      <tbody>{items.map(item => <tr key={item.id} aria-current={item.id === currentId ? 'true' : undefined}>
        <td><strong>{item.name}</strong>{item.id === currentId && <span className="cm-file-badge">açık</span>}</td><td>{item.analysis === 'transient' ? 'Transient' : 'DC'}</td><td>{item.components}</td><td>{dateText(item.createdAt)}</td><td>{dateText(item.updatedAt)}</td>
        <td className="cm-file-actions"><button className="cm-button cm-run-button" aria-label={`${item.name} devresini aç`} onClick={() => onOpen(item.id)}>Aç</button><button className="cm-button" aria-label={`${item.name} devresini yeniden adlandır`} onClick={() => setRenaming(item)}>Ad</button><button className="cm-button" aria-label={`${item.name} devresini çoğalt`} onClick={() => act(() => `“${repository.duplicate(item.id).name}” oluşturuldu.`)}>Çoğalt</button><button className="cm-button cm-danger-button" aria-label={`${item.name} devresini sil`} onClick={() => setDeleting(item)}>Sil</button></td>
      </tr>)}</tbody></table> : <p className="cm-file-empty">{query ? 'Aramayla eşleşen kayıtlı devre yok.' : 'Henüz kayıtlı devre yok. Ctrl+S ile mevcut devreyi kaydedin.'}</p>}
    <p className="cm-file-note">{STORAGE_NOTE}</p>
  </Modal>;
}

export type SchematicChoice = { format: 'svg' | 'png'; background: 'white' | 'transparent'; probes: boolean };
export type ScopeChoice = { format: 'svg' | 'png' | 'csv'; range: 'view' | 'all' };
export function ExportDialog({ initial, scopeIssue, onSchematic, onScope, onClose }: { initial: 'schematic' | 'scope'; scopeIssue: string | null; onSchematic: (choice: SchematicChoice) => Promise<void>; onScope: (choice: ScopeChoice) => Promise<void>; onClose: () => void }) {
  const [tab, setTab] = useState(initial);
  const [schematic, setSchematic] = useState<SchematicChoice>({ format: 'png', background: 'white', probes: true });
  const [scope, setScope] = useState<ScopeChoice>({ format: 'csv', range: 'all' });
  const [busy, setBusy] = useState(false), [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setStatus(null); try { await fn(); setStatus({ text: 'Dosya indirildi.', error: false }); } catch (e) { setStatus({ text: message(e), error: true }); } finally { setBusy(false); } };
  return <Modal label="Dışa aktar" onClose={onClose}>
    <header className="cm-file-header"><h2>Dışa aktar</h2><button className="cm-button" aria-label="Dışa aktarmayı kapat" onClick={onClose}>Kapat</button></header>
    <nav className="cm-file-tabs" aria-label="Dışa aktarma türü"><button className="cm-button" aria-pressed={tab === 'schematic'} onClick={() => setTab('schematic')}>Devre şeması</button><button className="cm-button" aria-pressed={tab === 'scope'} onClick={() => setTab('scope')}>Osiloskop</button></nav>
    {tab === 'schematic' ? <div className="cm-file-form">
      <label className="cm-file-field">Biçim<select aria-label="Şema biçimi" value={schematic.format} onChange={e => setSchematic(s => ({ ...s, format: e.target.value as 'svg' | 'png' }))}><option value="png">PNG (2× çözünürlük)</option><option value="svg">SVG (vektör)</option></select></label>
      <label className="cm-file-field">Arka plan<select aria-label="Şema arka planı" value={schematic.background} onChange={e => setSchematic(s => ({ ...s, background: e.target.value as 'white' | 'transparent' }))}><option value="white">Beyaz</option><option value="transparent">Şeffaf</option></select></label>
      <label className="cm-file-check"><input type="checkbox" checked={schematic.probes} onChange={e => setSchematic(s => ({ ...s, probes: e.target.checked }))} />Osiloskop prob etiketlerini ekle</label>
      <p className="cm-file-note">Bütün devre kapsanır; ekranda görünen bölgeyle sınırlı değildir. Araç çubukları, seçim çerçeveleri ve geçici kablo çizgileri çıktıya girmez.</p>
      <div className="cm-file-buttons"><button className="cm-button cm-run-button" disabled={busy} onClick={() => run(() => onSchematic(schematic))}>{busy ? 'Hazırlanıyor…' : 'Şemayı indir'}</button></div>
    </div> : <div className="cm-file-form">
      {scopeIssue && <p className="cm-file-error" role="alert">{scopeIssue}</p>}
      <label className="cm-file-field">Biçim<select aria-label="Osiloskop biçimi" value={scope.format} onChange={e => setScope(s => ({ ...s, format: e.target.value as ScopeChoice['format'] }))}><option value="csv">CSV zaman serisi (ham örnekler)</option><option value="png">PNG grafik</option><option value="svg">SVG grafik</option></select></label>
      {scope.format !== 'csv' && <label className="cm-file-field">Zaman aralığı<select aria-label="Grafik zaman aralığı" value={scope.range} onChange={e => setScope(s => ({ ...s, range: e.target.value as ScopeChoice['range'] }))}><option value="all">Tüm simülasyon</option><option value="view">Osiloskopta görünen aralık</option></select></label>}
      <p className="cm-file-note">{scope.format === 'csv' ? 'CSV, çözücünün bütün kabul edilmiş zaman örneklerini içerir; grafik için yapılan azaltma uygulanmaz. Yalnızca iki probu bağlı ve güncel sonuçlu kanallar yazılır.' : 'Grafik görünür kanalları, gerçek zaman eksenini (s), kanal adlarını, renklerini ve V/div ölçeklerini içerir.'}</p>
      <div className="cm-file-buttons"><button className="cm-button cm-run-button" disabled={busy || !!scopeIssue} onClick={() => run(() => onScope(scope))}>{busy ? 'Hazırlanıyor…' : 'Osiloskop verisini indir'}</button></div>
    </div>}
    {status && <p className={status.error ? 'cm-file-error' : 'cm-file-ok'} role={status.error ? 'alert' : 'status'}>{status.text}</p>}
  </Modal>;
}
