import { useState, type FormEvent } from 'react';
import type { AnalysisSettings as Settings, TransientAnalysisSettings } from '../domain/types';
import { validateAnalysisSettings } from '../domain/analysis';
import { DEFAULT_TRANSIENT_SETTINGS } from '../engine';

export function AnalysisSettings({ settings, onApply, onClose }: { settings: Settings; onApply: (value: Settings) => void; onClose: () => void }) {
  const [type, setType] = useState(settings.type);
  const [draft, setDraft] = useState(() => ({ ...DEFAULT_TRANSIENT_SETTINGS, ...(settings.type === 'transient' ? settings : {}) }));
  const [error, setError] = useState('');
  const numeric = (key: keyof typeof draft, label: string) => <label key={key}>{label}<input type="number" step="any" required value={Number.isNaN(draft[key]) ? '' : String(draft[key])} onChange={event => setDraft(value => ({ ...value, [key]: event.target.value === '' ? NaN : Number(event.target.value) }))} /></label>;
  const apply = (event: FormEvent) => {
    event.preventDefault();
    const value: Settings = type === 'dc' ? { type: 'dc', reference: 'ground' } : { ...draft, type: 'transient', reference: 'ground' } as TransientAnalysisSettings;
    if (!validateAnalysisSettings(value)) { setError('Zaman aralığı, pozitif adım/toleranslar ve tam sayı sınırlarını kontrol edin.'); return; }
    onApply(value); onClose();
  };
  return <div className="cm-inspector-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><form className="cm-analysis-settings" role="dialog" aria-modal="true" aria-label="Analiz ayarları" onSubmit={apply} onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <header><h2>Analiz ayarları</h2><button type="button" className="cm-button" onClick={onClose}>Kapat</button></header>
    <label>Analiz türü<select autoFocus value={type} onChange={event => setType(event.target.value as Settings['type'])}><option value="dc">DC çalışma noktası</option><option value="transient">Transient (zaman analizi)</option></select></label>
    {type === 'transient' && <>
      <div className="cm-analysis-fields">{numeric('startTime', 'Başlangıç zamanı (s)')}{numeric('endTime', 'Bitiş zamanı (s)')}{numeric('timeStep', 'Zaman adımı (s)')}</div>
      <label>İntegrasyon yöntemi<select value={draft.method} onChange={event => setDraft(value => ({ ...value, method: event.target.value as typeof draft.method }))}><option value="backward-euler">Backward Euler</option><option value="trapezoidal">Trapez</option></select></label>
      <label>Başlangıç koşulu<select value={draft.initialization} onChange={event => setDraft(value => ({ ...value, initialization: event.target.value as typeof draft.initialization }))}><option value="operating-point">DC çalışma noktası</option><option value="user">Komponentlerdeki C gerilimi / L akımı</option></select></label>
      <p>Şarj/deşarj deneyi için komponent başlangıç değerlerini ve kullanıcı koşulunu seçin. Kare dalga kenarlarında gerçek adım kısalabilir. Zaman doğruluğunu daha küçük adımla karşılaştırın.</p>
      <details><summary>Yakınsama ve çözüm izi</summary><div className="cm-analysis-fields">{numeric('maxIterations', 'En fazla Newton iterasyonu')}{numeric('absoluteVoltage', 'Gerilim toleransı (V)')}{numeric('absoluteCurrent', 'Akım toleransı (A)')}{numeric('relative', 'Bağıl tolerans')}{numeric('traceEvery', 'İz örnekleme aralığı (adım)')}{numeric('maxTraceSteps', 'En fazla ayrıntılı iz noktası')}</div></details>
    </>}
    {error && <p role="alert">{error}</p>}<footer><button type="button" className="cm-button" onClick={onClose}>İptal</button><button type="submit" className="cm-button cm-run-button">Uygula</button></footer>
  </form></div>;
}
