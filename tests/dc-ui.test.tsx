import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';

const terminal = (label: string, side: 'A' | 'B') => screen.getByRole('button', { name: `${label} ${side} (${side === 'A' ? '+' : '−'}) pini` });
async function wire(user: ReturnType<typeof userEvent.setup>, first: HTMLElement, second: HTMLElement) {
  await user.click(first); await user.click(second);
}
async function edit(user: ReturnType<typeof userEvent.setup>, label: string, kind: string, field: string, value: string) {
  fireEvent.keyDown(screen.getByRole('button', { name: `${label} ${kind}` }), { key: 'Enter' });
  const dialog = screen.getByRole('dialog', { name: `${label} özellik penceresi` });
  fireEvent.change(within(dialog).getByRole('textbox', { name: field }), { target: { value } });
  await user.click(within(dialog).getByRole('button', { name: 'Uygula' }));
}
async function basicCircuit(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'DC gerilim kaynağı ekle' }));
  await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
  await user.click(screen.getByRole('button', { name: 'Toprak ekle' }));
  await edit(user, 'V1', 'DC gerilim kaynağı', 'Gerilim', '10');
  await wire(user, terminal('V1', 'A'), terminal('R1', 'A'));
  await wire(user, terminal('V1', 'B'), terminal('R1', 'B'));
  await wire(user, terminal('V1', 'B'), screen.getByRole('button', { name: 'GND1 Referans pini' }));
}
function componentRow(label: string) {
  const table = screen.getByRole('table', { name: 'Komponent ölçümleri' });
  return within(table).getAllByRole('row').find(row => within(row).queryByText(label))!;
}

describe('Phase 3 real editor-to-MNA UI integration', () => {
  it('starts an edited circuit, shows real currents/powers and trace, invalidates electrical changes, keeps scope empty', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('button', { name: 'Başlat' })).toBeDisabled();
    await basicCircuit(user);
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('tab', { name: 'Ölçümler' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü tamamlandı');
    expect(screen.getByRole('table', { name: 'Düğüm gerilimleri' })).toBeInTheDocument();
    expect(within(componentRow('R1')).getAllByRole('cell').map(c => c.textContent)).toEqual([expect.stringContaining('R1'), '10', '0.01', '0.1']);
    expect(within(componentRow('V1')).getAllByRole('cell').map(c => c.textContent)).toEqual([expect.stringContaining('V1'), '10', '-0.01', '-0.1']);
    await user.click(screen.getByRole('tab', { name: 'Matematik' }));
    await user.click(await screen.findByText('Sonuçlar ve hata analizi'));
    await user.click(await screen.findByText('Ham çözüm izini aç'));
    const trace = JSON.parse((await screen.findByLabelText('DC çözüm izi')).textContent!);
    expect(trace.analysis).toBe('dc');
    expect(trace.A).toHaveLength(2); expect(trace.x).toContain(-.01);
    expect(trace.stamps.map((stamp: { componentId: string }) => stamp.componentId)).toHaveLength(2);
    await user.click(screen.getByRole('tab', { name: 'Osiloskop' }));
    expect(screen.getByTestId('scope-empty')).toHaveTextContent('Henüz sinyal yok');
    expect(screen.getByRole('tabpanel').querySelector('canvas, polyline, [data-series]')).toBeNull();

    // Geometry retains the same terminal references and does not stale the DC solution.
    fireEvent.keyDown(screen.getByRole('button', { name: 'R1 Direnç' }), { key: 'Enter' });
    await user.click(screen.getByRole('button', { name: 'Özellikleri kapat' }));
    await user.click(screen.getByRole('button', { name: 'Seçimi döndür' }));
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü tamamlandı');

    await edit(user, 'R1', 'Direnç', 'Direnç', '2'); // default display unit is kΩ.
    await user.click(screen.getByRole('tab', { name: 'Ölçümler' }));
    expect(screen.getByText('Önceki sonuçlar geçersiz')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Komponent ölçümleri' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('yeniden hesaplayın');
    await user.click(screen.getByRole('tab', { name: 'Matematik' }));
    expect(screen.queryByLabelText('DC çözüm izi')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(within(componentRow('R1')).getAllByRole('cell').map(c => c.textContent)).toEqual([expect.stringContaining('R1'), '10', '0.005', '0.05']);

    // Removing one connection also invalidates the result; a failed solve cannot retain measurements.
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    expect(screen.queryByRole('table', { name: 'Komponent ölçümleri' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('alert')).toHaveTextContent('bağlı değil');
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü başarısız');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('reports missing ground and unsupported models through the Start workflow', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('alert')).toHaveTextContent('toprak');
    await user.click(screen.getByRole('button', { name: 'Kondansatör ekle' }));
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('alert')).toHaveTextContent('desteklenmiyor');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('DC current source added and wired in the editor generates a 2 V operating point', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'DC akım kaynağı ekle' }));
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    await user.click(screen.getByRole('button', { name: 'Toprak ekle' }));
    await wire(user, terminal('I1', 'B'), terminal('R1', 'A'));
    await wire(user, terminal('I1', 'A'), terminal('R1', 'B'));
    await wire(user, terminal('I1', 'A'), screen.getByRole('button', { name: 'GND1 Referans pini' }));
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü tamamlandı');
    expect(within(componentRow('R1')).getAllByRole('cell').map(c => c.textContent)).toEqual([expect.stringContaining('R1'), '2', '0.002', '0.004']);
    expect(within(componentRow('I1')).getAllByRole('cell').map(c => c.textContent)).toEqual([expect.stringContaining('I1'), '-2', '0.002', '-0.004']);
  });
});
