import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';

const pin = (label: string, side: 'A' | 'B') => screen.getByRole('button', { name: `${label} ${side} (${side === 'A' ? '+' : '−'}) pini` });
async function rcCircuit(user: ReturnType<typeof userEvent.setup>) {
  for (const name of ['DC gerilim kaynağı ekle', 'Direnç ekle', 'Kondansatör ekle', 'Toprak ekle']) await user.click(screen.getByRole('button', { name }));
  for (const [a, b] of [[pin('V1', 'A'), pin('R1', 'A')], [pin('R1', 'B'), pin('C1', 'A')], [pin('C1', 'B'), pin('V1', 'B')], [pin('V1', 'B'), screen.getByRole('button', { name: 'GND1 Referans pini' })]]) { await user.click(a); await user.click(b); }
}
async function settings(user: ReturnType<typeof userEvent.setup>, end = .001, step = .0001) {
  await user.click(screen.getByRole('button', { name: 'Analiz ayarlarını aç' }));
  const dialog = screen.getByRole('dialog', { name: 'Analiz ayarları' });
  await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Analiz türü' }), 'transient');
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Bitiş zamanı (s)' }), { target: { value: String(end) } });
  fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Zaman adımı (s)' }), { target: { value: String(step) } });
  await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Başlangıç koşulu' }), 'user');
  await user.click(within(dialog).getByRole('button', { name: 'Uygula' }));
}

describe('Phase 4 editor, transient settings and runtime integration', () => {
  it('runs a real RC document, exposes real time-series trace, invalidates edited settings and keeps scope empty', async () => {
    const user = userEvent.setup(); render(<App />);
    await rcCircuit(user); await settings(user);
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Transient çözümü tamamlandı'));
    const table = screen.getByRole('table', { name: 'Transient komponent ölçümleri' });
    const row = within(table).getAllByRole('row').find(r => within(r).queryByText('C1'))!;
    const cells = within(row).getAllByRole('cell');
    expect(Math.abs(Number(cells[1].textContent) - 5 * (1 - (1 / 1.1) ** 10))).toBeLessThan(1e-6);
    await user.click(screen.getByRole('tab', { name: 'Matematik' }));
    await user.click(await screen.findByText('Sonuçlar ve hata analizi'));
    await user.click(await screen.findByText('Ham çözüm izini aç'));
    const trace = JSON.parse((await screen.findByLabelText('Transient çözüm izi')).textContent!);
    expect(trace.analysis).toBe('transient'); expect(trace.dae.E.length).toBeGreaterThan(0);
    expect(trace.steps.length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: 'Osiloskop' }));
    expect(screen.getByTestId('scope-empty')).toHaveTextContent('Henüz sinyal yok');
    expect(screen.getByRole('tabpanel').querySelector('canvas, polyline, [data-series]')).toBeNull();
    await settings(user, .002, .0001);
    await user.click(screen.getByRole('tab', { name: 'Ölçümler' }));
    expect(screen.getByText('Önceki sonuçlar geçersiz')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Transient komponent ölçümleri' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Matematik' }));
    expect(screen.queryByLabelText('Transient çözüm izi')).not.toBeInTheDocument();
  });

  it('stops a running real transient analysis and labels retained accepted samples as partial', async () => {
    const user = userEvent.setup(); render(<App />);
    await rcCircuit(user); await settings(user, .015, .000001);
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('button', { name: 'Durdur' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Başlat' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Durdur' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Transient analiz durduruldu'));
    expect(screen.getByText('Transient analiz durduruldu · kısmi veri')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Başlat' })).toBeEnabled();
  });

  it('rejects invalid transient time settings without applying an invalid document', async () => {
    const user = userEvent.setup(); render(<App />);
    await user.click(screen.getByRole('button', { name: 'Analiz ayarlarını aç' }));
    const dialog = screen.getByRole('dialog', { name: 'Analiz ayarları' });
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Analiz türü' }), 'transient');
    fireEvent.change(within(dialog).getByRole('spinbutton', { name: 'Zaman adımı (s)' }), { target: { value: '0' } });
    await user.click(within(dialog).getByRole('button', { name: 'Uygula' }));
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'İptal' }));
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü bekleniyor');
  });
});
