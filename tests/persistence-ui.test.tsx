import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';
import { instantiateTemplate } from '../src/library';
import { createCircuitFile, serializeCircuitFile } from '../src/persistence/format';
import { AUTOSAVE_KEY, CircuitRepository } from '../src/persistence/storage';
import type { CircuitDocument } from '../src/domain/types';

const meta = (name: string) => ({ id: `circuit-${name.replace(/\W/g, '')}`, name, createdAt: '2026-12-07T10:00:00.000Z', updatedAt: '2026-12-07T10:00:00.000Z' });
function seedAutosave(doc: CircuitDocument, savedId: string | null = null, dirty = true) {
  localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ version: 1, savedAt: '2026-12-07T10:00:00.000Z', file: createCircuitFile(doc, meta(doc.title), { scope: { timeDiv: 1e-3 }, editor: { x: 10, y: 20, zoom: 1.2 } }), savedId, dirty }));
}
const title = () => document.querySelector('.cm-document-title')!.textContent!;
const autosaved = () => JSON.parse(localStorage.getItem(AUTOSAVE_KEY) ?? 'null');

describe('Phase 9 kayıt arayüzü', () => {
  it('15/16 · çalışma alanını gecikmeli otomatik kaydeder ve yeniden açılışta geri yükler', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    expect(autosaved()).toBeNull(); // not written on every change
    await waitFor(() => expect(autosaved()?.file.document.components).toHaveLength(1), { timeout: 3000 });
    expect(screen.getByTestId('autosave-status')).toHaveTextContent(/Otomatik kaydedildi/);
    expect(autosaved().savedId).toBeNull();
    expect(autosaved().file.document).not.toHaveProperty('result');
    first.unmount();
    render(<App />);
    expect(screen.getByRole('button', { name: 'R1 Direnç' })).toBeInTheDocument();
    expect(screen.getByTestId('autosave-status')).toHaveTextContent('Son çalışma alanı geri yüklendi');
  });

  it('otomatik kayıt adlandırılmış kayıtlardan ayrıdır; Ctrl+S adı sorar ve kaydeder', async () => {
    const user = userEvent.setup();
    seedAutosave({ ...instantiateTemplate('divider'), title: 'Bölücü taslak' });
    render(<App />);
    expect(title()).toContain('Bölücü taslak');
    expect(new CircuitRepository(localStorage).list()).toHaveLength(0);
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Farklı kaydet' });
    expect(within(dialog).getByText(/Tarayıcı verileri\/site verileri silinirse/)).toBeInTheDocument();
    const input = within(dialog).getByRole('textbox', { name: 'Devre adı' });
    await user.clear(input); await user.type(input, 'Gerilim bölücü');
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet' }));
    expect(new CircuitRepository(localStorage).list().map(s => s.name)).toEqual(['Gerilim bölücü']);
    expect(title()).toContain('Gerilim bölücü');
    expect(screen.queryByLabelText('Kaydedilmemiş değişiklikler')).not.toBeInTheDocument();
    expect(screen.getByText(/Gerilim bölücü” bu tarayıcıya kaydedildi/)).toBeInTheDocument();
  });

  it('21 · kaydedilmemiş değişiklik varken başka devre açmadan önce uyarır', async () => {
    const user = userEvent.setup();
    const repo = new CircuitRepository(localStorage);
    repo.save(instantiateTemplate('rc-charge'), 'Kayıtlı RC', null);
    seedAutosave({ ...instantiateTemplate('series'), title: 'Kaydedilmemiş seri' });
    render(<App />);
    expect(screen.getByLabelText('Kaydedilmemiş değişiklikler')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Devreler' }));
    await user.click(screen.getByRole('menuitem', { name: /Devreyi aç \/ Kayıtlı devreler/ }));
    await user.click(screen.getByRole('button', { name: 'Kayıtlı RC devresini aç' }));
    const warning = screen.getByRole('dialog', { name: 'Başka devre açmadan önce' });
    await user.click(within(warning).getByRole('button', { name: 'Vazgeç' }));
    expect(title()).toContain('Kaydedilmemiş seri');
    await user.click(screen.getByRole('button', { name: 'Kayıtlı RC devresini aç' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Başka devre açmadan önce' })).getByRole('button', { name: 'Kaydetmeden aç' }));
    expect(title()).toContain('Kayıtlı RC');
    expect(screen.queryByLabelText('Kaydedilmemiş değişiklikler')).not.toBeInTheDocument();
  });

  it('kayıtlı devreler penceresinde arar, çoğaltır, yeniden adlandırır ve onayla siler', async () => {
    const user = userEvent.setup();
    const repo = new CircuitRepository(localStorage);
    repo.save(instantiateTemplate('rc-charge'), 'RC şarj', null);
    repo.save(instantiateTemplate('rl-step'), 'RL basamak', null);
    render(<App />);
    fireEvent.keyDown(window, { key: 'o', ctrlKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Kayıtlı devreler' });
    await user.type(within(dialog).getByRole('searchbox', { name: 'Kayıtlı devre ara' }), 'şarj');
    expect(within(dialog).getAllByRole('row')).toHaveLength(2);
    await user.click(within(dialog).getByRole('button', { name: 'RC şarj devresini çoğalt' }));
    expect(within(screen.getByRole('dialog', { name: 'Kayıtlı devreler' })).getByText('RC şarj (kopya)')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'RC şarj (kopya) devresini yeniden adlandır' }));
    const rename = screen.getByRole('dialog', { name: 'Devreyi yeniden adlandır' });
    await user.clear(within(rename).getByRole('textbox')); await user.type(within(rename).getByRole('textbox'), 'RC ikinci');
    await user.click(within(rename).getByRole('button', { name: 'Yeniden adlandır' }));
    await user.clear(screen.getByRole('searchbox', { name: 'Kayıtlı devre ara' }));
    await user.click(screen.getByRole('button', { name: 'RC ikinci devresini sil' }));
    const confirm = screen.getByRole('dialog', { name: 'Kayıtlı devreyi sil' });
    expect(confirm).toHaveTextContent('geri alınamaz');
    await user.click(within(confirm).getByRole('button', { name: 'Kalıcı olarak sil' }));
    expect(repo.list().map(s => s.name).sort()).toEqual(['RC şarj', 'RL basamak']);
  });

  it('bozuk JSON içe aktarma reddedilir ve mevcut devre korunur; geçerli dosya açılır', async () => {
    const user = userEvent.setup();
    seedAutosave({ ...instantiateTemplate('series'), title: 'Mevcut devre' }, null, false);
    render(<App />);
    const input = screen.getByTestId('import-input') as HTMLInputElement;
    await user.upload(input, new File(['{bozuk json'], 'kotu.circuitmath.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/İçe aktarılamadı: Dosya geçerli JSON değil.*Mevcut devreniz değişmedi/);
    expect(title()).toContain('Mevcut devre');
    const good = serializeCircuitFile(createCircuitFile({ ...instantiateTemplate('rc-charge'), title: 'Gelen RC' }, meta('Gelen RC')));
    await user.upload(input, new File([good], 'gelen.circuitmath.json', { type: 'application/json' }));
    await waitFor(() => expect(title()).toContain('Gelen RC'));
    expect(screen.getByText(/içe aktarıldı.*yeniden hesaplayın/)).toBeInTheDocument();
  });

  it('dosya menüsü kayıt, içe/dışa aktarma, şema, osiloskop, CSV ve rapor işlemlerini sunar; paylaşım bulut iddiası taşımaz', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Devreler' }));
    for (const name of ['Yeni devre', /Devreyi aç/, /^Kaydet/, /Farklı kaydet/, /JSON içe aktar/, /JSON dışa aktar/, /Devre şemasını indir/, /Osiloskop grafiğini indir/, /CSV sonuçlarını indir/, /Akademik rapor oluştur/]) expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: /Paylaş/ }));
    const share = screen.getByRole('dialog', { name: 'Devreyi paylaş' });
    expect(share).toHaveTextContent(/sunucu veya hesap kullanmaz/);
    expect(share).toHaveTextContent(/URL\) ile paylaşım bu sürümde yoktur/);
  });

  it('25 · sonuç yokken osiloskop dışa aktarma düğmesi devre dışıdır ve neden gösterilir', async () => {
    const user = userEvent.setup();
    seedAutosave(instantiateTemplate('rc-charge'), null, false);
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Devreler' }));
    await user.click(screen.getByRole('menuitem', { name: /CSV sonuçlarını indir/ }));
    const dialog = screen.getByRole('dialog', { name: 'Dışa aktar' });
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/simülasyon sonucu yok/);
    expect(within(dialog).getByRole('button', { name: 'Osiloskop verisini indir' })).toBeDisabled();
  });
});
