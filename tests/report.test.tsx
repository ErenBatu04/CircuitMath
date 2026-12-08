import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { instantiateTemplate } from '../src/library';
import { simulateDC, simulateTransient } from '../src/engine';
import { buildExplanation } from '../src/explanation/model';
import { SOURCES } from '../src/explanation/sources';
import { updateParameters } from '../src/domain/document';
import { ReportBody, defaultReportOptions, reportSources, REPORT_SECTIONS, AcademicReport } from '../src/report/AcademicReport';

const allOn = () => { const o = defaultReportOptions(); o.sections.code = true; return o; };

describe('Phase 9 akademik rapor', () => {
  it('24 · DC raporu gerçek matematik izinden KCL, MNA matrisi ve çözüm vektörünü içerir', () => {
    const doc = instantiateTemplate('divider');
    const result = simulateDC(doc);
    const explanation = buildExplanation(doc, result);
    const { container } = render(<ReportBody document={doc} result={result} stale={false} selectedTime={null} options={allOn()} />);
    expect(screen.getByRole('heading', { level: 1, name: doc.title })).toBeInTheDocument();
    for (const section of REPORT_SECTIONS.filter(s => s.id !== 'title')) expect(container.querySelector(`[data-section="${section.id}"]`), section.id).not.toBeNull();
    const mna = container.querySelector('[data-section="mna"]')!;
    const x = within(mna as HTMLElement).getByRole('table', { name: 'x' });
    explanation.matrix!.x.forEach(value => expect(x.textContent).toContain(String(Number(value.toPrecision(8)))));
    const kcl = container.querySelector('[data-section="kirchhoff"]')!;
    expect(kcl.querySelectorAll('.cm-report-equation')).toHaveLength(explanation.kcl.length + explanation.kvl.length);
    for (const c of doc.components) expect(container.querySelector('[data-section="components"]')!.textContent).toContain(c.label);
    expect(container.querySelector('[data-section="schematic"] svg')).not.toBeNull();
    expect(container.querySelector('[data-section="dae"]')!.textContent).toContain('cebirseldir');
  });

  it('transient raporu DAE, sayısal yöntem, analitik karşılaştırma, osiloskop ve ölçümleri gerçek veriden içerir', () => {
    const doc = instantiateTemplate('rc-charge');
    const result = simulateTransient(doc);
    const explanation = buildExplanation(doc, result);
    const { container } = render(<ReportBody document={doc} result={result} stale={false} selectedTime={null} options={allOn()} />);
    expect(explanation.analytic.supported).toBe(true);
    expect(container.querySelector('[data-section="dae"]')!.textContent).not.toContain('cebirseldir');
    expect(container.querySelector('[data-section="analytic"] math')).not.toBeNull();
    expect(container.querySelector('[data-section="comparison"]')!.textContent).toContain(String(Number(explanation.analytic.maxAbsoluteError!.toPrecision(8))));
    expect(container.querySelector('[data-section="scope"] svg')).not.toBeNull();
    expect(container.querySelector('[data-section="measurements"] tbody tr')).not.toBeNull();
    for (const line of explanation.numerical.slice(0, 2)) expect(container.querySelector('[data-section="numerical"]')!.textContent).toContain(line);
    // Code listings are the exact executed modules (same ?raw sources as the Kod panel).
    const listed = reportSources(explanation);
    expect(listed.map(s => s.path)).toContain('src/engine/transient.ts');
    const transientSource = SOURCES.find(s => s.id === 'transient')!;
    const pre = [...container.querySelectorAll('[data-section="code"] pre')].map(p => p.textContent);
    expect(pre.some(text => text === transientSource.code.split('\n').slice(0, 60).join('\n'))).toBe(true);
  });

  it('eski veya eksik sonuçla matematik bölümlerini üretmez, uyarı gösterir', () => {
    const doc = instantiateTemplate('rc-charge');
    const result = simulateTransient(doc);
    const resistor = doc.components.find(c => c.kind === 'resistor')!;
    const edited = updateParameters(doc, resistor.id, { resistance: 3 * resistor.parameters.resistance });
    const { container } = render(<ReportBody document={edited} result={result} stale={false} selectedTime={null} options={allOn()} />);
    expect(container.querySelector('[data-section="mna"] table')).toBeNull();
    expect(container.querySelector('[data-section="scope"] svg')).toBeNull();
    expect(container.querySelectorAll('.cm-report-missing').length).toBeGreaterThan(3);
    expect(container.querySelector('[data-section="schematic"] svg')).not.toBeNull();
  });

  it('bölüm seçimi, matris sınırı ve kod satırı sınırı çıktıyı denetler', () => {
    const doc = instantiateTemplate('wheatstone');
    const result = simulateDC(doc);
    const options = allOn();
    options.sections.kirchhoff = false; options.matrixLimit = 2; options.codeLines = 5;
    const { container } = render(<ReportBody document={doc} result={result} stale={false} selectedTime={null} options={options} />);
    expect(container.querySelector('[data-section="kirchhoff"]')).toBeNull();
    const a = container.querySelector('[data-section="mna"] table')!;
    expect(a.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(container.querySelector('[data-section="mna"] figcaption')!.textContent).toMatch(/ilk 2 × 2/);
    for (const pre of container.querySelectorAll('[data-section="code"] pre')) expect(pre.textContent!.split('\n').length).toBeLessThanOrEqual(5);
  });

  it('rapor penceresi Türkçe seçenekler ve yazdırma düğmesi sunar', () => {
    const doc = instantiateTemplate('divider');
    render(<AcademicReport document={doc} result={simulateDC(doc)} stale={false} selectedTime={null} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Akademik rapor' });
    expect(within(dialog).getByRole('button', { name: 'Yazdır / PDF kaydet' })).toBeInTheDocument();
    expect(within(dialog).getByRole('checkbox', { name: 'Gerçek algoritma kodları' })).not.toBeChecked();
    expect(within(dialog).getByRole('combobox', { name: 'Matris bloğu boyutu' })).toBeInTheDocument();
  });
});
