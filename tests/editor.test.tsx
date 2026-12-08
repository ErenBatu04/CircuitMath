import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentLibrary } from '../src/components/ComponentLibrary';
import { CircuitEditor } from '../src/editor/CircuitEditor';
import { useCircuitEditor } from '../src/state/useCircuitEditor';
import type { CircuitDocument } from '../src/domain/types';
import { endpointPosition, pinEndpoint } from '../src/domain/document';
import { compileNetlist } from '../src/compiler/netlist';

function Workspace() {
  const controller = useCircuitEditor();
  return <>
    <ComponentLibrary onAdd={kind => controller.addComponent(kind, { x: 100 + controller.document.components.length * 200, y: 100 })} />
    <button onClick={controller.undo} disabled={!controller.canUndo}>Geçmişi geri al</button>
    <button onClick={controller.redo} disabled={!controller.canRedo}>Geçmişi ileri al</button>
    <CircuitEditor controller={controller} />
    <pre data-testid="document-state">{JSON.stringify(controller.document)}</pre>
  </>;
}

const documentState = (): CircuitDocument => JSON.parse(screen.getByTestId('document-state').textContent!) as CircuitDocument;
const canvas = () => screen.getByRole('application', { name: 'Devre çizim tuvali' });
const component = (label: string) => screen.getByRole('button', { name: `${label} Direnç` });
const pin = (label: string, side: 'A' | 'B' = 'A') => screen.getByRole('button', { name: `${label} ${side} (${side === 'A' ? '+' : '−'}) pini` });
function pointerClick(target: Element, clientX = 100, clientY = 100, shiftKey = false) {
  fireEvent.pointerDown(target, { button: 0, clientX, clientY, pointerId: 1, shiftKey });
  fireEvent.pointerUp(canvas(), { button: 0, clientX, clientY, pointerId: 1, shiftKey });
}
function dropComponent(kind: string, clientX: number, clientY: number) {
  // jsdom does not provide DragEvent coordinates. Real DragEvent inherits MouseEvent.
  const event = new MouseEvent('drop', { bubbles: true, cancelable: true, clientX, clientY });
  Object.defineProperty(event, 'dataTransfer', { value: { getData: () => kind } });
  fireEvent(canvas(), event);
}

describe('Phase 2 SVG editör entegrasyonu', () => {
  it('dikdörtgen seçimiyle kapsanan komponentleri birlikte taşır', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    fireEvent.pointerDown(canvas(), { button: 0, clientX: 50, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { clientX: 350, clientY: 150, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { button: 0, clientX: 350, clientY: 150, pointerId: 1 });
    fireEvent.keyDown(canvas(), { key: 'ArrowDown' });
    expect(documentState().components.map(c => c.position.y)).toEqual([120, 120, 100]);
  });
  it('komponenti tıklayarak ve sürükle-bırak ile ızgaraya ekler', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    expect(component('R1')).toBeInTheDocument();
    dropComponent('capacitor', 249, 161);
    expect(screen.getByRole('button', { name: 'C1 Kondansatör' })).toBeInTheDocument();
    expect(documentState().components[1].position).toEqual({ x: 240, y: 160 });
    dropComponent('unsupported', 200, 200);
    expect(documentState().components).toHaveLength(2);
  });

  it('pin bağlantısını koruyarak komponenti sürükler ve döndürür', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(pin('R1'));
    await user.click(pin('R2'));
    const before = documentState();
    expect(before.wires).toHaveLength(1);
    fireEvent.pointerDown(component('R1'), { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { clientX: 143, clientY: 121, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { button: 0, clientX: 143, clientY: 121, pointerId: 1 });
    expect(documentState().components[0].position).toEqual({ x: 140, y: 120 });
    expect(documentState().wires[0].from).toEqual(before.wires[0].from);
    expect(screen.getByTestId(`wire-${before.wires[0].id}`)).toHaveAttribute('d', expect.stringContaining('M100 120'));
    await user.click(screen.getByRole('button', { name: 'Seçimi döndür' }));
    const after = documentState();
    expect(after.components[0].rotation).toBe(90);
    expect(after.wires[0].from).toEqual(before.wires[0].from);
    expect(endpointPosition(after, pinEndpoint(after.components[0].id, 'a'))).toEqual({ x: 140, y: 80 });
  });

  it('bağlamsal değer düzenlemesini uygular; form yazımı editör kısayollarını tetiklemez', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    pointerClick(component('R1'));
    const dialog = screen.getByRole('dialog', { name: 'R1 özellik penceresi' });
    const field = within(dialog).getByRole('textbox', { name: 'Direnç' });
    fireEvent.keyDown(field, { key: 'r' });
    fireEvent.keyDown(field, { key: 'Delete' });
    expect(documentState().components).toHaveLength(1);
    expect(documentState().components[0].rotation).toBe(0);
    await user.clear(field);
    await user.type(field, '4.7');
    await user.click(within(dialog).getByRole('button', { name: 'Uygula' }));
    expect(documentState().components[0].parameters.resistance).toBe(4700);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Geçmişi geri al' }));
    expect(documentState().components[0].parameters.resistance).toBe(1000);
  });

  it('Shift ile çoklu seçer; iç kabloyu kopyalar, siler ve undo/redo yapar', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(pin('R1'));
    await user.click(pin('R2'));
    pointerClick(component('R1'), 100, 100, true);
    pointerClick(component('R2'), 300, 100, true);
    await user.click(screen.getByRole('button', { name: 'Seçimi kopyala' }));
    await user.click(screen.getByRole('button', { name: 'Yapıştır' }));
    expect(documentState().components).toHaveLength(4);
    expect(documentState().wires).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Seçimi sil' }));
    expect(documentState().components).toHaveLength(2);
    expect(documentState().wires).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Geçmişi geri al' }));
    expect(documentState().components).toHaveLength(4);
    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    expect(documentState().components).toHaveLength(2);
    fireEvent.keyDown(canvas(), { key: 'y', ctrlKey: true });
    expect(documentState().components).toHaveLength(4);
  });

  it('kabloya çift tıklamayla junction oluşturur; dalı üçüncü pine bağlar ve geri alır', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    for (let count = 0; count < 3; count++) await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(pin('R1'));
    await user.click(pin('R2'));
    const wireId = documentState().wires[0].id;
    fireEvent.doubleClick(screen.getByTestId(`wire-${wireId}`), { clientX: 180, clientY: 100 });
    expect(documentState().junctions).toHaveLength(1);
    expect(screen.getByText('Kablo çiziliyor')).toBeInTheDocument();
    await user.click(pin('R3'));
    const doc = documentState();
    expect(doc.wires).toHaveLength(3);
    const nodes = compileNetlist(doc).elements.map(element => element.terminals.a);
    expect(new Set(nodes).size).toBe(1);
    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    expect(documentState().wires).toHaveLength(2);
    fireEvent.keyDown(canvas(), { key: 'z', ctrlKey: true });
    expect(documentState().junctions).toHaveLength(0);
    expect(documentState().wires).toHaveLength(1);
  });

  it('tamamlanmamış kablo taslağını Escape ile belgeye eklemeden iptal eder', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(pin('R1'));
    expect(screen.getByText('Kablo çiziliyor')).toBeInTheDocument();
    fireEvent.pointerDown(canvas(), { button: 0, clientX: 180, clientY: 160 });
    fireEvent.keyDown(canvas(), { key: 'Escape' });
    expect(documentState().wires).toHaveLength(0);
    expect(documentState().junctions).toHaveLength(0);
    expect(screen.queryByText('Kablo çiziliyor')).not.toBeInTheDocument();
  });

  it('zoom ve pan sonrası bırakılan komponentin dünya koordinatını doğru hesaplar', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Yakınlaştır' }));
    expect(screen.getByRole('button', { name: 'Görünümü sıfırla' })).toHaveTextContent('120%');
    dropComponent('resistor', 150, 70);
    expect(documentState().components[0].position).toEqual({ x: 200, y: 100 });
    await user.click(screen.getByRole('button', { name: 'Görünümü sıfırla' }));
    fireEvent.pointerDown(canvas(), { button: 1, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(canvas(), { clientX: 160, clientY: 140, pointerId: 1 });
    fireEvent.pointerUp(canvas(), { button: 1, clientX: 160, clientY: 140, pointerId: 1 });
    dropComponent('resistor', 260, 140);
    expect(documentState().components[1].position).toEqual({ x: 200, y: 100 });
  });

  it('sağ tık bağlam menüsü ve klavye erişimiyle komponent özelliklerine ulaşır', async () => {
    const user = userEvent.setup();
    render(<Workspace />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    fireEvent.contextMenu(component('R1'), { clientX: 100, clientY: 100 });
    const menu = screen.getByRole('menu', { name: 'Devre bağlam menüsü' });
    await user.click(within(menu).getByRole('menuitem', { name: /Döndür/ }));
    expect(documentState().components[0].rotation).toBe(90);
    component('R1').focus();
    fireEvent.keyDown(component('R1'), { key: 'Enter' });
    expect(screen.getByRole('dialog', { name: 'R1 özellik penceresi' })).toBeInTheDocument();
  });
});
