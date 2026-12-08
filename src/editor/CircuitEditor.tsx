import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ComponentSymbol } from '../components/ComponentSymbol';
import { PropertiesForm } from '../components/PropertiesForm';
import { labelLayout } from '../components/labelLayout';
import { CATALOG, formatParameter, getDefinition, rotatePoint } from '../domain/catalog';
import { endpointKey, endpointPosition, moveComponents, pinEndpoint, probePosition, snap, wirePoints } from '../domain/document';
import type { ComponentKind, Endpoint, Point, ProbeTarget } from '../domain/types';
import type { CircuitEditorController } from '../state/useCircuitEditor';
import './editor.css';

interface CircuitEditorProps {
  controller: CircuitEditorController;
  activeProbe?: { id: string; polarity: 'positive' | 'negative' } | null;
  onConnectProbe?: (target: ProbeTarget) => void;
  onPickProbe?: (id: string, polarity: 'positive' | 'negative') => void;
  onCancelProbe?: () => void;
  /** Saved canvas view; when given, the circuit is not auto-fitted. */
  initialViewport?: Viewport | null;
  onViewportChange?: (viewport: Viewport) => void;
}
export interface Viewport { x: number; y: number; zoom: number }
type Drag = { kind: 'move'; start: Point; screen: Point; ids: string[]; clickedId: string; shifted: boolean } | { kind: 'pan'; screen: Point; view: Viewport } | { kind: 'select'; start: Point; additive: boolean };
interface ContextMenu { x: number; y: number; wireId?: string; world: Point }

const pathFor = (points: Point[]) => points.map((p, index) => `${index ? 'L' : 'M'}${p.x} ${p.y}`).join(' ');
const isFormTarget = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest('input,textarea,select,[contenteditable="true"],[role="dialog"],[role="separator"],[role="tablist"],.cm-oscilloscope'));

export function CircuitEditor({ controller, activeProbe, onConnectProbe, onPickProbe, onCancelProbe, initialViewport, onViewportChange }: CircuitEditorProps) {
  const { document: circuit, selection } = controller;
  const host = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [viewport, setViewport] = useState<Viewport>(() => initialViewport ?? { x: 0, y: 0, zoom: 1 });
  const [dimensions, setDimensions] = useState({ width: 900, height: 500 });
  const fitted = useRef(!!initialViewport);
  const viewportListener = useRef(onViewportChange);
  viewportListener.current = onViewportChange;
  useEffect(() => { viewportListener.current?.(viewport); }, [viewport]);
  const [moveDelta, setMoveDelta] = useState<Point | null>(null);
  const [box, setBox] = useState<{ start: Point; end: Point } | null>(null);
  const [wireStart, setWireStart] = useState<Endpoint | null>(null);
  const [waypoints, setWaypoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point>({ x: 0, y: 0 });
  const [propertiesId, setPropertiesId] = useState<string | null>(null);
  const [context, setContext] = useState<ContextMenu | null>(null);
  const [message, setMessage] = useState('');
  const drag = useRef<Drag | null>(null);
  const lastDelta = useRef<Point>({ x: 0, y: 0 });
  const moved = useRef(false);
  const spaceHeld = useRef(false);
  const patternId = `cm-grid-${useId().replace(/:/g, '')}`;
  const preview = moveDelta && drag.current?.kind === 'move' ? moveComponents(circuit, drag.current.ids, moveDelta) : circuit;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) {
        setDimensions({ width: rect.width, height: rect.height });
        if (!fitted.current && circuit.components.length) {
          fitted.current = true;
          const points = [...circuit.components.map(c => c.position), ...circuit.junctions.map(j => j.position)];
          const left = Math.min(...points.map(p => p.x)) - 90, top = Math.min(...points.map(p => p.y)) - 75;
          const width = Math.max(...points.map(p => p.x)) + 90 - left, height = Math.max(...points.map(p => p.y)) + 75 - top;
          const zoom = Math.max(.25, Math.min(1, rect.width / width, rect.height / height));
          setViewport({ zoom, x: (rect.width - width * zoom) / 2 - left * zoom, y: (rect.height - height * zoom) / 2 - top * zoom });
        }
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      setViewport(old => {
        const zoom = Math.max(.25, Math.min(3, old.zoom * Math.exp(-event.deltaY * .0015)));
        const ratio = zoom / old.zoom;
        return { zoom, x: point.x - (point.x - old.x) * ratio, y: point.y - (point.y - old.y) * ratio };
      });
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  const cancelWire = () => { setWireStart(null); setWaypoints([]); };
  useEffect(() => {
    if (wireStart && !endpointPosition(circuit, wireStart)) cancelWire();
    if (propertiesId && !circuit.components.some(c => c.id === propertiesId)) setPropertiesId(null);
  }, [circuit, wireStart, propertiesId]);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isFormTarget(event.target)) return;
      // Buttons keep their Enter/Space behavior; global editing shortcuts still work.
      const key = event.key.toLowerCase(), modified = event.ctrlKey || event.metaKey;
      if (key === 'escape') { onCancelProbe?.(); cancelWire(); setPropertiesId(null); setContext(null); setMessage(''); drag.current = null; setMoveDelta(null); setBox(null); }
      if (event.code === 'Space' && !(event.target instanceof Element && event.target.closest('button'))) { event.preventDefault(); spaceHeld.current = true; }
      if (modified && key === 'z') { event.preventDefault(); cancelWire(); setPropertiesId(null); event.shiftKey ? controller.redo() : controller.undo(); }
      else if (modified && key === 'y') { event.preventDefault(); cancelWire(); setPropertiesId(null); controller.redo(); }
      else if (modified && key === 'c') { event.preventDefault(); controller.copy(); setMessage('Seçim kopyalandı.'); }
      else if (modified && key === 'v') { event.preventDefault(); controller.paste(); setPropertiesId(null); }
      else if (modified && key === 'a') { event.preventDefault(); controller.setSelection([...circuit.components.map(c => c.id), ...circuit.junctions.map(j => j.id)]); }
      else if (key === 'delete' || key === 'backspace') { event.preventDefault(); controller.removeSelection(); setPropertiesId(null); cancelWire(); }
      else if (key === 'r' && !modified) { event.preventDefault(); controller.rotateSelection(); setPropertiesId(null); }
      else if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key) && selection.length && !(event.target instanceof Element && event.target.closest('[role="tab"]'))) {
        event.preventDefault(); controller.moveComponents(selection, { x: key === 'arrowleft' ? -20 : key === 'arrowright' ? 20 : 0, y: key === 'arrowup' ? -20 : key === 'arrowdown' ? 20 : 0 });
      }
    };
    const keyup = (event: KeyboardEvent) => { if (event.code === 'Space') spaceHeld.current = false; };
    const blur = () => { spaceHeld.current = false; };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', keydown); window.removeEventListener('keyup', keyup); window.removeEventListener('blur', blur); };
  }, [controller, circuit, selection, onCancelProbe]);

  const localPoint = (clientX: number, clientY: number): Point => {
    const rect = svg.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  };
  const worldPoint = (clientX: number, clientY: number): Point => {
    const point = localPoint(clientX, clientY);
    return { x: (point.x - viewport.x) / viewport.zoom, y: (point.y - viewport.y) / viewport.zoom };
  };
  const capture = (event: ReactPointerEvent) => { svg.current?.setPointerCapture?.(event.pointerId); };
  const zoomAt = (zoom: number, point = { x: dimensions.width / 2, y: dimensions.height / 2 }) => {
    setViewport(old => {
      const next = Math.max(.25, Math.min(3, zoom));
      const ratio = next / old.zoom;
      return { zoom: next, x: point.x - (point.x - old.x) * ratio, y: point.y - (point.y - old.y) * ratio };
    });
  };

  const startBackground = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button === 2) return;
    setContext(null); setPropertiesId(null);
    if (event.button === 1 || spaceHeld.current) {
      event.preventDefault(); drag.current = { kind: 'pan', screen: { x: event.clientX, y: event.clientY }, view: viewport }; capture(event); return;
    }
    if (event.button !== 0) return;
    const point = worldPoint(event.clientX, event.clientY);
    if (wireStart) { setWaypoints(points => [...points, snap(point)]); return; }
    drag.current = { kind: 'select', start: point, additive: event.shiftKey };
    setBox({ start: point, end: point });
    moved.current = false; capture(event);
  };
  const startComponent = (event: ReactPointerEvent<SVGGElement>, id: string) => {
    if (event.button === 1 || spaceHeld.current) return;
    event.stopPropagation();
    if (event.button !== 0 || wireStart) return;
    setContext(null); setPropertiesId(null);
    const selected = event.shiftKey ? (selection.includes(id) ? selection.filter(item => item !== id) : [...selection, id]) : (selection.includes(id) ? selection : [id]);
    controller.setSelection(selected);
    drag.current = { kind: 'move', ids: selected, clickedId: id, start: worldPoint(event.clientX, event.clientY), screen: { x: event.clientX, y: event.clientY }, shifted: event.shiftKey };
    moved.current = false; lastDelta.current = { x: 0, y: 0 }; capture(event);
  };
  const pointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const point = worldPoint(event.clientX, event.clientY);
    setCursor(snap(point));
    const active = drag.current;
    if (!active) return;
    if (active.kind === 'pan') {
      setViewport({ ...active.view, x: active.view.x + event.clientX - active.screen.x, y: active.view.y + event.clientY - active.screen.y });
    } else if (active.kind === 'move') {
      if (Math.hypot(event.clientX - active.screen.x, event.clientY - active.screen.y) > 3) moved.current = true;
      lastDelta.current = snap({ x: point.x - active.start.x, y: point.y - active.start.y });
      setMoveDelta(lastDelta.current);
    } else { moved.current = Math.hypot(point.x - active.start.x, point.y - active.start.y) > 3; setBox({ start: active.start, end: point }); }
  };
  const pointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const active = drag.current;
    if (!active) return;
    if (active.kind === 'move') {
      if (moved.current) controller.moveComponents(active.ids, lastDelta.current);
      else if (!active.shifted) setPropertiesId(active.clickedId);
    } else if (active.kind === 'select') {
      const end = worldPoint(event.clientX, event.clientY), minX = Math.min(active.start.x, end.x), maxX = Math.max(active.start.x, end.x), minY = Math.min(active.start.y, end.y), maxY = Math.max(active.start.y, end.y);
      const inside = (point: Point) => point.x >= minX && point.x <= maxX && point.y >= minY && point.y <= maxY;
      const ids = moved.current ? [...circuit.components.filter(c => inside(c.position)).map(c => c.id), ...circuit.junctions.filter(j => inside(j.position)).map(j => j.id)] : [];
      controller.setSelection(active.additive ? [...new Set([...selection, ...ids])] : ids);
    }
    drag.current = null; setMoveDelta(null); setBox(null);
    if (svg.current?.hasPointerCapture?.(event.pointerId)) svg.current.releasePointerCapture(event.pointerId);
  };
  const finishEndpoint = (endpoint: Endpoint) => {
    setPropertiesId(null); setContext(null);
    if (activeProbe) { cancelWire(); onConnectProbe?.(endpoint); return; }
    if (!wireStart) { setWireStart(endpoint); setWaypoints([]); setCursor(endpointPosition(circuit, endpoint) ?? cursor); }
    else {
      if (endpointKey(wireStart) !== endpointKey(endpoint)) controller.connectPins(wireStart, endpoint, waypoints);
      cancelWire();
    }
  };
  const branch = (wireId: string, point: Point) => {
    const endpoint = controller.branchWire(wireId, snap(point));
    if (wireStart) { controller.connectPins(wireStart, endpoint, waypoints); cancelWire(); }
    else { setWireStart(endpoint); setWaypoints([]); setCursor(point); }
    setContext(null); setPropertiesId(null);
  };
  const selectItem = (id: string, additive: boolean) => controller.setSelection(additive ? selection.includes(id) ? selection.filter(item => item !== id) : [...selection, id] : [id]);
  const keyboardActivate = (event: ReactKeyboardEvent, action: () => void) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); action(); } };
  const selectedComponent = circuit.components.find(c => c.id === propertiesId);
  const propertyX = selectedComponent ? selectedComponent.position.x * viewport.zoom + viewport.x + 65 : 0;
  const propertyY = selectedComponent ? selectedComponent.position.y * viewport.zoom + viewport.y - 40 : 0;
  const wireOrigin = wireStart && endpointPosition(preview, wireStart);
  const selectionBounds = box ? { x: Math.min(box.start.x, box.end.x), y: Math.min(box.start.y, box.end.y), width: Math.abs(box.end.x - box.start.x), height: Math.abs(box.end.y - box.start.y) } : null;
  const probeSlots = new Map<string, number>();

  return <div className="cm-editor" ref={host} data-testid="circuit-editor" onContextMenu={event => event.preventDefault()}>
    <div className="cm-editor-toolbar" role="toolbar" aria-label="Devre düzenleme araçları">
      <span className="cm-editor-mode">{wireStart ? 'Kablo çiziliyor' : 'Seçim'}</span>
      <span className="cm-editor-tool-divider" />
      <button className="cm-button" aria-label="Seçimi döndür" title="Döndür (R)" disabled={!selection.some(id => circuit.components.some(c => c.id === id))} onClick={() => { controller.rotateSelection(); setPropertiesId(null); }}>↻ Döndür</button>
      <button className="cm-button" aria-label="Seçimi kopyala" title="Kopyala (Ctrl+C)" disabled={!selection.length} onClick={controller.copy}>Kopyala</button>
      <button className="cm-button" aria-label="Yapıştır" title="Yapıştır (Ctrl+V)" disabled={!controller.clipboardAvailable} onClick={() => { controller.paste(); setPropertiesId(null); }}>Yapıştır</button>
      <button className="cm-button" aria-label="Seçimi sil" title="Sil (Delete)" disabled={!selection.length} onClick={() => { controller.removeSelection(); setPropertiesId(null); cancelWire(); }}>Sil</button>
      {wireStart && <button className="cm-button" onClick={cancelWire}>Kabloyu iptal et</button>}
      <span className="cm-editor-grid-note">20 birim ızgara</span>
    </div>
    <svg ref={svg} className={`cm-editor-svg ${wireStart ? 'is-wiring' : ''}`} data-testid="editor-canvas" role="application" aria-label="Devre çizim tuvali" tabIndex={0}
      onPointerDown={startBackground} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={() => { drag.current = null; setMoveDelta(null); setBox(null); }}
      onDragOver={event => { if (event.dataTransfer.types.includes('application/circuitmath-component')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } }}
      onDrop={event => { event.preventDefault(); const kind = event.dataTransfer.getData('application/circuitmath-component'); if (CATALOG.some(item => item.kind === kind)) { controller.addComponent(kind as ComponentKind, worldPoint(event.clientX, event.clientY)); setPropertiesId(null); } }}
      onContextMenu={event => { event.preventDefault(); setPropertiesId(null); const point = localPoint(event.clientX, event.clientY); setContext({ ...point, world: worldPoint(event.clientX, event.clientY) }); }}>
      <defs><pattern id={patternId} x={viewport.x % (20 * viewport.zoom)} y={viewport.y % (20 * viewport.zoom)} width={20 * viewport.zoom} height={20 * viewport.zoom} patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r=".8" fill="var(--dot)" /></pattern></defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      <g transform={`translate(${viewport.x} ${viewport.y}) scale(${viewport.zoom})`}>
        {preview.wires.map(wire => <g key={wire.id} className={`cm-editor-wire ${selection.includes(wire.id) ? 'is-selected' : ''}`}>
          <path d={pathFor(wirePoints(preview, wire.id))} className="cm-wire-visible" />
          <path d={pathFor(wirePoints(preview, wire.id))} className="cm-wire-hit" data-testid={`wire-${wire.id}`} role="button" aria-label={`Kablo ${wire.id}`} tabIndex={0}
            onPointerDown={event => { if (event.button !== 1 && !spaceHeld.current) event.stopPropagation(); }}
            onClick={event => { event.stopPropagation(); if (activeProbe) { cancelWire(); onConnectProbe?.({ type: 'wire', wireId: wire.id }); } else if (wireStart) branch(wire.id, worldPoint(event.clientX, event.clientY)); else { selectItem(wire.id, event.shiftKey); setPropertiesId(null); setContext(null); } }}
            onDoubleClick={event => { event.stopPropagation(); if (!wireStart) branch(wire.id, worldPoint(event.clientX, event.clientY)); }}
            onKeyDown={event => keyboardActivate(event, () => activeProbe ? onConnectProbe?.({ type: 'wire', wireId: wire.id }) : selectItem(wire.id, event.shiftKey))}
            onContextMenu={event => { event.preventDefault(); event.stopPropagation(); selectItem(wire.id, false); setPropertiesId(null); setContext({ ...localPoint(event.clientX, event.clientY), wireId: wire.id, world: worldPoint(event.clientX, event.clientY) }); }} />
        </g>)}
        {wireOrigin && <path className="cm-wire-preview" d={pathFor([wireOrigin, ...waypoints, { x: cursor.x, y: waypoints.length ? waypoints[waypoints.length - 1].y : wireOrigin.y }, cursor])} />}
        {preview.components.map(component => {
          const definition = getDefinition(component.kind);
          const isSelected = selection.includes(component.id);
          const rotatedPins = definition.pins.map(pin => rotatePoint(pin.position, component.rotation));
          const halfWidth = Math.max(49, ...rotatedPins.map(p => Math.abs(p.x) + 10));
          const halfHeight = Math.max(33, ...rotatedPins.map(p => Math.abs(p.y) + 10));
          const labels = labelLayout(rotatedPins, halfHeight);
          return <g key={component.id} transform={`translate(${component.position.x} ${component.position.y})`} className={`cm-editor-component ${isSelected ? 'is-selected' : ''}`}>
            <g role="button" tabIndex={0} aria-label={`${component.label} ${definition.label}`} data-testid={`component-${component.id}`} onPointerDown={event => startComponent(event, component.id)}
              onKeyDown={event => keyboardActivate(event, () => { controller.setSelection([component.id]); setPropertiesId(component.id); })}
              onContextMenu={event => { event.preventDefault(); event.stopPropagation(); controller.setSelection([component.id]); setPropertiesId(null); setContext({ ...localPoint(event.clientX, event.clientY), world: component.position }); }}>
              <rect className="cm-component-hitbox" x={-halfWidth} y={-halfHeight} width={2 * halfWidth} height={2 * halfHeight} rx="4" />
              <g transform={`rotate(${component.rotation})`}><ComponentSymbol kind={component.kind} parameters={component.parameters} /></g>
              <text x={labels.label.x} y={labels.label.y} textAnchor={labels.label.anchor} className="cm-component-label">{component.label}</text>
              {!!definition.parameters.length && <text x={labels.value.x} y={labels.value.y} textAnchor={labels.value.anchor} className="cm-component-value">{component.kind === 'switch' ? component.parameters.closed ? 'Kapalı' : 'Açık' : formatParameter(component.parameters[definition.parameters[0].key], definition.parameters[0])}</text>}
            </g>
            <g transform={`rotate(${component.rotation})`}>{definition.pins.map(pin => {
              const endpoint = pinEndpoint(component.id, pin.id), active = wireStart && endpointKey(wireStart) === endpointKey(endpoint);
              return <circle key={pin.id} cx={pin.position.x} cy={pin.position.y} r="5" className={`cm-editor-pin ${active ? 'is-active' : ''}`} role="button" tabIndex={0} aria-label={`${component.label} ${pin.label} pini`} data-testid={`pin-${component.id}-${pin.id}`}
                onPointerDown={event => { if (event.button !== 1 && !spaceHeld.current) event.stopPropagation(); }} onClick={event => { event.stopPropagation(); finishEndpoint(endpoint); }} onKeyDown={event => keyboardActivate(event, () => finishEndpoint(endpoint))} />;
            })}</g>
          </g>;
        })}
        {preview.junctions.map(junction => <circle key={junction.id} cx={junction.position.x} cy={junction.position.y} r="5" className={`cm-editor-junction ${selection.includes(junction.id) ? 'is-selected' : ''}`} role="button" tabIndex={0} aria-label={`Bağlantı düğümü ${junction.id}`} data-testid={`junction-${junction.id}`}
          onPointerDown={event => { if (event.button !== 1 && !spaceHeld.current) event.stopPropagation(); }} onClick={event => { event.stopPropagation(); if (event.shiftKey) selectItem(junction.id, true); else finishEndpoint({ type: 'junction', junctionId: junction.id }); }}
          onKeyDown={event => keyboardActivate(event, () => finishEndpoint({ type: 'junction', junctionId: junction.id }))} />)}
        {preview.channels.flatMap(channel => (['positive', 'negative'] as const).map(polarity => {
          const target = channel[polarity], point = target ? probePosition(preview, target) : null;
          if (!point) return null;
          const slotKey = `${point.x}:${point.y}:${polarity}`, slot = probeSlots.get(slotKey) ?? 0;
          probeSlots.set(slotKey, slot + 1);
          const sign = polarity === 'positive' ? '+' : '−';
          const direction = polarity === 'positive' ? -1 : 1;
          const labelX = point.x + direction * (40 + Math.floor(slot / 6) * 72);
          const labelY = point.y + (point.y < 130 ? 1 : -1) * (24 + slot % 6 * 20);
          return <g key={`${channel.id}-${polarity}`} className="cm-probe-marker" role="button" tabIndex={0} aria-label={`${channel.name} ${sign} probunu taşı`} onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); cancelWire(); onPickProbe?.(channel.id, polarity); }} onKeyDown={e => keyboardActivate(e, () => onPickProbe?.(channel.id, polarity))}>
            <path d={`M${point.x} ${point.y} L${labelX} ${labelY - 5}`} stroke={channel.color} strokeWidth="1.5" fill="none" />
            <circle cx={point.x} cy={point.y} r="4" fill={polarity === 'positive' ? '#ef4444' : '#111827'} stroke="white" strokeWidth="1" />
            <rect x={labelX - 33} y={labelY - 13} width="66" height="18" rx="4" fill={polarity === 'positive' ? '#b91c1c' : '#111827'} stroke={channel.color} strokeWidth="2" />
            <text x={labelX} y={labelY} textAnchor="middle" fill="white" fontSize="10">{channel.name.slice(0, 8)} {sign}</text><title>{channel.name} {sign} · Taşımak için seçin, sonra yeni bağlantı noktasına tıklayın.</title>
          </g>;
        }))}
        {selectionBounds && <rect {...selectionBounds} className="cm-selection-box" />}
      </g>
    </svg>
    {!circuit.components.length && <div className="cm-editor-empty"><p>Devreni oluşturmaya başla</p><span>Soldan bir komponent sürükle veya tıklayarak ekle.</span></div>}
    <div className="cm-editor-help">{activeProbe ? <>{circuit.channels.find(c => c.id === activeProbe.id)?.name} {activeProbe.polarity === 'positive' ? '+' : '−'} probu: pin, kablo veya düğüme tıkla · Esc iptal <button className="cm-button" onClick={onCancelProbe}>İptal</button></> : wireStart ? 'Bir pine veya kabloya tıkla · Ara nokta için boşluğa tıkla · Esc iptal' : 'Pinlere tıkla: kablo · Kabloya çift tıkla: dal · Shift: çoklu seçim · Orta tuş / Boşluk: taşı'}</div>
    <div className="cm-editor-zoom" aria-label="Tuval görünümü"><button className="cm-button" aria-label="Uzaklaştır" onClick={() => zoomAt(viewport.zoom / 1.2)}>−</button><button className="cm-button" aria-label="Görünümü sıfırla" onClick={() => setViewport({ x: 0, y: 0, zoom: 1 })}>{Math.round(viewport.zoom * 100)}%</button><button className="cm-button" aria-label="Yakınlaştır" onClick={() => zoomAt(viewport.zoom * 1.2)}>+</button></div>
    {!!message && <div className="cm-editor-message" role="status">{message}<button className="cm-button" aria-label="Bildirimi kapat" onClick={() => setMessage('')}>×</button></div>}
    {selectedComponent && <div className="cm-editor-properties" role="dialog" aria-label={`${selectedComponent.label} özellik penceresi`} style={{ left: Math.max(8, Math.min(propertyX, dimensions.width - 302)), top: Math.max(8, Math.min(propertyY, dimensions.height - 330)), maxHeight: Math.max(40, dimensions.height - 16), maxWidth: Math.max(80, dimensions.width - 16) }}>
      <PropertiesForm key={`${selectedComponent.id}-${circuit.revision}`} component={selectedComponent} onApply={parameters => controller.updateComponent(selectedComponent.id, parameters)} onClose={() => setPropertiesId(null)} />
    </div>}
    {context && <div className="cm-editor-context" role="menu" aria-label="Devre bağlam menüsü" style={{ left: Math.max(5, Math.min(context.x, dimensions.width - 180)), top: Math.max(45, Math.min(context.y, dimensions.height - 170)) }}>
      {context.wireId && <button role="menuitem" onClick={() => branch(context.wireId!, context.world)}>Bağlantı dalı oluştur</button>}
      <button role="menuitem" disabled={!selection.some(id => circuit.components.some(c => c.id === id))} onClick={() => { controller.rotateSelection(); setContext(null); }}>Döndür <span>R</span></button>
      <button role="menuitem" disabled={!selection.length} onClick={() => { controller.copy(); setContext(null); }}>Kopyala <span>Ctrl+C</span></button>
      <button role="menuitem" disabled={!controller.clipboardAvailable} onClick={() => { controller.paste(); setContext(null); }}>Yapıştır <span>Ctrl+V</span></button>
      <button role="menuitem" disabled={!selection.length} onClick={() => { controller.removeSelection(); setContext(null); cancelWire(); }}>Sil <span>Del</span></button>
    </div>}
  </div>;
}

export default CircuitEditor;
