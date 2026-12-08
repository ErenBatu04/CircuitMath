import { useEffect, useId, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';
import { CircuitLogo, Icon, type IconName } from './icons';
import { CATEGORIES } from '../library';
import './styles.css';

export interface ShellProps {
  children?: ReactNode;
  library?: ReactNode;
  documentTitle?: string;
  toolbar?: ReactNode;
  onNew?: () => void;
  onLibraryOpen?: (category?: string) => void;
  status?: string;
  onRun?: () => void;
  onStop?: () => void;
  running?: boolean;
  runDisabled?: boolean;
  simulationStatus?: string;
  measurements?: ReactNode;
  mathematics?: ReactNode;
  code?: ReactNode;
  requestedTab?: { id: string; serial: number } | null;
  scope?: ReactNode | ((active: boolean) => ReactNode);
  /** Phase 9: named save (Ctrl+S). Without it the save button stays disabled. */
  onSave?: () => void;
  saveTitle?: string;
  /** Phase 9: file/export items rendered in the Devreler menu. */
  fileMenu?: (close: () => void) => ReactNode;
  /** Phase 9: autosave / named-save status shown in the status bar. */
  persistenceStatus?: ReactNode;
  documentDirty?: boolean;
}

const libraryItems = [
  { name: 'Direnç', ref: 'R', symbol: 'resistor', group: 'Pasif elemanlar' },
  { name: 'Kondansatör', ref: 'C', symbol: 'capacitor', group: 'Pasif elemanlar' },
  { name: 'Bobin', ref: 'L', symbol: 'inductor', group: 'Pasif elemanlar' },
  { name: 'Diyot', ref: 'D', symbol: 'diode', group: 'Yarı iletkenler' },
  { name: 'Zener diyot', ref: 'ZD', symbol: 'zener', group: 'Yarı iletkenler' },
  { name: 'DC gerilim kaynağı', ref: 'V', symbol: 'dc', group: 'Kaynaklar ve bağlantılar' },
  { name: 'AC gerilim kaynağı', ref: 'V', symbol: 'ac', group: 'Kaynaklar ve bağlantılar' },
  { name: 'Toprak', ref: 'GND', symbol: 'ground', group: 'Kaynaklar ve bağlantılar' },
  { name: 'Anahtar', ref: 'S', symbol: 'switch', group: 'Kaynaklar ve bağlantılar' },
];

function LibrarySymbol({ kind }: { kind: string }) {
  const paths: Record<string, string> = {
    resistor: 'M1 12h7v-5h20v10H8v-5 M28 12h7',
    capacitor: 'M1 12h13 M14 4v16 M21 4v16 M21 12h14',
    inductor: 'M1 12h5c0-12 8-12 8 0 0-12 8-12 8 0 0-12 8-12 8 0h5',
    diode: 'M1 12h10 M11 5l13 7-13 7Z M24 5v14 M24 12h11',
    zener: 'M1 12h10 M11 5l13 7-13 7Z M20 3h4v18h4 M24 12h11',
    dc: 'M1 12h6 M29 12h6 M18 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22 M15 8h6 M18 5v6 M15 16h6',
    ac: 'M1 12h6 M29 12h6 M18 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22 M11 12c2-8 5-8 7 0s5 8 7 0',
    ground: 'M18 1v9 M6 10h24 M10 15h16 M14 20h8',
    switch: 'M1 15h9 M10 15l14-10 M26 15h9',
  };
  return <svg viewBox="0 0 36 24" width="36" height="24" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]} /></svg>;
}

function PlaceholderLibrary() {
  const [query, setQuery] = useState('');
  const filtered = libraryItems.filter(item => item.name.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));
  return <>
    <div className="cm-search-wrap"><Icon name="search" size={15} /><input type="search" aria-label="Komponent ara" placeholder="Komponent ara…" value={query} onChange={event => setQuery(event.target.value)} /></div>
    <div className="cm-library-list">
      {[...new Set(filtered.map(item => item.group))].map(group => <section className="cm-library-group" key={group} aria-label={group}>
        <h3>{group}</h3>
        {filtered.filter(item => item.group === group).map(item => <button className="cm-library-item" key={item.name} disabled title="Komponent ekleme Phase 2'de kullanılabilecek">
          <span className="cm-symbol"><LibrarySymbol kind={item.symbol} /></span><span>{item.name}</span><span className="cm-reference">{item.ref}</span>
        </button>)}
      </section>)}
      {filtered.length === 0 && <p className="cm-no-results">Eşleşen komponent bulunamadı.</p>}
    </div>
    <p className="cm-library-note">Komponent ekleme Phase 2'de açılacak.</p>
  </>;
}

const tabs: { id: string; title: string; icon: IconName }[] = [
  { id: 'scope', title: 'Osiloskop', icon: 'scope' },
  { id: 'measurements', title: 'Ölçümler', icon: 'measure' },
  { id: 'math', title: 'Matematik', icon: 'math' },
  { id: 'code', title: 'Kod', icon: 'code' },
];

function DisabledControl({ title, icon, children, className = '' }: { title: string; icon: IconName; children?: ReactNode; className?: string }) {
  return <span title={title}><button type="button" className={`cm-button ${className}`} aria-label={children ? undefined : title.split(' — ')[0]} disabled><Icon name={icon} size={16} />{children}</button></span>;
}

function initialTheme(): 'light' | 'dark' {
  try { const stored = localStorage.getItem('circuitmath.theme'); if (stored === 'light' || stored === 'dark') return stored; } catch { /* Storage is optional. */ }
  return 'light';
}

export function Shell({ children, library, documentTitle = 'Adsız devre', toolbar, onNew, onLibraryOpen, status = 'Çalışma alanı hazır', onRun, onStop, running, runDisabled, simulationStatus, measurements, mathematics, code, requestedTab, scope, onSave, saveTitle, fileMenu, persistenceStatus, documentDirty }: ShellProps) {
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [panelHeight, setPanelHeight] = useState(250);
  const [activeTab, setActiveTab] = useState('scope');
  useEffect(() => { if (requestedTab && tabs.some(tab => tab.id === requestedTab.id)) { setActiveTab(requestedTab.id); setPanelOpen(true); } }, [requestedTab]);
  const menuRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number } | null>(null);
  const uniqueId = useId();
  const tabId = (id: string) => `${uniqueId}-tab-${id}`;
  const panelId = (id: string) => `${uniqueId}-panel-${id}`;

  useEffect(() => {
    try { localStorage.setItem('circuitmath.theme', theme); } catch { /* Theme still works when storage is blocked. */ }
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const close = (event: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenuOpen(false); setSettingsOpen(false); } };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, []);

  const clampPanelHeight = (height: number) => Math.min(Math.max(height, 150), Math.max(150, window.innerHeight * .65));
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragRef.current = { startY: event.clientY, startHeight: panelHeight };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const resize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current) setPanelHeight(clampPanelHeight(dragRef.current.startHeight + dragRef.current.startY - event.clientY));
  };

  return <div className="cm-app" data-theme={theme}>
    <header className="cm-topbar">
      <a className="cm-brand" href="#" aria-label="CircuitMath ana çalışma alanı" onClick={event => event.preventDefault()}><CircuitLogo /><span>Circuit<span className="cm-brand-light">Math</span></span></a>
      <div className="cm-header-divider" />
      <div className="cm-menu-container" ref={menuRef}>
        <button className={`cm-button cm-menu-trigger ${menuOpen ? 'is-active' : ''}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>Devreler <Icon name="chevron" size={14} /></button>
        {menuOpen && <div className="cm-menu" role="menu" aria-label="Devreler">
          <button role="menuitem" onClick={() => { onNew?.(); setMenuOpen(false); }} disabled={!onNew}><Icon name="plus" size={16} /><span>Yeni boş devre</span></button>
          {fileMenu && <>{fileMenu(() => setMenuOpen(false))}</>}
          <div className="cm-menu-divider" />
          <p className="cm-menu-label">HAZIR DEVRE KÜTÜPHANESİ</p>
          {CATEGORIES.map(label => <button key={label} role="menuitem" disabled={!onLibraryOpen} onClick={() => { onLibraryOpen?.(label); setMenuOpen(false); }}><Icon name="folder" size={15} /><span>{label}</span>{!onLibraryOpen && <span className="cm-coming">Yakında</span>}</button>)}
        </div>}
      </div>
      {onSave ? <button className="cm-button cm-icon-button" aria-label="Devreyi kaydet" title={saveTitle ?? 'Kaydet (Ctrl+S)'} onClick={onSave}><Icon name="save" size={16} /></button> : <DisabledControl title="Devreyi kaydet — Kaydetme henüz kullanılamıyor" icon="save" />}
      <div className="cm-header-divider" />
      <div className="cm-history-tools">{toolbar ?? <><DisabledControl title="Geri al — Henüz işlem yok" icon="undo" /><DisabledControl title="İleri al — Henüz işlem yok" icon="redo" /></>}</div>
      <div className="cm-document-title"><span className="cm-title-dot" />{documentTitle}{documentDirty && <span className="cm-dirty-mark" title="Kaydedilmemiş değişiklikler" aria-label="Kaydedilmemiş değişiklikler"> •</span>}</div>
      <div className="cm-simulation-controls" aria-label="Simülasyon kontrolleri">
        {onRun ? <button className="cm-button cm-run-button" title="Seçili analizi çalıştır" disabled={runDisabled || running} onClick={() => { onRun(); setActiveTab('measurements'); setPanelOpen(true); }}><Icon name="play" size={16} />Başlat</button> : <DisabledControl title="Simülasyonu başlat — Simülasyon motoru henüz hazır değil" icon="play" className="cm-run-button">Başlat</DisabledControl>}
        <DisabledControl title="Duraklat — Bu sürümde kullanılamıyor" icon="pause" />
        {onStop ? <button className="cm-button cm-icon-button" aria-label="Durdur" title="Transient analizi iptal et" disabled={!running} onClick={onStop}><Icon name="stop" size={16} /></button> : <DisabledControl title="Durdur — DC tek çözüm işlemidir" icon="stop" />}
        <DisabledControl title="Tek adım — Bu sürümde kullanılamıyor" icon="step" />
      </div>
      <div className="cm-header-divider" />
      <button className="cm-button cm-icon-button" aria-label={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'} title={theme === 'light' ? 'Koyu tema' : 'Açık tema'} onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}><Icon name={theme === 'light' ? 'moon' : 'sun'} /></button>
      <button className={`cm-button cm-icon-button ${settingsOpen ? 'is-active' : ''}`} aria-label="Ayarlar" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><Icon name="settings" /></button>
    </header>

    <div className="cm-workspace">
      <aside className={`cm-sidebar ${sidebarOpen ? '' : 'is-collapsed'}`} aria-label="Komponent kütüphanesi">
        <div className="cm-sidebar-heading"><h2>Komponentler</h2><button className="cm-button cm-icon-button" aria-label={sidebarOpen ? 'Komponent panelini daralt' : 'Komponent panelini genişlet'} aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(value => !value)}><Icon name="panel" size={17} /></button></div>
        {sidebarOpen && <div className="cm-sidebar-content">{library ?? <PlaceholderLibrary />}</div>}
        {sidebarOpen && <div className="cm-sidebar-footer"><Icon name="cursor" size={14} /><span>Devreni oluştur, adım adım incele.</span></div>}
      </aside>

      <main className="cm-main" aria-label="Devre çalışma alanı">
        <div className="cm-canvas-region">
          {children ?? <div className="cm-empty-canvas">
            <div className="cm-canvas-caption"><span className="cm-caption-label">ÇALIŞMA ALANI</span><h1>İlk bağlantıyla başlar.</h1><p>Devrenizi oluşturmak için soldaki<br />komponent kütüphanesini kullanın.</p><span className="cm-phase-note">Editör bir sonraki aşamada açılacak.</span></div>
          </div>}
        </div>

        <section className={`cm-bottom-panel ${panelOpen ? '' : 'is-closed'}`} style={{ height: panelOpen ? panelHeight : 43 }} aria-label="Analiz paneli" ref={panelRef}>
          {panelOpen && <div className="cm-resize-handle" role="separator" aria-label="Alt panel yüksekliği" aria-orientation="horizontal" aria-valuenow={Math.round(panelHeight)} aria-valuemin={150} aria-valuemax={Math.round(Math.max(150, window.innerHeight * .65))} tabIndex={0}
            onPointerDown={startResize} onPointerMove={resize} onPointerUp={() => { dragRef.current = null; }} onPointerCancel={() => { dragRef.current = null; }}
            onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setPanelHeight(value => clampPanelHeight(value + (event.key === 'ArrowUp' ? 20 : -20))); } }}><span /></div>}
          <div className="cm-bottom-heading">
            <div className="cm-tabs" role="tablist" aria-label="Analiz sekmeleri">{tabs.map((tab, index) => <button id={tabId(tab.id)} key={tab.id} role="tab" aria-selected={activeTab === tab.id} aria-controls={panelId(tab.id)} tabIndex={activeTab === tab.id ? 0 : -1} className={`cm-tab ${activeTab === tab.id ? 'is-active' : ''}`} onClick={() => { setActiveTab(tab.id); setPanelOpen(true); }} onKeyDown={event => { if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]; setActiveTab(next.id); document.getElementById(tabId(next.id))?.focus(); } }}><Icon name={tab.icon} size={15} />{tab.title}</button>)}</div>
            <div className="cm-panel-actions"><span className="cm-no-data">{simulationStatus ?? 'Veri bekleniyor'}</span><button className="cm-button cm-icon-button" aria-label={panelOpen ? 'Alt paneli kapat' : 'Alt paneli aç'} aria-expanded={panelOpen} onClick={() => setPanelOpen(value => !value)}><Icon name="chevron" size={16} style={{ transform: panelOpen ? '' : 'rotate(180deg)' }} /></button></div>
          </div>
          {scope && <div hidden={!panelOpen || activeTab !== 'scope'} id={panelId('scope')} role="tabpanel" aria-labelledby={tabId('scope')} className="cm-panel-content">{typeof scope === 'function' ? scope(panelOpen && activeTab === 'scope') : scope}</div>}
          {panelOpen && (!scope || activeTab !== 'scope') && <div id={panelId(activeTab)} role="tabpanel" aria-labelledby={tabId(activeTab)} className="cm-panel-content">
            {activeTab === 'measurements' && measurements ? measurements : activeTab === 'math' && mathematics ? mathematics : activeTab === 'code' && code ? code : activeTab === 'scope' ? <div className="cm-scope-layout">
              <div className="cm-scope-channels"><span className="cm-channel-name"><i className="cm-ch1" />CH1<span>Bağlı değil</span></span><span className="cm-channel-name"><i className="cm-ch2" />CH2<span>Bağlı değil</span></span><span className="cm-differential-note">Bağımsız ± problar</span></div>
              <div className="cm-scope-empty" data-testid="scope-empty"><Icon name="scope" size={25} /><p>Henüz sinyal yok</p><span>Problar bağlanmadığında osiloskop boş kalır.</span></div>
            </div> : <div className="cm-analysis-empty"><Icon name={tabs.find(tab => tab.id === activeTab)!.icon} size={24} /><p>{activeTab === 'measurements' ? 'Henüz ölçüm yok' : activeTab === 'math' ? 'Henüz çözüm izi yok' : onRun ? 'Kod paneli sonraki aşamada' : 'Motor kaynakları henüz hazır değil'}</p><span>{activeTab === 'measurements' ? 'Ölçümler, geçerli simülasyon sonuçlarından hesaplanacak.' : activeTab === 'math' ? 'Denklemler ve çözüm adımları gerçek motor verileriyle gösterilecek.' : 'Kod paneli, çalıştırılan simülasyon motorunun gerçek kaynaklarını gösterecek.'}</span></div>}
          </div>}
        </section>
      </main>
    </div>

    <footer className="cm-statusbar"><div><span className="cm-status-dot" /><span role="status">{status}</span>{persistenceStatus}</div><div className="cm-status-detail"><span>{onRun ? 'Genel MNA · DC / Transient' : 'Simülasyon motoru henüz hazır değil'}</span><span className="cm-status-separator" /><span>CircuitMath · Yerel çalışma alanı</span></div></footer>

    {settingsOpen && <div className="cm-settings" role="dialog" aria-label="Çalışma alanı ayarları"><div className="cm-settings-heading"><h2>Çalışma alanı</h2><button className="cm-button cm-icon-button" aria-label="Ayarları kapat" onClick={() => setSettingsOpen(false)}><Icon name="close" size={16} /></button></div><div className="cm-settings-row"><span>Görünüm</span><button className="cm-button cm-text-button" onClick={() => setTheme(value => value === 'light' ? 'dark' : 'light')}><Icon name={theme === 'light' ? 'sun' : 'moon'} size={16} />{theme === 'light' ? 'Açık tema' : 'Koyu tema'}</button></div><p>Tema tercihiniz bu tarayıcıda saklanır.</p><div className="cm-menu-divider" /><p>{onRun ? 'Analiz ayarlarından DC veya transient seçin. Durdur zaman analizini iptal eder. Osiloskopta kanal ekleyip bağımsız ± probları bağlayın.' : 'Simülasyon ayarları motor kullanıma hazır olduğunda eklenecek.'}</p></div>}
  </div>;
}

export default Shell;
