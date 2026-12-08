import { finite } from './linear';
import type { DCModel, NetlistElement, StampContext } from './types';

const noBranch = () => false;
const hasPath = () => true;
const noPath = () => false;
function parameters(element: NetlistElement, key: string, positive = false): string[] {
  const value = element.parameters[key];
  return !Number.isFinite(value) || (positive && value <= 0) || Object.keys(element.parameters).some(name => name !== key)
    ? [`${key}: ${positive ? 'sıfırdan büyük, ' : ''}sonlu SI değeri gereklidir; bilinmeyen parametre kullanılamaz.`] : [];
}
function branchStamp(element: NetlistElement, context: StampContext, voltage: number) {
  const a = context.nodeIndex(element.terminals.a), b = context.nodeIndex(element.terminals.b), k = context.branchIndex(element.id);
  context.matrix(a, k, 1); context.matrix(b, k, -1);
  context.matrix(k, a, 1); context.matrix(k, b, -1); context.rhs(k, voltage);
}
const resistor: DCModel = {
  kind: 'resistor', modelId: 'resistor.ideal', version: 1, sourceId: 'src/engine/models.ts#resistor', capabilities: ['dc'],
  validate: e => parameters(e, 'resistance', true), branchUnknown: noBranch, providesVoltagePath: hasPath,
  equation: e => `i(${e.id}) = (V(${e.terminals.a}) - V(${e.terminals.b})) / ${e.parameters.resistance} Ω`,
  stamp(e, c) {
    const g = finite(1 / e.parameters.resistance), a = c.nodeIndex(e.terminals.a), b = c.nodeIndex(e.terminals.b);
    c.matrix(a, a, g); c.matrix(b, b, g); c.matrix(a, b, -g); c.matrix(b, a, -g);
  },
  current: (e, v) => finite(v / e.parameters.resistance),
};
const voltageSource: DCModel = {
  kind: 'dc-source', modelId: 'dc-source.ideal', version: 1, sourceId: 'src/engine/models.ts#voltageSource', capabilities: ['dc'],
  validate: e => parameters(e, 'voltage'), branchUnknown: hasPath, providesVoltagePath: hasPath,
  voltageConstraint: e => e.parameters.voltage,
  equation: e => `V(${e.terminals.a}) - V(${e.terminals.b}) = ${e.parameters.voltage} V; i(${e.id}) yönü a→b`,
  stamp: (e, c) => branchStamp(e, c, e.parameters.voltage), current: (_e, _v, i) => i!,
};
const currentSource: DCModel = {
  kind: 'current-source', modelId: 'current-source.ideal', version: 1, sourceId: 'src/engine/models.ts#currentSource', capabilities: ['dc'],
  validate: e => parameters(e, 'current'), branchUnknown: noBranch, providesVoltagePath: noPath,
  equation: e => `i(${e.id}) = ${e.parameters.current} A (a→b)`,
  stamp(e, c) { c.rhs(c.nodeIndex(e.terminals.a), -e.parameters.current); c.rhs(c.nodeIndex(e.terminals.b), e.parameters.current); },
  current: e => e.parameters.current,
};
const idealSwitch: DCModel = {
  kind: 'switch', modelId: 'switch.ideal', version: 1, sourceId: 'src/engine/models.ts#idealSwitch', capabilities: ['dc'],
  validate(e) { const errors = parameters(e, 'closed'); if (e.parameters.closed !== 0 && e.parameters.closed !== 1) errors.push('closed yalnız 0 veya 1 olabilir.'); return errors; },
  branchUnknown: e => e.parameters.closed === 1, providesVoltagePath: e => e.parameters.closed === 1,
  voltageConstraint: e => e.parameters.closed === 1 ? 0 : null,
  equation: e => e.parameters.closed === 1 ? `V(${e.terminals.a}) - V(${e.terminals.b}) = 0 V; i(${e.id}) yönü a→b` : `i(${e.id}) = 0 A (açık anahtar)`,
  stamp(e, c) { if (e.parameters.closed === 1) branchStamp(e, c, 0); },
  current: (e, _v, i) => e.parameters.closed === 1 ? i! : 0,
};
/** Add a validated model here; absence is an explicit unsupported-component diagnostic. */
export const DC_MODELS: ReadonlyMap<string, DCModel> = new Map([resistor, voltageSource, currentSource, idealSwitch].map(model => [model.kind, model]));
