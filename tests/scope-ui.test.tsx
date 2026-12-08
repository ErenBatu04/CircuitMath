import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Oscilloscope } from '../src/ui/Oscilloscope';
import { Shell } from '../src/ui/Shell';
import { CircuitEditor } from '../src/editor/CircuitEditor';
import { useCircuitEditor } from '../src/state/useCircuitEditor';
import * as engine from '../src/engine';
import { addChannel, deleteSelection, electricalKey, moveComponents, pinEndpoint, removeChannel, rotateComponents, updateChannel, updateParameters } from '../src/domain/document';
import type { CircuitDocument, ProbeTarget } from '../src/domain/types';
import { dcDocument } from './dc-fixtures';
import { ac, resistor, transientDocument, voltage } from './transient-fixtures';

function fixture(dynamic = false) {
  const doc = dynamic ? transientDocument([ac('V1', 'p', '0', 5, 50), resistor('R1', 'p', '0', 1000)]) : dcDocument([voltage('V1', 'p', '0', 1), resistor('R1', 'p', '0', 1000)]);
  doc.channels = doc.channels.map((channel, i) => ({ ...channel, positive: pinEndpoint('R1', i ? 'b' : 'a'), negative: pinEndpoint('R1', i ? 'a' : 'b') }));
  return doc;
}
function ScopeWorkspace({ initial = fixture(), dynamic = false, shell = false }: { initial?: CircuitDocument; dynamic?: boolean; shell?: boolean }) {
  const [doc, setDoc] = useState(initial);
  const [result] = useState(() => dynamic ? engine.simulateTransient(initial, { startTime: 0, endTime: .1, timeStep: .00005, maxTraceSteps: 0 }) : engine.simulateDC(initial));
  const scope = <Oscilloscope document={doc} result={result} stale={result.simulationRevision !== electricalKey(doc)} onAdd={() => setDoc(addChannel)} onRemove={id => setDoc(doc => removeChannel(doc, id))} onUpdate={(id, patch) => setDoc(doc => updateChannel(doc, id, patch))} onPickProbe={() => {}} activeProbe={null} />;
  return <>
    {shell ? <Shell scope={scope} onRun={() => {}} /> : scope}
    <button onClick={() => setDoc(doc => rotateComponents(moveComponents(doc, ['R1'], { x: 20, y: 20 }), ['R1']))}>Görsel düzeni değiştir</button>
    <button onClick={() => setDoc(doc => updateParameters(doc, 'R1', { resistance: 2000 }))}>Elektriksel değeri değiştir</button>
    <button onClick={() => setDoc(doc => deleteSelection(doc, ['R1']))}>R1 kaldır</button>
    <pre data-testid="scope-document">{JSON.stringify(doc)}</pre>
  </>;
}
const state = (): CircuitDocument => JSON.parse(screen.getByTestId('scope-document').textContent!);
const scope = () => screen.getByRole('region', { name: 'Dinamik osiloskop' });
const trace = (id = state().channels[0].id) => screen.getByTestId(`scope-trace-${id}`);
const near = (actual: number, expected: number, tolerance = 1e-6) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
const inputValue = (input: HTMLElement) => Number((input as HTMLInputElement).value);

describe('Phase 5 oscilloscope UI with real engine results', () => {
  it('adds/removes and edits channels while preserving other channel identities and probes', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace />);
    const original = structuredClone(state().channels[0]);
    await user.click(screen.getByRole('button', { name: '+ Kanal ekle' }));
    expect(state().channels.map(c => c.name)).toEqual(['CH1', 'CH2', 'CH3']);
    const name = screen.getByRole('textbox', { name: 'CH3 kanal adı' });
    fireEvent.change(name, { target: { value: 'Vout' } }); fireEvent.blur(name);
    await waitFor(() => expect(state().channels[2].name).toBe('Vout'));
    fireEvent.change(screen.getByLabelText('Vout kanal rengi'), { target: { value: '#123456' } });
    await user.click(screen.getByRole('checkbox', { name: 'Vout görünür' }));
    expect(state().channels[2]).toMatchObject({ color: '#123456', visible: false });
    await user.click(screen.getByRole('button', { name: 'CH2 kanalını sil' }));
    expect(state().channels[0]).toEqual(original);
    expect(state().channels[1]).toMatchObject({ name: 'Vout', color: '#123456' });
    await user.click(screen.getByRole('button', { name: '+ Kanal ekle' }));
    expect(state().channels[2].name).toBe('CH4');
  });

  it('does not crash or commit an invalid empty channel name while editing', async () => {
    render(<ScopeWorkspace />);
    const field = screen.getByRole('textbox', { name: 'CH1 kanal adı' });
    fireEvent.change(field, { target: { value: '' } }); fireEvent.blur(field);
    expect(state().channels[0].name).toBe('CH1');
    expect(field).toHaveValue('CH1');
  });

  it('accepts negative offsets and scientific scales without committing incomplete number drafts', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace />);
    const offset = screen.getByRole('spinbutton', { name: 'CH1 dikey konum (V)' });
    await user.clear(offset); await user.type(offset, '-');
    expect(state().channels[0].offset).toBe(0);
    await user.type(offset, '1.25'); fireEvent.blur(offset);
    near(state().channels[0].offset, -1.25);
    const volts = screen.getByRole('spinbutton', { name: 'CH1 V/div' });
    await user.clear(volts); await user.type(volts, '1e-');
    expect(state().channels[0].voltsPerDiv).toBe(1);
    await user.type(volts, '3'); fireEvent.blur(volts);
    near(state().channels[0].voltsPerDiv, .001);
    await user.clear(volts); await user.type(volts, '0'); fireEvent.blur(volts);
    near(state().channels[0].voltsPerDiv, .001); near(inputValue(volts), .001);
  });

  it('automatically scales actual channel extrema and centers each channel independently', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace />);
    await waitFor(() => expect(trace()).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Otomatik ölçek' }));
    await waitFor(() => expect(state().channels.map(c => c.offset)).toEqual([1, -1]));
    expect(state().channels.map(c => c.voltsPerDiv)).toEqual([.25, .25]);
    await waitFor(() => expect(trace()).toHaveAttribute('d', expect.stringContaining('150.00')));
    expect(trace(state().channels[1].id)).toHaveAttribute('d', expect.stringContaining('150.00'));
  });

  it('plots actual DC values with independent V/div and vertical center without pretending time elapsed', async () => {
    render(<ScopeWorkspace />);
    await waitFor(() => expect(trace()).toHaveAttribute('d', expect.stringContaining('134.00')));
    expect(trace(state().channels[1].id)).toHaveAttribute('d', expect.stringContaining('166.00'));
    expect(scope()).toHaveTextContent('yatay eksen fiziksel zaman değildir');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'CH1 V/div' }), { target: { value: '1' } });
    await waitFor(() => expect(trace()).toHaveAttribute('d', expect.stringContaining('118.00')));
    expect(trace(state().channels[1].id)).toHaveAttribute('d', expect.stringContaining('166.00'));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'CH1 dikey konum (V)' }), { target: { value: '1' } });
    await waitFor(() => expect(trace()).toHaveAttribute('d', expect.stringContaining('150.00')));
    expect(screen.getByRole('checkbox', { name: 'İmleçleri göster' })).toBeDisabled();
  });

  it('uses one accepted result for newly attached probes, visibility, layout and color edits; electrical edits invalidate it', async () => {
    const initial = fixture(); initial.channels[0].positive = null;
    const user = userEvent.setup(); render(<ScopeWorkspace initial={initial} />);
    const solve = vi.spyOn(engine, 'simulateDC');
    await user.selectOptions(screen.getByRole('combobox', { name: 'CH1 pozitif prob' }), JSON.stringify(pinEndpoint('R1', 'a')));
    await waitFor(() => expect(trace()).toBeInTheDocument());
    await user.click(screen.getByRole('checkbox', { name: 'CH1 görünür' }));
    await waitFor(() => expect(screen.queryByTestId(`scope-trace-${state().channels[0].id}`)).not.toBeInTheDocument());
    await user.click(screen.getByRole('checkbox', { name: 'CH1 görünür' }));
    await user.click(screen.getByRole('button', { name: 'Görsel düzeni değiştir' }));
    await waitFor(() => expect(trace()).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('CH1 kanal rengi'), { target: { value: '#abcdef' } });
    await waitFor(() => expect(trace()).toHaveAttribute('stroke', '#abcdef'));
    expect(solve).not.toHaveBeenCalled(); solve.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Elektriksel değeri değiştir' }));
    await waitFor(() => expect(screen.getByTestId('scope-empty')).toHaveTextContent('yeniden hesaplayın'));
    expect(scope().querySelector('[data-series]')).toBeNull();
  });

  it('disconnects only the requested probe and removes traces when the attachment component is deleted', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace />);
    await waitFor(() => expect(trace()).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'CH1 pozitif prob bağlantısını kaldır' }));
    expect(state().channels[0].positive).toBeNull(); expect(state().channels[0].negative).not.toBeNull();
    await waitFor(() => expect(screen.queryByTestId(`scope-trace-${state().channels[0].id}`)).not.toBeInTheDocument());
    expect(trace(state().channels[1].id)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'R1 kaldır' }));
    expect(state().channels.every(c => c.positive === null && c.negative === null)).toBe(true);
    await waitFor(() => expect(scope().querySelector('[data-series]')).toBeNull());
  });

  it('computes cursor voltage/Δt/ΔV on raw transient samples and preserves physical time through zoom and pan', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace initial={fixture(true)} dynamic />);
    await waitFor(() => expect(trace()).toBeInTheDocument());
    await user.click(screen.getByRole('checkbox', { name: 'İmleçleri göster' }));
    const a = screen.getByRole('spinbutton', { name: 'İmleç A zamanı (s)' }), b = screen.getByRole('spinbutton', { name: 'İmleç B zamanı (s)' });
    fireEvent.change(a, { target: { value: '.005' } }); fireEvent.change(b, { target: { value: '.015' } });
    const controls = a.closest('.cm-scope-cursor-controls')!;
    expect(controls).toHaveTextContent('Δt = 0.01 s'); expect(controls).toHaveTextContent('100 Hz');
    expect(controls).toHaveTextContent('CH1: A=5 V · B=-5 V · ΔV=-10 V');
    await user.click(screen.getByRole('button', { name: 'Grafiği yakınlaştır' }));
    near(inputValue(a), .005); near(inputValue(b), .015);
    const plot = screen.getByRole('img', { name: 'Osiloskop grafiği' });
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    expect(controls).toHaveTextContent('ΔV=-10 V');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Time/div (s)' }), { target: { value: '.002' } });
    near(inputValue(screen.getByRole('spinbutton', { name: 'Time/div (s)' })), .002);
    await user.click(within(scope()).getByRole('button', { name: 'Görünümü sıfırla' }));
    near(Number((screen.getByRole('spinbutton', { name: 'Time/div (s)' }) as HTMLInputElement).value), .01);
    near(inputValue(a), .005); near(inputValue(b), .015);
  });

  it('shows time-weighted automatic measurements and the actual clipped measurement window', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace initial={fixture(true)} dynamic />);
    await user.click(within(scope()).getByRole('button', { name: 'Ölçümler' }));
    const table = within(scope()).getByRole('table');
    await waitFor(() => expect(within(table).getAllByRole('row')).toHaveLength(3));
    const row = within(table).getAllByRole('row')[1];
    await waitFor(() => near(Number(within(row).getAllByRole('cell')[4].textContent), 5 / Math.sqrt(2), .0002));
    near(Number(within(row).getAllByRole('cell')[5].textContent), 50, .001);
    await user.click(screen.getByRole('checkbox', { name: 'CH2 görünür' }));
    await waitFor(() => expect(screen.queryByTestId(`scope-trace-${state().channels[1].id}`)).not.toBeInTheDocument());
    await waitFor(() => expect(within(table).getAllByRole('row')[2]).toHaveTextContent('CH2 (gizli)'));
    near(Number(within(within(table).getAllByRole('row')[2]).getAllByRole('cell')[4].textContent), 5 / Math.sqrt(2), .0002);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Ölçüm aralığı' }), 'view');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Time/div (s)' }), { target: { value: '.0001' } });
    await waitFor(() => expect(row).toHaveTextContent('0 s…0.001 s'));
    await waitFor(() => expect(within(row).getAllByRole('cell')[5]).toHaveTextContent('Ölçülemiyor'));
  });

  it('hover interpolates the original samples at the same physical time before and after a manual time scale change', async () => {
    render(<ScopeWorkspace initial={fixture(true)} dynamic />);
    await waitFor(() => expect(trace()).toBeInTheDocument());
    const plot = screen.getByRole('img', { name: 'Osiloskop grafiği' });
    vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 320, right: 1000, bottom: 320, x: 0, y: 0, toJSON: () => ({}) });
    const readout = screen.getByLabelText('Kanal ölçekleri ve imleç değerleri');
    const t = .004123, expected = 5 * Math.sin(2 * Math.PI * 50 * t);
    fireEvent.pointerMove(plot, { clientX: 46 + t / .1 * 934, clientY: 100 });
    expect(readout).toHaveTextContent('t = 0.004123 s');
    const firstVoltage = Number(readout.textContent!.match(/CH1:.*?· (-?[0-9.]+) VCH2:/)![1]);
    near(firstVoltage, expected, .0003);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Time/div (s)' }), { target: { value: '.002' } });
    fireEvent.pointerMove(plot, { clientX: 46 + t / .02 * 934, clientY: 100 });
    expect(readout).toHaveTextContent('t = 0.004123 s');
    const secondVoltage = Number(readout.textContent!.match(/CH1:.*?· (-?[0-9.]+) VCH2:/)![1]);
    near(secondVoltage, firstVoltage);
  });

  it('retains scope view when tabs/panel close and reopen, supports themes and leaves unsupported runtime controls disabled', async () => {
    const user = userEvent.setup(); render(<ScopeWorkspace shell />);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Time/div (s)' }), { target: { value: '.025' } });
    await user.click(screen.getByRole('button', { name: /Kanalları daralt/ }));
    await user.click(screen.getByRole('tab', { name: 'Kod' }));
    await user.click(screen.getByRole('tab', { name: 'Osiloskop' }));
    near(inputValue(screen.getByRole('spinbutton', { name: 'Time/div (s)' })), .025);
    expect(screen.getByRole('button', { name: /Kanalları aç/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Alt paneli kapat' }));
    expect(screen.queryByRole('region', { name: 'Dinamik osiloskop' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Alt paneli aç' }));
    near(inputValue(screen.getByRole('spinbutton', { name: 'Time/div (s)' })), .025);
    const themeButton = screen.getByRole('button', { name: /temaya geç/ }); await user.click(themeButton);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Duraklat' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Tek adım' })).toBeDisabled();
  });
});

function EditorProbeWorkspace() {
  const controller = useCircuitEditor();
  const [activeProbe, setActiveProbe] = useState<{ id: string; polarity: 'positive' | 'negative' } | null>(null);
  return <>
    <button onClick={() => controller.addComponent('resistor', { x: 100 + controller.document.components.length * 200, y: 100 })}>R ekle</button>
    <button onClick={() => setActiveProbe({ id: controller.document.channels[0].id, polarity: 'positive' })}>Pozitif seç</button>
    <button onClick={() => setActiveProbe({ id: controller.document.channels[0].id, polarity: 'negative' })}>Negatif seç</button>
    <CircuitEditor controller={controller} activeProbe={activeProbe} onPickProbe={(id, polarity) => setActiveProbe({ id, polarity })} onConnectProbe={target => { if (activeProbe) controller.setProbe(activeProbe.id, activeProbe.polarity, target); setActiveProbe(null); }} onCancelProbe={() => setActiveProbe(null)} />
    <pre data-testid="scope-document">{JSON.stringify(controller.document)}</pre>
  </>;
}

describe('Phase 5 independent probe connection tool on the actual SVG editor', () => {
  it('attaches to pins and wires without creating topology, relocates markers and keeps references on move/rotation', async () => {
    const user = userEvent.setup(); render(<EditorProbeWorkspace />);
    await user.click(screen.getByRole('button', { name: 'R ekle' })); await user.click(screen.getByRole('button', { name: 'R ekle' }));
    const pin = (label: string) => screen.getByRole('button', { name: `${label} A (+) pini` });
    await user.click(pin('R1')); await user.click(pin('R2'));
    const before = state(), id = before.wires[0].id;
    await user.click(screen.getByRole('button', { name: 'Pozitif seç' })); await user.click(pin('R1'));
    await user.click(screen.getByRole('button', { name: 'Negatif seç' })); fireEvent.keyDown(screen.getByTestId(`wire-${id}`), { key: 'Enter' });
    expect(state().wires).toEqual(before.wires); expect(state().junctions).toEqual(before.junctions);
    expect(electricalKey(state())).toBe(electricalKey(before));
    expect(state().channels[0].positive).toEqual(pinEndpoint(before.components[0].id, 'a'));
    expect(state().channels[0].negative).toEqual({ type: 'wire', wireId: id });
    await user.click(screen.getByRole('button', { name: 'CH1 + probunu taşı' })); await user.click(pin('R2'));
    const connected = structuredClone(state().channels[0]);
    expect(connected.positive).toEqual(pinEndpoint(before.components[1].id, 'a'));
    fireEvent.keyDown(screen.getByRole('button', { name: 'R2 Direnç' }), { key: 'Enter' });
    await user.click(screen.getByRole('button', { name: 'Özellikleri kapat' }));
    fireEvent.keyDown(screen.getByRole('application', { name: 'Devre çizim tuvali' }), { key: 'ArrowDown' });
    await user.click(screen.getByRole('button', { name: 'Seçimi döndür' }));
    expect(state().channels[0]).toEqual(connected); expect(state().components[1].rotation).toBe(90);
    await user.click(screen.getByRole('button', { name: 'Seçimi sil' }));
    expect(state().channels[0].positive).toBeNull(); expect(state().channels[0].negative).toBeNull();
  });

  it('attaches independently to an existing junction with keyboard activation and cancels pending attachment safely', async () => {
    const user = userEvent.setup(); render(<EditorProbeWorkspace />);
    await user.click(screen.getByRole('button', { name: 'R ekle' })); await user.click(screen.getByRole('button', { name: 'R ekle' }));
    await user.click(screen.getByRole('button', { name: 'R1 A (+) pini' })); await user.click(screen.getByRole('button', { name: 'R2 A (+) pini' }));
    fireEvent.doubleClick(screen.getByTestId(`wire-${state().wires[0].id}`), { clientX: 180, clientY: 100 });
    fireEvent.keyDown(screen.getByRole('application'), { key: 'Escape' });
    const before = state(), junction = before.junctions[0];
    await user.click(screen.getByRole('button', { name: 'Pozitif seç' }));
    fireEvent.keyDown(screen.getByTestId(`junction-${junction.id}`), { key: 'Enter' });
    expect(state().channels[0].positive).toEqual({ type: 'junction', junctionId: junction.id });
    expect(state().wires).toEqual(before.wires); expect(state().channels[0].negative).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Negatif seç' }));
    fireEvent.keyDown(screen.getByRole('application'), { key: 'Escape' });
    expect(state().channels[0].negative).toBeNull();
  });
});
