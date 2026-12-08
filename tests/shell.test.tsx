import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Shell } from '../src/ui/Shell';

describe('Phase 1 çalışma alanı', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it('çalışmayan simülasyon ve kayıt eylemlerini kullanılabilir göstermez', () => {
    render(<Shell />);
    for (const name of ['Başlat', 'Duraklat', 'Durdur', 'Tek adım', 'Devreyi kaydet']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    expect(screen.getByText('Simülasyon motoru henüz hazır değil')).toBeInTheDocument();
  });

  it('başlangıçta osiloskopu seçer ve bağlanmayan kanallarda sinyal çizmez', () => {
    render(<Shell />);
    expect(screen.getByRole('tab', { name: 'Osiloskop' })).toHaveAttribute('aria-selected', 'true');
    const scope = screen.getByRole('tabpanel', { name: 'Osiloskop' });
    expect(within(scope).getByText('Henüz sinyal yok')).toBeInTheDocument();
    expect(within(scope).getAllByText('Bağlı değil')).toHaveLength(2);
    expect(within(scope).getByText('Problar bağlanmadığında osiloskop boş kalır.')).toBeInTheDocument();
    expect(scope.querySelector('canvas, polyline, [data-series]')).toBeNull();
    expect(screen.queryByText('Henüz çözüm izi yok')).not.toBeInTheDocument();
  });

  it('temayı değiştirir ve tarayıcı tercihinden yeniden açar', async () => {
    const user = userEvent.setup();
    const first = render(<Shell />);
    await user.click(screen.getByRole('button', { name: 'Koyu temaya geç' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('circuitmath.theme')).toBe('dark');
    first.unmount();
    render(<Shell />);
    expect(screen.getByRole('button', { name: 'Açık temaya geç' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Açık temaya geç' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });

  it('Türkçe komponent aramasını ve eşleşmeyen sonucu gösterir', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    const search = screen.getByRole('searchbox', { name: 'Komponent ara' });
    await user.type(search, 'DİRENÇ');
    expect(screen.getByRole('button', { name: /Direnç/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Kondansatör/ })).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'olmayan eleman');
    expect(screen.getByText('Eşleşen komponent bulunamadı.')).toBeInTheDocument();
  });

  it('sol paneli daraltıp tekrar açar', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(screen.getByRole('button', { name: 'Komponent panelini daralt' }));
    expect(screen.queryByRole('searchbox', { name: 'Komponent ara' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Komponent panelini genişlet' })).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Komponent panelini genişlet' }));
    expect(screen.getByRole('searchbox', { name: 'Komponent ara' })).toBeInTheDocument();
  });

  it('yeni devre menüsünü çalıştırır, hazır olmayan şablonları engeller ve Escape ile kapanır', async () => {
    const user = userEvent.setup();
    const onNew = vi.fn();
    render(<Shell onNew={onNew} />);
    await user.click(screen.getByRole('button', { name: 'Devreler' }));
    expect(screen.getByRole('menuitem', { name: /Temel devreler/ })).toBeDisabled();
    await user.click(screen.getByRole('menuitem', { name: 'Yeni boş devre' }));
    expect(onNew).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Devreler' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('analiz sekmelerini istek üzerine açar ve klavyeyle seçer', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(screen.getByRole('tab', { name: 'Matematik' }));
    expect(screen.getByRole('tabpanel', { name: 'Matematik' })).toHaveTextContent('Henüz çözüm izi yok');
    expect(screen.queryByTestId('scope-empty')).not.toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Kod' })).toHaveFocus();
    expect(screen.getByRole('tabpanel', { name: 'Kod' })).toHaveTextContent('Motor kaynakları henüz hazır değil');
    await user.click(screen.getByRole('tab', { name: 'Ölçümler' }));
    expect(screen.getByRole('tabpanel', { name: 'Ölçümler' })).toHaveTextContent('Henüz ölçüm yok');
  });

  it('alt panel yüksekliğini klavyeyle değiştirir, sınırlar ve kapatıp açınca korur', async () => {
    const user = userEvent.setup();
    render(<Shell />);
    const separator = screen.getByRole('separator', { name: 'Alt panel yüksekliği' });
    expect(separator).toHaveAttribute('aria-valuenow', '250');
    fireEvent.keyDown(separator, { key: 'ArrowUp' });
    expect(separator).toHaveAttribute('aria-valuenow', '270');
    for (let i = 0; i < 20; i++) fireEvent.keyDown(separator, { key: 'ArrowDown' });
    expect(separator).toHaveAttribute('aria-valuenow', '150');
    await user.click(screen.getByRole('button', { name: 'Alt paneli kapat' }));
    expect(screen.queryByRole('tabpanel')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Alt paneli aç' }));
    expect(screen.getByRole('separator', { name: 'Alt panel yüksekliği' })).toHaveAttribute('aria-valuenow', '150');
    expect(screen.getByRole('tabpanel', { name: 'Osiloskop' })).toBeInTheDocument();
  });

  it('Phase 2 içerik yuvalarını kabuk işlevleriyle birlikte sunar', () => {
    render(<Shell documentTitle="Test devresi" status="Düzenleniyor" library={<button>Özel komponent</button>} toolbar={<button>Özel geri al</button>}><div>SVG editör yuvası</div></Shell>);
    expect(screen.getByText('Test devresi')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Düzenleniyor');
    expect(screen.getByRole('button', { name: 'Özel komponent' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Özel geri al' })).toBeInTheDocument();
    expect(screen.getByText('SVG editör yuvası')).toBeInTheDocument();
  });
});
