import { useId, useState, type FormEvent } from 'react';
import { getDefinition, validateParameters } from '../domain/catalog';
import type { CircuitComponent, ParameterDefinition } from '../domain/types';
import './components.css';

export interface PropertiesFormProps {
  component: CircuitComponent;
  onApply: (parameters: Record<string, number>) => void;
  onClose: () => void;
}

interface DraftValue { text: string; factor: number }
function draftFor(value: number, parameter: ParameterDefinition): DraftValue {
  const sorted = [...parameter.units].sort((a, b) => b.factor - a.factor);
  const unit = value === 0 ? parameter.units.find(item => item.factor === 1) ?? parameter.units[0]
    : sorted.find(item => Math.abs(value) >= item.factor) ?? sorted[sorted.length - 1];
  return { text: Number((value / unit.factor).toPrecision(12)).toString(), factor: unit.factor };
}

function decimalNumber(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Draft UI values are converted to SI only on successful atomic Apply. */
export function PropertiesForm({ component, onApply, onClose }: PropertiesFormProps) {
  const definition = getDefinition(component.kind);
  const id = useId();
  const [draft, setDraft] = useState<Record<string, DraftValue>>(() => Object.fromEntries(definition.parameters.map(parameter => [parameter.key, draftFor(component.parameters[parameter.key] ?? parameter.defaultValue, parameter)])));
  const [errors, setErrors] = useState<string[]>([]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const parameters: Record<string, number> = {};
    const invalid: string[] = [];
    for (const parameter of definition.parameters) {
      const value = decimalNumber(draft[parameter.key].text);
      if (value === null) { invalid.push(`${parameter.label}: geçerli bir sayı girin.`); continue; }
      parameters[parameter.key] = value * draft[parameter.key].factor;
    }
    if (!invalid.length) invalid.push(...validateParameters(component.kind, parameters));
    if (invalid.length) { setErrors(invalid); return; }
    onApply(parameters);
    onClose();
  };

  return <form className="cm-properties-form" onSubmit={apply} aria-label={`${component.label} özellikleri`} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
    <div className="cm-properties-heading"><div><strong>{component.label}</strong><span>{definition.label}</span></div><button type="button" className="cm-button cm-icon-button" aria-label="Özellikleri kapat" onClick={onClose}>×</button></div>
    {definition.description && <p className="cm-property-help cm-model-description">{definition.description}</p>}
    {definition.pins.length > 2 && <p className="cm-property-help cm-terminal-guide">Uçlar: {definition.pins.map(pin => pin.label).join(' · ')}. Terminal akımları komponent içine pozitif gösterilir.</p>}
    <div className="cm-property-fields">
      {definition.parameters.map((parameter, index) => {
        const fieldId = `${id}-${parameter.key}`;
        const current = draft[parameter.key];
        return parameter.choices ? <div className="cm-property-field" key={parameter.key}><label htmlFor={fieldId}>{parameter.label}</label><select id={fieldId} value={current.text} onChange={event => setDraft(values => ({ ...values, [parameter.key]: { text: event.target.value, factor: 1 } }))}>{parameter.choices.map(choice => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select></div> : parameter.key === 'closed'
          ? <label className="cm-property-toggle" key={parameter.key} htmlFor={fieldId}><input id={fieldId} type="checkbox" checked={current.text === '1'} onChange={event => setDraft(values => ({ ...values, [parameter.key]: { text: event.target.checked ? '1' : '0', factor: 1 } }))} />Anahtar kapalı</label>
          : <div className="cm-property-field" key={parameter.key}>
            <label htmlFor={fieldId}>{parameter.label}</label>
            <div className="cm-property-value"><input id={fieldId} type="text" inputMode="decimal" autoFocus={index === 0} autoComplete="off" spellCheck={false} value={current.text} aria-describedby={errors.length ? `${id}-errors` : undefined}
              onChange={event => setDraft(values => ({ ...values, [parameter.key]: { ...current, text: event.target.value } }))} />
              <select aria-label={`${parameter.label} birimi`} value={current.factor} onChange={event => {
                const factor = Number(event.target.value);
                const numeric = decimalNumber(current.text);
                setDraft(values => ({ ...values, [parameter.key]: { text: numeric === null ? current.text : Number((numeric * current.factor / factor).toPrecision(12)).toString(), factor } }));
              }}>{parameter.units.map(unit => <option key={unit.label} value={unit.factor}>{unit.label}</option>)}</select>
            </div>
          </div>;
      })}
      {!definition.parameters.length && <p className="cm-property-help">Bu sembolün bu aşamada düzenlenebilir parametresi yok.</p>}
    </div>
    {!!errors.length && <div id={`${id}-errors`} className="cm-property-errors" role="alert">{errors.map(error => <p key={error}>{error}</p>)}</div>}
    <p className="cm-property-help">{definition.description ? (definition.simulationStatus === 'transient' ? 'Bu komponent için transient analizini seçin.' : definition.simulationStatus === 'dc' ? 'DC ve transient analizinde kullanılır. Modelin yukarıdaki varsayımları geçerlidir.' : 'Bu komponentin modeli henüz desteklenmiyor.') : definition.simulationStatus === 'dc' ? 'DC ve transient modeli hazır. Akım yönü A → B; pozitif güç tüketimi gösterir.' : definition.simulationStatus === 'transient' ? 'Transient analizini seçin. Diyot parametreleri eğitim modelidir; belirli bir ürünün veri sayfası değildir. Sabit düşüm modeli, iletim direnci ve açık kaçak iletkenliği içerir.' : 'Bu komponentin modeli henüz desteklenmiyor.'}</p>
    <div className="cm-properties-actions"><button className="cm-button cm-property-cancel" type="button" onClick={onClose}>İptal</button><button type="submit" className="cm-button cm-property-apply">Uygula</button></div>
  </form>;
}

export default PropertiesForm;
