import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App';

describe('kabuk ve editör kısayol sınırları', () => {
  it('alt panel veya veri penceresi kısayolları seçili devreyi değiştirmez', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Direnç ekle' }));
    const component = screen.getByRole('button', { name: 'R1 Direnç' });
    fireEvent.keyDown(component, { key: 'Enter' });
    await user.click(screen.getByRole('button', { name: 'Özellikleri kapat' }));
    const originalTransform = component.parentElement?.getAttribute('transform');
    fireEvent.keyDown(screen.getByRole('separator', { name: 'Alt panel yüksekliği' }), { key: 'ArrowUp' });
    expect(component.parentElement).toHaveAttribute('transform', originalTransform);
    await user.click(screen.getByRole('button', { name: 'Devre verisini incele' }));
    const json = screen.getByLabelText('Devre JSON içeriği');
    fireEvent.keyDown(json, { key: 'Delete' });
    fireEvent.keyDown(json, { key: 'r' });
    expect(screen.getByRole('button', { name: 'R1 Direnç' })).toBeInTheDocument();
    expect(component.parentElement).toHaveAttribute('transform', originalTransform);
    fireEvent.keyDown(json, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Devre verisi' })).not.toBeInTheDocument();
  });
});
