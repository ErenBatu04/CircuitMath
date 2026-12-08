import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CircuitLibrary } from '../src/ui/CircuitLibrary';
import { Shell } from '../src/ui/Shell';
import { TEMPLATES, CATEGORIES } from '../src/library';
import App from '../src/App';

describe('Phase 7 accessible searchable library and safe opening', () => {
  it('renders bounded real SVG previews, searches Turkish circuit names and filters categories', async () => {
    const start=performance.now(), user=userEvent.setup(); render(<CircuitLibrary onOpen={()=>{}} onClose={()=>{}} hasWork={false}/>);
    const modal=screen.getByRole('dialog',{name:'Hazır devre kütüphanesi'});
    expect(within(modal).getAllByRole('img').length).toBeLessThanOrEqual(12);
    expect(within(modal).getAllByRole('img')[0].querySelector('svg')??within(modal).getAllByRole('img')[0]).toHaveAttribute('viewBox');
    const target=TEMPLATES.find(t=>t.category===CATEGORIES[1])!;
    fireEvent.change(screen.getByLabelText('Devre kategorisi'),{target:{value:CATEGORIES[1]}});
    expect(screen.getByRole('button',{name:`${target.name} devresini aç`})).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Devre kategorisi'),{target:{value:''}});
    await user.type(screen.getByRole('searchbox',{name:'Devre ara'}),'__olmayan_devre__');
    expect(within(modal).queryAllByRole('img')).toHaveLength(0);
    await user.clear(screen.getByRole('searchbox',{name:'Devre ara'}));
    await user.type(screen.getByRole('searchbox',{name:'Devre ara'}),TEMPLATES[0].name.toLocaleUpperCase('tr-TR'));
    expect(screen.getByRole('button',{name:`${TEMPLATES[0].name} devresini aç`})).toBeInTheDocument();
    console.info('LIBRARY_UI_BENCHMARK',JSON.stringify({templates:TEMPLATES.length,renderSearchMs:performance.now()-start}));
  });
  it('opens a new copy directly in an empty workspace and warns before replacing existing work', async () => {
    const user=userEvent.setup(), onOpen=vi.fn();
    const view=render(<CircuitLibrary onOpen={onOpen} onClose={()=>{}} hasWork={false}/>);
    await user.click(screen.getByRole('button',{name:`${TEMPLATES[0].name} devresini aç`})); expect(onOpen).toHaveBeenCalledWith(TEMPLATES[0].id);
    view.rerender(<CircuitLibrary onOpen={onOpen} onClose={()=>{}} hasWork/>);
    await user.click(screen.getByRole('button',{name:`${TEMPLATES[0].name} devresini aç`}));
    const confirmation=screen.getByRole('alertdialog',{name:'Devre değişikliğini onayla'}); expect(onOpen).toHaveBeenCalledTimes(1);
    await user.click(within(confirmation).getByRole('button',{name:'İptal et, mevcut devrede kal'})); expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:`${TEMPLATES[0].name} devresini aç`}));
    await user.click(screen.getByRole('button',{name:'Devam et, devreyi aç'})); expect(onOpen).toHaveBeenCalledTimes(2);
  });
  it('opens the six supported categories from the common menu without Yakında labels', async () => {
    const user=userEvent.setup(), onLibraryOpen=vi.fn(); render(<Shell onLibraryOpen={onLibraryOpen}/>);
    await user.click(screen.getByRole('button',{name:'Devreler'}));
    expect(screen.queryByText('Yakında')).not.toBeInTheDocument();
    for(const category of CATEGORIES) expect(screen.getByRole('menuitem',{name:new RegExp(category)})).toBeEnabled();
    await user.click(screen.getByRole('menuitem',{name:new RegExp(CATEGORIES[0])})); expect(onLibraryOpen).toHaveBeenCalledWith(CATEGORIES[0]);
  });
  it('opens an editable template in the actual App, reuses the common simulation controls and warns on replacement',async()=>{
    const user=userEvent.setup();render(<App/>);
    await user.click(screen.getByRole('button',{name:'Devreler'}));
    await user.click(screen.getByRole('menuitem',{name:'Temel devreler'}));
    await user.click(screen.getByRole('button',{name:`${TEMPLATES[0].name} devresini aç`}));
    expect(screen.queryByRole('dialog',{name:'Hazır devre kütüphanesi'})).not.toBeInTheDocument();
    expect(screen.getByRole('textbox',{name:'Vin kanal adı'})).toHaveValue('Vin');
    await user.click(screen.getByRole('button',{name:'Başlat'}));
    expect(screen.getByRole('status')).toHaveTextContent('DC çözümü tamamlandı');
    await user.click(screen.getByRole('button',{name:'Devreler'})); await user.click(screen.getByRole('menuitem',{name:'Temel devreler'}));
    await user.click(screen.getByRole('button',{name:`${TEMPLATES[1].name} devresini aç`}));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:'İptal et, mevcut devrede kal'}));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
