import { beforeEach, describe, expect, it } from 'vitest';
import { instantiateTemplate } from '../src/library';
import { createCircuitFile, emptyView, contentKey } from '../src/persistence/format';
import { AUTOSAVE_KEY, CircuitRepository, StorageError, type StorageLike } from '../src/persistence/storage';
import { bootWorkspace } from '../src/state/usePersistence';

class MemoryStorage implements StorageLike {
  data = new Map<string, string>(); quota = Infinity; fail = false;
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (this.fail) throw new DOMException('denied', 'SecurityError');
    const used = [...this.data.entries()].filter(([k]) => k !== key).reduce((sum, [k, v]) => sum + k.length + v.length, 0);
    if (used + key.length + value.length > this.quota) throw new DOMException('full', 'QuotaExceededError');
    this.data.set(key, value);
  }
  removeItem(key: string) { this.data.delete(key); }
}
let clock = 0;
const now = () => new Date(Date.UTC(2026, 11, 7, 12, 0, clock++));

describe('Phase 9 yerel kayıt deposu', () => {
  let storage: MemoryStorage, repo: CircuitRepository;
  beforeEach(() => { storage = new MemoryStorage(); repo = new CircuitRepository(storage, now); clock = 0; });

  it('kaydeder, listeler, arar ve yeniden açar; tarih bilgisi tutar', () => {
    const rc = repo.save(instantiateTemplate('rc-charge'), 'RC şarj ölçümü', null);
    const rl = repo.save(instantiateTemplate('rl-step'), 'RL basamak', null);
    expect(repo.list().map(s => s.name)).toEqual(['RL basamak', 'RC şarj ölçümü']);
    expect(repo.list('ŞARJ').map(s => s.id)).toEqual([rc.circuit.id]);
    expect(repo.list('olmayan')).toEqual([]);
    const loaded = repo.load(rl.circuit.id);
    expect(loaded.document.title).toBe('RL basamak');
    expect(Date.parse(loaded.circuit.createdAt)).toBeLessThanOrEqual(Date.parse(loaded.circuit.updatedAt));
    expect(repo.list()[0]).toMatchObject({ components: rl.document.components.length, analysis: 'transient' });
  });

  it('aynı kimlikle üzerine yazar, oluşturma tarihini korur; farklı kaydet yeni kimlik verir', () => {
    const doc = instantiateTemplate('divider');
    const first = repo.save(doc, 'Bölücü', null);
    const second = repo.save({ ...doc, components: doc.components.map(c => c.kind === 'resistor' ? { ...c, parameters: { resistance: 2200 } } : c) }, 'Bölücü', first.circuit.id);
    expect(second.circuit.id).toBe(first.circuit.id);
    expect(second.circuit.createdAt).toBe(first.circuit.createdAt);
    expect(second.circuit.updatedAt > first.circuit.updatedAt).toBe(true);
    expect(repo.list()).toHaveLength(1);
    const copy = repo.save(doc, 'Bölücü 2', null);
    expect(copy.circuit.id).not.toBe(first.circuit.id);
    expect(repo.list()).toHaveLength(2);
  });

  it('17 · devreyi çoğaltır (ayrı kimlik, aynı içerik)', () => {
    const original = repo.save(instantiateTemplate('opamp-inverting'), 'Eviren yükselteç', null);
    const copy = repo.duplicate(original.circuit.id);
    expect(copy.id).not.toBe(original.circuit.id);
    expect(copy.name).toBe('Eviren yükselteç (kopya)');
    const loaded = repo.load(copy.id);
    expect(contentKey({ ...loaded.document, title: original.document.title })).toBe(contentKey(original.document));
  });

  it('18 · yeniden adlandırır; boş adı reddeder', () => {
    const saved = repo.save(instantiateTemplate('series'), 'Seri', null);
    expect(repo.rename(saved.circuit.id, '  Seri devre  ').name).toBe('Seri devre');
    expect(repo.load(saved.circuit.id).document.title).toBe('Seri devre');
    expect(() => repo.rename(saved.circuit.id, '   ')).toThrow(/boş olamaz/);
  });

  it('19 · siler; silinen devre açılamaz', () => {
    const saved = repo.save(instantiateTemplate('series'), 'Seri', null);
    repo.remove(saved.circuit.id);
    expect(repo.list()).toEqual([]);
    expect(() => repo.load(saved.circuit.id)).toThrow(/bulunamadı/);
  });

  it('20 · kota dolduğunda ve depolama reddettiğinde anlaşılır hata verir, eski kaydı bozmaz', () => {
    const saved = repo.save(instantiateTemplate('series'), 'Seri', null);
    storage.quota = [...storage.data.values()].reduce((s, v) => s + v.length, 0) + 600;
    expect(() => repo.save(instantiateTemplate('rlc-under'), 'Büyük', null)).toThrow(StorageError);
    try { repo.save(instantiateTemplate('rlc-under'), 'Büyük', null); } catch (error) { expect((error as StorageError).quota).toBe(true); expect((error as Error).message).toMatch(/kayıt alanı doldu/); }
    expect(repo.list().map(s => s.id)).toEqual([saved.circuit.id]);
    expect(repo.load(saved.circuit.id).document.title).toBe('Seri');
    storage.quota = Infinity; storage.fail = true;
    expect(() => repo.save(instantiateTemplate('series'), 'X', null)).toThrow(/reddetti/);
    expect(() => repo.writeAutosave({ file: createCircuitFile(instantiateTemplate('series'), { id: 'circuit-a', name: 'a', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }), savedId: null, dirty: true })).toThrow(StorageError);
  });

  it('bozuk kayıtlı devre güvenli biçimde reddedilir', () => {
    const saved = repo.save(instantiateTemplate('series'), 'Seri', null);
    storage.setItem(`circuitmath.v1.saved.${saved.circuit.id}`, '{bozuk');
    expect(() => repo.load(saved.circuit.id)).toThrow(/okunamadı/);
  });

  it('15/16 · otomatik kayıt adlandırılmış kayıtlardan ayrıdır ve açılışta geri yüklenir', () => {
    const doc = instantiateTemplate('rc-ac');
    const named = repo.save(doc, 'RC AC', null);
    const edited = { ...doc, components: doc.components.map(c => c.kind === 'resistor' ? { ...c, parameters: { resistance: 4700 } } : c) };
    repo.writeAutosave({ file: createCircuitFile(edited, { ...named.circuit }, { scope: { timeDiv: 5e-4 }, editor: { x: 1, y: 2, zoom: 1.25 } }), savedId: named.circuit.id, dirty: true });
    expect(repo.list()).toHaveLength(1);
    expect(repo.load(named.circuit.id).document.components.find(c => c.kind === 'resistor')!.parameters.resistance).not.toBe(4700);
    const boot = bootWorkspace(storage);
    expect(boot.error).toBe('');
    expect(boot.record!.savedId).toBe(named.circuit.id);
    expect(boot.record!.dirty).toBe(true);
    expect(boot.record!.file.document.components.find(c => c.kind === 'resistor')!.parameters.resistance).toBe(4700);
    expect(boot.record!.file.view).toEqual({ scope: { timeDiv: 5e-4 }, editor: { x: 1, y: 2, zoom: 1.25 } });
    repo.remove(named.circuit.id);
    expect(bootWorkspace(storage).record!.savedId).toBeNull();
  });

  it('bozuk otomatik kayıt görünür hata verir ve uygulamayı boş çalışma alanıyla açar', () => {
    storage.setItem(AUTOSAVE_KEY, '{"version":1,"file":{"format":"circuitmath-circuit","formatVersion":1}}');
    const boot = bootWorkspace(storage);
    expect(boot.record).toBeNull();
    expect(boot.error).toMatch(/Otomatik kayıt doğrulanamadı/);
    expect(bootWorkspace(null).error).toMatch(/depolaması kullanılamıyor/);
    expect(emptyView()).toEqual({ scope: { timeDiv: null }, editor: null });
  });
});
