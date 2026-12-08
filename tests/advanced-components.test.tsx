import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { compileNetlist } from '../src/compiler/netlist';
import { ADVANCED_CATALOG } from '../src/domain/advanced-catalog';
import { addComponent, connect, copySelection, createDocument, electricalKey, endpointPosition, parseDocument, pasteClipboard, pinEndpoint, rotateComponents, serializeDocument } from '../src/domain/document';
import { ComponentLibrary } from '../src/components/ComponentLibrary';
import { ComponentSymbol } from '../src/components/ComponentSymbol';
import { PropertiesForm } from '../src/components/PropertiesForm';

describe('Phase 8A component contracts and interaction', () => {
  it.each(ADVANCED_CATALOG)('$kind retains distinct terminal identities through four rotations and copy/JSON round trip', definition => {
    let doc = addComponent(createDocument(), definition.kind, { x: 240, y: 240 });
    const device = doc.components[0];
    doc = addComponent(doc, 'ground', { x: 100, y: 420 });
    const ground = doc.components.at(-1)!;
    for (const [index, pin] of definition.pins.entries()) {
      doc = addComponent(doc, 'resistor', { x: 100 + index * 100, y: 100 });
      const load = doc.components.at(-1)!;
      doc = connect(doc, pinEndpoint(device.id, pin.id), pinEndpoint(load.id, 'a'));
      doc = connect(doc, pinEndpoint(load.id, 'b'), pinEndpoint(ground.id, 'ref'));
    }
    const key = electricalKey(doc), netlist = compileNetlist(doc);
    const terminals = netlist.elements.find(element => element.id === device.id)!.terminals;
    expect(new Set(Object.values(terminals)).size).toBe(definition.pins.length);
    expect(Object.keys(terminals)).toEqual(definition.pins.map(pin => pin.id));
    const initial = definition.pins.map(pin => endpointPosition(doc, pinEndpoint(device.id, pin.id)));
    for (let rotation = 0; rotation < 4; rotation++) {
      doc = rotateComponents(doc, [device.id]);
      expect(electricalKey(doc)).toBe(key);
      expect(compileNetlist(doc).elements.find(element => element.id === device.id)!.terminals).toEqual(terminals);
      expect(new Set(definition.pins.map(pin => JSON.stringify(endpointPosition(doc, pinEndpoint(device.id, pin.id))))).size).toBe(definition.pins.length);
    }
    expect(definition.pins.map(pin => endpointPosition(doc, pinEndpoint(device.id, pin.id)))).toEqual(initial);
    const parsed = parseDocument(serializeDocument(doc));
    expect(compileNetlist(parsed)).toEqual(compileNetlist(doc));
    const copied = pasteClipboard(createDocument(), copySelection(doc, doc.components.map(component => component.id))).document;
    const copiedDevice = copied.components.find(component => component.kind === device.kind)!;
    expect(copiedDevice.id).not.toBe(device.id);
    expect(Object.keys(compileNetlist(copied).elements.find(element => element.id === copiedDevice.id)!.terminals)).toEqual(Object.keys(terminals));
    expect(new Set(Object.values(compileNetlist(copied).elements.find(element => element.id === copiedDevice.id)!.terminals)).size).toBe(definition.pins.length);
    expect(copied.wires).toHaveLength(doc.wires.length);
  });

  it.each(ADVANCED_CATALOG)('$kind has a nonempty symbol and visible model assumptions in its editable form', definition => {
    const component = addComponent(createDocument(), definition.kind, { x: 0, y: 0 }).components[0];
    const { container } = render(<><svg><ComponentSymbol kind={definition.kind} /></svg><PropertiesForm component={component} onApply={vi.fn()} onClose={vi.fn()} /></>);
    expect(container.querySelector('svg path')).not.toBeNull();
    expect(screen.getByText(definition.description!)).toBeInTheDocument();
    if (definition.pins.length > 2) expect(screen.getByText(/Terminal akımları komponent içine pozitif/)).toBeInTheDocument();
    for (const parameter of definition.parameters) expect(screen.getByRole(parameter.choices ? 'combobox' : 'textbox', { name: parameter.label })).toBeInTheDocument();
  });

  it('adds and drags five-terminal opamp by its stable kind and exposes its model description', () => {
    const onAdd = vi.fn();
    render(<ComponentLibrary onAdd={onAdd} />);
    const opamp = screen.getByRole('button', { name: 'Operasyonel yükselteç ekle' });
    fireEvent.click(opamp);
    expect(onAdd).toHaveBeenCalledWith('opamp');
    const setData = vi.fn();
    fireEvent.dragStart(opamp, { dataTransfer: { setData, effectAllowed: '' } });
    expect(setData).toHaveBeenCalledWith('application/circuitmath-component', 'opamp');
    expect(opamp).toHaveAttribute('title', expect.stringContaining('slew rate'));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Komponent ara' }), { target: { value: 'NMOS' } });
    expect(screen.getByRole('button', { name: 'NMOS ekle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Operasyonel yükselteç ekle' })).not.toBeInTheDocument();
  });

  it('rejects out-of-range slider atomically, then applies exact endpoint position', () => {
    const component = addComponent(createDocument(), 'potentiometer', { x: 0, y: 0 }).components[0];
    const onApply = vi.fn();
    render(<PropertiesForm component={component} onApply={onApply} onClose={vi.fn()} />);
    const slider = screen.getByRole('textbox', { name: 'Sürgü konumu (A=0, B=1)' });
    fireEvent.change(slider, { target: { value: '1.01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Sürgü');
    fireEvent.change(slider, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ ...component.parameters, position: 0 });
  });

  it('permits zero channel modulation but rejects negative MOS threshold magnitude', () => {
    const component = addComponent(createDocument(), 'pmos', { x: 0, y: 0 }).components[0];
    const onApply = vi.fn();
    render(<PropertiesForm component={component} onApply={onApply} onClose={vi.fn()} />);
    const threshold = screen.getByRole('textbox', { name: 'Eşik gerilimi büyüklüğü |VT|' });
    fireEvent.change(threshold, { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.change(threshold, { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ ...component.parameters, thresholdVoltage: 2.5 });
  });
});
