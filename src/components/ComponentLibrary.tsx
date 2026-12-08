import { useState } from 'react';
import { CATALOG } from '../domain/catalog';
import type { ComponentKind } from '../domain/types';
import { ComponentSymbol } from './ComponentSymbol';
import './components.css';

export interface ComponentLibraryProps { onAdd: (kind: ComponentKind) => void }

export function ComponentLibrary({ onAdd }: ComponentLibraryProps) {
  const [query, setQuery] = useState('');
  const filtered = CATALOG.filter(item => item.label.toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr')));
  const categories = [...new Set(filtered.map(item => item.category))];
  return <div className="cm-component-library">
    <div className="cm-search-wrap"><input aria-label="Komponent ara" type="search" placeholder="Komponent ara…" value={query} onChange={event => setQuery(event.target.value)} /></div>
    <div className="cm-library-list">
      {categories.map(category => <section key={category} className="cm-library-group" aria-label={category}>
        <h3>{category}</h3>
        {filtered.filter(item => item.category === category).map(item => <button type="button" key={item.kind} className="cm-library-item cm-component-item" draggable
          aria-label={`${item.label} ekle`} title={`${item.label}: ${item.description ?? 'Tuvale sürükleyin veya eklemek için tıklayın.'}`}
          onDragStart={event => { event.dataTransfer.setData('application/circuitmath-component', item.kind); event.dataTransfer.effectAllowed = 'copy'; }}
          onClick={() => onAdd(item.kind)}>
          <span className="cm-symbol"><svg width="40" height="40" viewBox="-52 -48 104 96" aria-hidden="true"><ComponentSymbol kind={item.kind} /></svg></span>
          <span>{item.label}</span><span className="cm-reference">{item.prefix}</span>
        </button>)}
      </section>)}
      {filtered.length === 0 && <p className="cm-no-results">Eşleşen komponent bulunamadı.</p>}
    </div>
    <p className="cm-library-note">Tuvale sürükleyin veya tıklayın. C/L, dalga kaynakları ve diyot ailesi için transient analizini seçin.</p>
  </div>;
}

export default ComponentLibrary;
