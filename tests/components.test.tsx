import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addComponent, createDocument } from '../src/domain/document';
import type { ComponentKind } from '../src/domain/types';
import { PropertiesForm } from '../src/components/PropertiesForm';
import { ComponentLibrary } from '../src/components/ComponentLibrary';

function form(kind: ComponentKind) {
  const component = addComponent(createDocument(), kind, { x: 100, y: 100 }).components[0];
  const onApply = vi.fn(), onClose = vi.fn();
  render(<PropertiesForm component={component} onApply={onApply} onClose={onClose} />);
  return { component, onApply, onClose };
}

describe('birimli bağlamsal özellik formu', () => {
  it('birim değişiminde SI değerini korur ve düzenlenen direnci SI olarak uygular', async () => {
    const user = userEvent.setup();
    const { component, onApply, onClose } = form('resistor');
    const field = screen.getByRole('textbox', { name: 'Direnç' });
    expect(field).toHaveValue('1');
    expect(screen.getByRole('combobox', { name: 'Direnç birimi' })).toHaveValue('1000');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Direnç birimi' }), '1');
    expect(field).toHaveValue('1000');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Direnç birimi' }), '1000');
    await user.clear(field);
    await user.type(field, '2,2');
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ resistance: 2200 });
    expect(onClose).toHaveBeenCalledOnce();
    expect(component.parameters.resistance).toBe(1000);
  });

  it.each(['', '-1', '0', '1k', 'NaN', 'Infinity', '1e999'])('geçersiz direnç taslağını (%s) atomik reddeder', async text => {
    const user = userEvent.setup();
    const { onApply, onClose } = form('resistor');
    fireEvent.change(screen.getByRole('textbox', { name: 'Direnç' }), { target: { value: text } });
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    ['capacitor', 'Kapasite', 'Kapasite birimi', '0.000001', '22', { capacitance: 22e-6 }],
    ['inductor', 'Endüktans', 'Endüktans birimi', '0.001', '25', { inductance: .025 }],
    ['dc-source', 'Gerilim', 'Gerilim birimi', '1', '-12', { voltage: -12 }],
    ['current-source', 'Akım (A → B)', 'Akım (A → B) birimi', '0.001', '-2', { current: -.002 }],
  ] as const)('%s değerini uygun birimle uygular', async (kind, label, unitLabel, factor, text, expected) => {
    const user = userEvent.setup();
    const { onApply } = form(kind);
    await user.selectOptions(screen.getByRole('combobox', { name: unitLabel }), factor);
    fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value: text } });
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    const actual = onApply.mock.calls[0]?.[0] as Record<string, number> | undefined;
    expect(actual).toBeDefined();
    for (const [key, value] of Object.entries(expected)) expect(actual?.[key]).toBeCloseTo(value, 12);
  });

  it('AC kaynak fazını derece/radyan dönüştürür ve geçersiz frekansta hiçbir alanı uygulamaz', async () => {
    const user = userEvent.setup();
    const { onApply } = form('ac-source');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Faz birimi' }), String(Math.PI / 180));
    fireEvent.change(screen.getByRole('textbox', { name: 'Faz' }), { target: { value: '180' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Frekans' }), { target: { value: '0' } });
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Frekans');
    fireEvent.change(screen.getByRole('textbox', { name: 'Frekans' }), { target: { value: '50' } });
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ amplitude: 5, offset: 0, frequency: 50, phase: Math.PI, waveform: 0, duty: .5 });
  });

  it('iptal ve Escape taslak değeri uygulamadan kapatır', async () => {
    const user = userEvent.setup();
    const { onApply, onClose } = form('resistor');
    await user.clear(screen.getByRole('textbox', { name: 'Direnç' }));
    await user.type(screen.getByRole('textbox', { name: 'Direnç' }), '88');
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'İptal' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('anahtar durumunu yalnız 0 veya 1 olarak uygular', async () => {
    const user = userEvent.setup();
    const { onApply } = form('switch');
    await user.click(screen.getByRole('checkbox', { name: 'Anahtar kapalı' }));
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith({ closed: 1 });
  });

  it('diyot model seçimini ve SI fiziksel parametrelerini özellik formuna bağlar', async () => {
    const user = userEvent.setup();
    const { onApply } = form('diode');
    const choice = screen.getByRole('combobox', { name: 'Diyot modeli' });
    await user.selectOptions(choice, '1');
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply.mock.calls[0][0]).toEqual(expect.objectContaining({ diodeModel: 1, saturationCurrent: 1e-12, thermalVoltage: .02585, offConductance: 1e-12 }));
    expect(onApply.mock.calls[0][0].forwardVoltage).toBeCloseTo(.7, 12);
  });

  it('dalga biçimi ve görev oranını kaynak özelliklerinde düzenler', async () => {
    const user = userEvent.setup();
    const { onApply } = form('ac-source');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Dalga biçimi' }), '1');
    fireEvent.change(screen.getByRole('textbox', { name: 'Görev oranı (0–1)' }), { target: { value: '.3' } });
    await user.click(screen.getByRole('button', { name: 'Uygula' }));
    expect(onApply.mock.calls[0][0]).toEqual(expect.objectContaining({ waveform: 1, duty: .3 }));
  });
});

describe('komponent kütüphanesi', () => {
  it('klavyeyle/tıklamayla ekler; sürükleme verisini kind kimliğiyle taşır', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<ComponentLibrary onAdd={onAdd} />);
    const resistor = screen.getByRole('button', { name: 'Direnç ekle' });
    await user.click(resistor);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('resistor');
    const setData = vi.fn();
    const transfer = { setData, effectAllowed: '' };
    fireEvent.dragStart(resistor, { dataTransfer: transfer });
    expect(setData).toHaveBeenCalledWith('application/circuitmath-component', 'resistor');
    expect(transfer.effectAllowed).toBe('copy');
    expect(screen.getByText(/C\/L, dalga kaynakları ve diyot ailesi için transient analizini seçin/i)).toBeInTheDocument();
  });
});
