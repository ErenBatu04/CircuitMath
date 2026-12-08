import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { CircuitDocument, ProbeTarget, ScopeChannel } from '../domain/types';
import { getDefinition } from '../domain/catalog';
import type { DCResult, TransientResult } from '../engine';
import { createSignals, measure, reduceSignal, sampleAt, type Signal } from '../instruments/scope';
import './oscilloscope.css';

export interface OscilloscopeProps {
  document: CircuitDocument;
  result: DCResult | TransientResult | null;
  stale: boolean;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onUpdate: (id: string, patch: Partial<ScopeChannel>) => void;
  onPickProbe: (id: string, polarity: 'positive' | 'negative') => void;
  activeProbe: { id: string; polarity: 'positive' | 'negative' } | null;
  active?: boolean;
  initialTimeDiv?: number;
  onTimeInspect?: (time: number) => void;
  onUpdateMany?: (updates: { id: string; patch: Partial<ScopeChannel> }[]) => void;
  /** Reports the user's horizontal scale (null = automatic) and the visible window for saving/export. */
  onViewChange?: (view: { timeDiv: number | null; start: number; span: number }) => void;
}

const WIDTH = 1000, HEIGHT = 320, LEFT = 46, RIGHT = 980, TOP = 22, BOTTOM = 278;
const PLOT_WIDTH = RIGHT - LEFT, PLOT_HEIGHT = BOTTOM - TOP;
const fmt = (value: number | null | undefined, unit = '') => value == null || !Number.isFinite(value) ? 'Ölçülemiyor' : `${Number(value.toPrecision(5))}${unit ? ` ${unit}` : ''}`;
const targetValue = (target: ProbeTarget | null) => target ? JSON.stringify(target) : '';
const dash = (style: ScopeChannel['lineStyle']) => style === 'dashed' ? '9 5' : style === 'dotted' ? '2 5' : undefined;
const toX = (time: number, start: number, span: number) => LEFT + (time - start) / span * PLOT_WIDTH;
const toY = (value: number, channel: ScopeChannel) => Math.max(-1e6, Math.min(1e6, (TOP + BOTTOM) / 2 - (value - channel.offset) / channel.voltsPerDiv * PLOT_HEIGHT / 8));

interface DrawRow { channel: ScopeChannel; signal: Signal }
/** Yield between channels, and discard obsolete work before it can be displayed. */
function useChannelWork<T>(rows: DrawRow[], work: (row: DrawRow) => T, active: boolean) {
  const task = useMemo(() => ({ rows, work }), [rows, work]);
  const [state, setState] = useState<{ task: typeof task; values: Map<string, T>; done: boolean } | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false, index = 0;
    let timer: ReturnType<typeof setTimeout>;
    const values = new Map<string, T>();
    const run = () => {
      if (cancelled) return;
      const started = performance.now();
      while (index < rows.length) {
        const row = rows[index++];
        values.set(row.channel.id, work(row));
        if (performance.now() - started >= 8) break;
      }
      setState({ task, values: new Map(values), done: index === rows.length });
      if (index < rows.length) timer = setTimeout(run, 0);
    };
    timer = setTimeout(run, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [task, active, rows, work]);
  return state?.task === task ? { values: state.values, pending: !state.done } : { values: new Map<string, T>(), pending: active && rows.length > 0 };
}

function ChannelName({ channel, onUpdate }: { channel: ScopeChannel; onUpdate: OscilloscopeProps['onUpdate'] }) {
  const [draft, setDraft] = useState(channel.name);
  const [error, setError] = useState(false);
  useEffect(() => { setDraft(channel.name); setError(false); }, [channel.name]);
  return <span className="cm-scope-name-field"><input className="cm-scope-name" aria-label={`${channel.name} kanal adı`} value={draft} maxLength={80} aria-invalid={error || !draft.trim()}
    onChange={event => { setDraft(event.target.value); setError(false); }}
    onBlur={() => { if (!draft.trim()) { setDraft(channel.name); setError(true); } else if (draft.trim() !== channel.name) onUpdate(channel.id, { name: draft.trim() }); }}
    onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } if (event.key === 'Escape') { event.preventDefault(); setDraft(channel.name); setError(false); } }} />
    {error && <span className="cm-scope-input-error" role="status">Kanal adı boş bırakılamaz.</span>}</span>;
}

/** Keep incomplete negative/exponent text local; only complete finite numbers change the view. */
function NumericField({ label, value, onValue, positive = false, time = false }: { label: string; value: number; onValue: (value: number) => void; positive?: boolean; time?: boolean }) {
  const [draft, setDraft] = useState(String(value));
  const editing = useRef(false);
  const parse = (text: string) => {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim())) return null;
    const number = Number(text);
    return Number.isFinite(number) && (!positive || number > 0) && (!time || Number.isFinite(number * 100)) ? number : null;
  };
  useEffect(() => { if (!editing.current) setDraft(String(value)); }, [value]);
  return <input type="text" inputMode="decimal" role="spinbutton" aria-label={label} aria-valuenow={value} aria-valuemin={positive ? Number.MIN_VALUE : undefined} aria-invalid={draft !== '' && parse(draft) === null} value={draft}
    onFocus={() => { editing.current = true; }}
    onChange={event => { const text = event.target.value; setDraft(text); const next = parse(text); if (next !== null && next !== value) onValue(next); }}
    onBlur={() => { editing.current = false; const next = parse(draft); setDraft(String(next ?? value)); }}
    onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
      if (event.key === 'Escape') { event.preventDefault(); setDraft(String(value)); }
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const next = value + (event.key === 'ArrowUp' ? 1 : -1) * (Math.abs(value) / 10 || 1);
        if (parse(String(next)) !== null) { setDraft(String(next)); onValue(next); }
      }
    }} />;
}

const Traces = memo(function Traces({ rows, start, span, clipId, active }: { rows: DrawRow[]; start: number; span: number; clipId: string; active: boolean }) {
  // A shared vertex budget bounds SVG work as channels grow; extrema are retained in each bucket.
  const buckets = Math.max(4, Math.min(600, Math.floor(12000 / Math.max(1, rows.length))));
  const work = useCallback(({ channel, signal }: DrawRow) => {
    const points = reduceSignal(signal, start, start + span, buckets);
    return points.map((p, i) => `${i ? 'L' : 'M'}${toX(p.time, start, span).toFixed(2)},${toY(p.value, channel).toFixed(2)}`).join(' ');
  }, [start, span, buckets]);
  const { values, pending } = useChannelWork(rows, work, active);
  return <g clipPath={`url(#${clipId})`} aria-busy={pending}>
    {rows.map(({ channel }) => {
      const path = values.get(channel.id);
      return path ? <path key={channel.id} d={path} data-testid={`scope-trace-${channel.id}`} data-series={channel.id} fill="none" stroke={channel.color} strokeWidth="1.7" strokeDasharray={dash(channel.lineStyle)} vectorEffect="non-scaling-stroke" /> : null;
    })}
  </g>;
});

export function Oscilloscope({ document: circuit, result, stale, onAdd, onRemove, onUpdate, onUpdateMany, onPickProbe, activeProbe, active = true, onTimeInspect, initialTimeDiv, onViewChange }: OscilloscopeProps) {
  const [channelsOpen, setChannelsOpen] = useState(true);
  const [timeDiv, setTimeDiv] = useState<number | null>(initialTimeDiv ?? null);
  const [viewStart, setViewStart] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [cursorsOn, setCursorsOn] = useState(false);
  const [cursorA, setCursorA] = useState<number | null>(null);
  const [cursorB, setCursorB] = useState<number | null>(null);
  const [cursorToSet, setCursorToSet] = useState<'a' | 'b'>('a');
  const [measurementRange, setMeasurementRange] = useState<'all' | 'view'>('all');
  const [measurementsOpen, setMeasurementsOpen] = useState(false);
  const [autoScalePending, setAutoScalePending] = useState(false);
  const drag = useRef<{ x: number; start: number; kind: 'pan' | 'a' | 'b'; moved: boolean } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = `scope-${useId().replace(/:/g, '')}`;
  const signals = useMemo(() => !active || stale ? new Map<string, Signal>() : createSignals(circuit, result), [circuit, result, stale, active]);
  const firstSignal = signals.values().next().value as Signal | undefined;
  const isDC = firstSignal?.dc ?? (result != null && !('analysis' in result));
  const extentStart = firstSignal?.times[0] ?? 0;
  const extentEnd = firstSignal?.times[firstSignal.times.length - 1] ?? 1;
  const defaultDiv = Math.max((extentEnd - extentStart) / 10, 1e-12);
  const effectiveDiv = timeDiv ?? defaultDiv;
  const start = viewStart ?? extentStart, span = effectiveDiv * 10;
  const viewListener = useRef(onViewChange);
  viewListener.current = onViewChange;
  useEffect(() => { viewListener.current?.({ timeDiv, start, span }); }, [timeDiv, start, span]);
  const measurementRows = useMemo(() => circuit.channels.flatMap(channel => {
    const signal = signals.get(channel.id);
    return signal ? [{ channel, signal }] : [];
  }), [circuit.channels, signals]);
  const rows = useMemo(() => measurementRows.filter(row => row.channel.visible), [measurementRows]);
  const fullMeasurementWork = useCallback(({ signal }: DrawRow) => measure(signal), []);
  const fullMeasurements = useChannelWork(measurementsOpen ? measurementRows : rows, fullMeasurementWork, active && (measurementsOpen || autoScalePending));
  const windowMeasurementWork = useCallback(({ signal }: DrawRow) => measure(signal, start, start + span), [start, span]);
  const windowMeasurements = useChannelWork(measurementRows, windowMeasurementWork, active && measurementsOpen && measurementRange === 'view');
  const measurementState = measurementRange === 'view' ? windowMeasurements : fullMeasurements;
  const measurements = measurementState.values;
  const options = useMemo(() => [
    ...circuit.components.flatMap(component => getDefinition(component.kind).pins.map(pin => ({ value: targetValue({ type: 'pin', componentId: component.id, pinId: pin.id }), label: `${component.label} · ${pin.label}` }))),
    ...circuit.junctions.map((junction, index) => ({ value: targetValue({ type: 'junction', junctionId: junction.id }), label: `Düğüm ${index + 1}` })),
    ...circuit.wires.map((wire, index) => ({ value: targetValue({ type: 'wire', wireId: wire.id }), label: `Kablo ${index + 1}` })),
  ], [circuit.components, circuit.junctions, circuit.wires]);
  const clampStart = (value: number, nextSpan = span) => Math.max(extentStart - nextSpan, Math.min(extentEnd, value));
  const zoom = (factor: number, anchor = start + span / 2) => {
    const next = Math.max(defaultDiv / 10000, Math.min(defaultDiv * 100, effectiveDiv * factor));
    setTimeDiv(next);
    setViewStart(clampStart(anchor - (anchor - start) * next / effectiveDiv, next * 10));
  };
  const reset = () => { setTimeDiv(null); setViewStart(null); setHoverTime(null); };
  const autoScale = () => { reset(); setAutoScalePending(true); };
  useEffect(() => {
    if (!autoScalePending || fullMeasurements.pending || !active) return;
    const updates = rows.flatMap(({ channel }) => {
      const values = fullMeasurements.values.get(channel.id);
      return values ? [{ id: channel.id, patch: { voltsPerDiv: Math.max(values.peakToPeak / 6, Math.abs(values.mean) / 4, 1e-6), offset: values.min / 2 + values.max / 2 } }] : [];
    });
    setAutoScalePending(false);
    if (onUpdateMany) onUpdateMany(updates);
    else updates.forEach(update => onUpdate(update.id, update.patch));
  }, [autoScalePending, fullMeasurements.pending, fullMeasurements.values, rows, active, onUpdateMany, onUpdate]);
  const eventTime = (event: { clientX: number }) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect?.width) return null;
    const x = (event.clientX - rect.left) / rect.width * WIDTH;
    return start + Math.max(0, Math.min(1, (x - LEFT) / PLOT_WIDTH)) * span;
  };
  const setCursor = (which: 'a' | 'b', time: number) => which === 'a' ? setCursorA(time) : setCursorB(time);
  const pointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const cursor = (event.target as Element).getAttribute('data-cursor');
    drag.current = { x: event.clientX, start, kind: cursorsOn && (cursor === 'a' || cursor === 'b') ? cursor : 'pan', moved: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const pointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const time = eventTime(event);
    if (time !== null) setHoverTime(time);
    const active = drag.current;
    if (!active) return;
    if (Math.abs(event.clientX - active.x) > 3) active.moved = true;
    if (active.kind !== 'pan') { if (time !== null) setCursor(active.kind, time); return; }
    if (active.moved) {
      const width = svgRef.current?.getBoundingClientRect().width ?? WIDTH;
      setViewStart(clampStart(active.start - (event.clientX - active.x) / Math.max(1, width) * WIDTH / PLOT_WIDTH * span));
    }
  };
  const pointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.kind === 'pan' && !drag.current.moved && cursorsOn && !isDC) {
      const time = eventTime(event);
      if (time !== null) { setCursor(cursorToSet, time); setCursorToSet(cursorToSet === 'a' ? 'b' : 'a'); }
    }
    drag.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const wheelHandler = useRef<(event: WheelEvent) => void>(() => {});
  wheelHandler.current = event => {
    if (!active || !rows.length) return;
    event.preventDefault();
    zoom(event.deltaY > 0 ? 1.2 : 1 / 1.2, eventTime(event) ?? undefined);
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const wheel = (event: WheelEvent) => wheelHandler.current(event);
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => svg.removeEventListener('wheel', wheel);
  }, []);
  const sampleCount = (measurementsOpen ? measurementRows : rows).reduce((sum, row) => sum + row.signal.times.length, 0);
  const deltaT = cursorA !== null && cursorB !== null ? cursorB - cursorA : null;
  const emptyReason = stale ? 'Devre değişti; sonuçları yeniden hesaplayın.' : result?.status === 'failed' ? 'Simülasyon başarısız. Geçerli grafik yok.' : result?.status === 'cancelled' ? 'Simülasyon tamamlanmadı. Kısmi sonuçlar grafikte gösterilmiyor.' : !result ? 'Geçerli simülasyon sonucunu ve iki prob bağlantısını bekliyor.' : 'Görünür bir kanala pozitif ve negatif prob bağlayın.';
  return <section className="cm-oscilloscope" aria-label="Dinamik osiloskop" onKeyDown={event => event.stopPropagation()}>
    <div className="cm-scope-toolbar">
      <button className="cm-button" aria-expanded={channelsOpen} onClick={() => setChannelsOpen(value => !value)}>{channelsOpen ? 'Kanalları daralt' : 'Kanalları aç'} ({circuit.channels.length})</button>
      <button className="cm-button cm-scope-add" onClick={onAdd}>+ Kanal ekle</button>
      <label className="cm-scope-inline">{isDC ? 'DC görünüm/div' : 'Time/div (s)'}<NumericField label="Time/div (s)" value={effectiveDiv} positive time onValue={setTimeDiv} /></label>
      <button className="cm-button" disabled={!rows.length || autoScalePending} onClick={autoScale}>{autoScalePending ? 'Ölçek hesaplanıyor…' : 'Otomatik ölçek'}</button>
      <button className="cm-button" onClick={reset}>Görünümü sıfırla</button>
      <button className="cm-button" aria-label="Grafiği yakınlaştır" disabled={!rows.length} onClick={() => zoom(.5)}>+</button>
      <button className="cm-button" aria-label="Grafiği uzaklaştır" disabled={!rows.length} onClick={() => zoom(2)}>−</button>
      <label className="cm-scope-check"><input type="checkbox" aria-label="İmleçleri göster" checked={cursorsOn} disabled={isDC} onChange={event => { setCursorsOn(event.target.checked); if (cursorA === null) setCursorA(start + span / 3); if (cursorB === null) setCursorB(start + 2 * span / 3); }} />İmleçler</label>
      <button className="cm-button" aria-expanded={measurementsOpen} onClick={() => setMeasurementsOpen(value => !value)}>Ölçümler</button>
    </div>
    <div className="cm-scope-body">
      {channelsOpen && <aside className="cm-scope-manager" aria-label="Osiloskop kanalları">
        {circuit.channels.map(channel => <div className="cm-scope-channel" key={channel.id} style={{ borderLeftColor: channel.color }}>
          <div className="cm-scope-channel-title">
            <input type="checkbox" aria-label={`${channel.name} görünür`} checked={channel.visible} onChange={event => onUpdate(channel.id, { visible: event.target.checked })} />
            <input type="color" aria-label={`${channel.name} kanal rengi`} value={channel.color} onChange={event => onUpdate(channel.id, { color: event.target.value })} />
            <ChannelName channel={channel} onUpdate={onUpdate} />
            <button className="cm-button" aria-label={`${channel.name} kanalını sil`} onClick={() => onRemove(channel.id)}>×</button>
          </div>
          <div className="cm-scope-channel-scales">
            <label>V/div<NumericField label={`${channel.name} V/div`} value={channel.voltsPerDiv} positive onValue={value => onUpdate(channel.id, { voltsPerDiv: value })} /></label>
            <label>Merkez (V)<NumericField label={`${channel.name} dikey konum (V)`} value={channel.offset} onValue={value => onUpdate(channel.id, { offset: value })} /></label>
            <label className="cm-scope-style-label">Çizgi<select aria-label={`${channel.name} çizgi stili`} value={channel.lineStyle} onChange={event => onUpdate(channel.id, { lineStyle: event.target.value as ScopeChannel['lineStyle'] })}><option value="solid">Düz</option><option value="dashed">Kesikli</option><option value="dotted">Noktalı</option></select></label>
          </div>
          {(['positive', 'negative'] as const).map(polarity => <div className={`cm-scope-probe cm-scope-probe-${polarity}`} key={polarity}>
            <button className="cm-button" aria-label={`${channel.name} ${polarity === 'positive' ? 'pozitif' : 'negatif'} probu tuvalden bağla`} aria-pressed={activeProbe?.id === channel.id && activeProbe.polarity === polarity} title="Seçin, ardından tuvalde pin, kablo veya düğüme tıklayın" onClick={() => onPickProbe(channel.id, polarity)}>{polarity === 'positive' ? '+' : '−'}</button>
            <select aria-label={`${channel.name} ${polarity === 'positive' ? 'pozitif' : 'negatif'} prob`} value={targetValue(channel[polarity])} onChange={event => onUpdate(channel.id, { [polarity]: event.target.value ? JSON.parse(event.target.value) as ProbeTarget : null })}>
              <option value="">Bağlı değil</option>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <button className="cm-button" aria-label={`${channel.name} ${polarity === 'positive' ? 'pozitif' : 'negatif'} prob bağlantısını kaldır`} disabled={!channel[polarity]} onClick={() => onUpdate(channel.id, { [polarity]: null })}>×</button>
          </div>)}
          <span className="cm-scope-channel-status">{signals.has(channel.id) ? `${channel.visible ? 'Ölçüyor' : 'Gizli'} · V(+) − V(−)` : channel.positive && channel.negative ? 'Geçerli sonuç bekleniyor' : 'İki prob bağlantısı gerekli'}</span>
        </div>)}
        {!circuit.channels.length && <p className="cm-scope-note">Ölçüm için kanal ekleyin.</p>}
        <p className="cm-scope-note">CircuitMath ideal, bağımsız diferansiyel ölçer. Gerçek fiziksel osiloskoplarda kanalların toprak uçları ortak olabilir.</p>
      </aside>}
      <div className="cm-scope-display">
        {sampleCount > 200000 && <p className="cm-scope-warning" role="status">{measurementsOpen ? measurementRows.length : rows.length} kanal · {sampleCount.toLocaleString('tr-TR')} örnek değeri. Çizim tepe/çukur korunarak azaltılır; ölçümler ham veriyi kullanır. Okunabilirlik için kanalları gizleyebilirsiniz.</p>}
        <div className="cm-scope-plot-wrap">
          <svg ref={svgRef} className="cm-scope-plot" role="img" aria-label="Osiloskop grafiği" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" tabIndex={0}
            onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { drag.current = null; }} onPointerLeave={() => { if (!drag.current) setHoverTime(null); }}
            onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setViewStart(clampStart(start + (event.key === 'ArrowLeft' ? -effectiveDiv : effectiveDiv))); } if (event.key === '+' || event.key === '=') zoom(.5); if (event.key === '-') zoom(2); }}>
            <title>Bağımsız diferansiyel kanal grafikleri. Yatay sürükleyerek kaydırın; tekerlek veya +/− ile yakınlaştırın.</title>
            <defs><clipPath id={clipId}><rect x={LEFT} y={TOP} width={PLOT_WIDTH} height={PLOT_HEIGHT} /></clipPath></defs>
            {Array.from({ length: 11 }, (_, i) => <g key={`x${i}`}><line className={`cm-scope-grid ${i === 5 ? 'is-axis' : ''}`} x1={LEFT + i * PLOT_WIDTH / 10} x2={LEFT + i * PLOT_WIDTH / 10} y1={TOP} y2={BOTTOM} /><text className="cm-scope-axis-text" x={LEFT + i * PLOT_WIDTH / 10} y={BOTTOM + 20} textAnchor="middle">{Number((start + span * i / 10).toPrecision(3))}</text></g>)}
            {Array.from({ length: 9 }, (_, i) => <g key={`y${i}`}><line className={`cm-scope-grid ${i === 4 ? 'is-axis' : ''}`} x1={LEFT} x2={RIGHT} y1={TOP + i * PLOT_HEIGHT / 8} y2={TOP + i * PLOT_HEIGHT / 8} /><text className="cm-scope-axis-text" x={LEFT - 8} y={TOP + i * PLOT_HEIGHT / 8 + 4} textAnchor="end">{4 - i}</text></g>)}
            <text className="cm-scope-axis-text" x={LEFT} y={13}>div · her kanalın V/div ölçeği aşağıda</text>
            <text className="cm-scope-axis-text" x={RIGHT} y={HEIGHT - 5} textAnchor="end">{isDC ? 'DC sabit görünüm · yatay eksen fiziksel zaman değildir' : 'Zaman (s)'}</text>
            <Traces rows={rows} start={start} span={span} clipId={clipId} active={active} />
            {hoverTime !== null && rows.length > 0 && <line className="cm-scope-hover" x1={toX(hoverTime, start, span)} x2={toX(hoverTime, start, span)} y1={TOP} y2={BOTTOM} />}
            {cursorsOn && !isDC && ([['a', cursorA], ['b', cursorB]] as const).map(([key, time]) => time !== null && time >= start && time <= start + span ? <g key={key}><line data-cursor={key} className="cm-scope-cursor" x1={toX(time, start, span)} x2={toX(time, start, span)} y1={TOP} y2={BOTTOM} /><text className="cm-scope-cursor-label" x={toX(time, start, span) + 5} y={TOP + 15}>{key.toUpperCase()}</text></g> : null)}
          </svg>
          {!rows.length && <div className="cm-scope-blank" data-testid="scope-empty"><strong>Henüz sinyal yok</strong><span>{emptyReason}</span></div>}
        </div>
        <div className="cm-scope-readout" aria-label="Kanal ölçekleri ve imleç değerleri">
          <span>{isDC ? 'DC sabit gerilim' : hoverTime === null ? 'Grafik üzerinde gezinin · doğrusal interpolasyon' : `t = ${fmt(hoverTime, 's')}`}</span>
          {rows.map(({ channel, signal }) => <span key={channel.id} className="cm-scope-legend-item" style={{ color: channel.color }}><i style={{ borderTopStyle: channel.lineStyle === 'solid' ? 'solid' : channel.lineStyle === 'dashed' ? 'dashed' : 'dotted' }} />{channel.name}: {fmt(channel.voltsPerDiv, 'V/div')} · merkez {fmt(channel.offset, 'V')} · {fmt(channel.offset - 4 * channel.voltsPerDiv, 'V')}…{fmt(channel.offset + 4 * channel.voltsPerDiv, 'V')}{hoverTime !== null ? ` · ${fmt(sampleAt(signal, hoverTime), 'V')}` : ''}</span>)}
        </div>
        {cursorsOn && !isDC && <div className="cm-scope-cursor-controls">
          <span>Grafiğe tıklayın veya imleci sürükleyin:</span>
          {(['a', 'b'] as const).map(key => <label key={key}><button className="cm-button" aria-label={`İmleç ${key.toUpperCase()} konumlandır`} aria-pressed={cursorToSet === key} onClick={() => setCursorToSet(key)}>{key.toUpperCase()}</button><NumericField label={`İmleç ${key.toUpperCase()} zamanı (s)`} value={(key === 'a' ? cursorA : cursorB) ?? start} onValue={value => setCursor(key, value)} /><span>s</span></label>)}
          {onTimeInspect && <><button className="cm-button" disabled={cursorA === null || !rows.length} onClick={() => { if (cursorA !== null) onTimeInspect(cursorA); }}>A zamanını matematikte incele</button><button className="cm-button" disabled={cursorB === null || !rows.length} onClick={() => { if (cursorB !== null) onTimeInspect(cursorB); }}>B zamanını matematikte incele</button></>}
          <span>Δt = {fmt(deltaT, 's')} · 1/|Δt| = {fmt(deltaT === null || deltaT === 0 ? null : 1 / Math.abs(deltaT), 'Hz')} (imleç aralığı)</span>
          {rows.map(({ channel, signal }) => { const a = cursorA === null ? null : sampleAt(signal, cursorA), b = cursorB === null ? null : sampleAt(signal, cursorB); return <span key={channel.id} style={{ color: channel.color }}>{channel.name}: A={fmt(a, 'V')} · B={fmt(b, 'V')} · ΔV={fmt(a === null || b === null ? null : b - a, 'V')}</span>; })}
        </div>}
        {measurementsOpen && <div className="cm-scope-measurements">
          <label>Ölçüm aralığı<select aria-label="Ölçüm aralığı" value={measurementRange} onChange={event => setMeasurementRange(event.target.value as 'all' | 'view')}><option value="all">Tüm simülasyon</option><option value="view">Görünür zaman aralığı</option></select></label>
          <p>{isDC ? 'DC çalışma noktası; zaman/frekans ölçümü yoktur.' : 'Zaman ağırlıklı, parçalı doğrusal integrasyon · RMS DC bileşenini içerir · grafik azaltmasından bağımsız.'}</p>
          {measurementState.pending && <p role="status">Kanal ölçümleri hesaplanıyor…</p>}
          <table><thead><tr><th>Kanal / aralık</th><th>Min (V)</th><th>Max (V)</th><th>Vpp (V)</th><th>Ortalama (V)</th><th>RMS (V)</th><th>Frekans (Hz)</th><th>Periyot (s)</th></tr></thead><tbody>{measurementRows.map(({ channel }) => { const m = measurements.get(channel.id); return <tr key={channel.id}><th style={{ color: channel.color }}>{channel.name}{!channel.visible && ' (gizli)'}{m && !isDC && <small>{fmt(m.start, 's')}…{fmt(m.end, 's')}</small>}</th><td>{fmt(m?.min)}</td><td>{fmt(m?.max)}</td><td>{fmt(m?.peakToPeak)}</td><td>{fmt(m?.mean)}</td><td>{fmt(m?.rms)}</td><td>{fmt(m?.frequency)}</td><td>{fmt(m?.period)}</td></tr>; })}</tbody></table>
        </div>}
      </div>
    </div>
  </section>;
}
