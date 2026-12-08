import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';

describe('Phase 8A actual application integration', () => {
  it('opens a five-terminal opamp template, solves it and connects actual mathematics, code and differential scope data', async () => {
    const user = userEvent.setup(); render(<App />);
    await user.click(screen.getByRole('button', { name: 'Devreler' }));
    await user.click(screen.getByRole('menuitem', { name: 'Op-amp devreleri' }));
    await user.click(screen.getByRole('button', { name: 'Gerilim takipçisi devresini aç' }));
    expect(screen.queryByRole('dialog', { name: 'Hazır devre kütüphanesi' })).not.toBeInTheDocument();
    const pins = ['+ · terslemeyen', '− · tersleyen', 'OUT', 'V+', 'V−'];
    for (const pin of pins) expect(screen.getByRole('button', { name: `U1 ${pin} pini` })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Başlat' }));
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü tamamlandı');
    const measurements = screen.getByRole('table', { name: 'Komponent ölçümleri' });
    expect(within(measurements).getByText('U1')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Matematik' }));
    await act(async () => { await vi.dynamicImportSettled(); });
    const math = await screen.findByRole('region', { name: 'Matematiksel çözüm' });
    expect(within(math).getByRole('table', { name: 'Matematik komponent bağlantıları' })).toHaveTextContent('plus:');
    await user.click(within(math).getByText('Temel elektriksel denklemler'));
    await user.click(within(math).getByText('U1 · opamp'));
    expect(within(math).getAllByText(/clamp/).length).toBeGreaterThan(0);
    const componentDetails = within(math).getByText('U1 · opamp').closest('details')!;
    await user.click(within(componentDetails).getByRole('button', { name: /kodunu aç$/ }));
    await act(async () => { await vi.dynamicImportSettled(); });
    const code = await screen.findByRole('region', { name: 'Gerçek algoritma ve kod paneli' });
    expect(within(code).getByRole('combobox', { name: 'Kod bölümü' })).toHaveValue('advanced');
    expect(code).toHaveTextContent('src/engine/advanced.ts');
    expect(within(code).getByRole('button', { name: 'Matematiğe dön' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Osiloskop' }));
    const graph = await screen.findByRole('img', { name: 'Osiloskop grafiği' });
    await waitFor(() => expect(graph.querySelectorAll('path[data-series]').length).toBeGreaterThan(0));
    expect(screen.getByRole('textbox', { name: 'Vout kanal adı' })).toHaveValue('Vout');
    // A new channel remains available and uses the same independent differential-probe controls.
    const before = screen.getAllByRole('button', { name: /pozitif probu tuvalden bağla$/ }).length;
    fireEvent.click(screen.getByRole('button', { name: /kanal ekle/i }));
    expect(screen.getAllByRole('button', { name: /pozitif probu tuvalden bağla$/ })).toHaveLength(before + 1);
  });
});
