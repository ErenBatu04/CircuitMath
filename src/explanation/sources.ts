import models from '../engine/models.ts?raw';
import assembly from '../engine/assembly.ts?raw';
import linear from '../engine/linear.ts?raw';
import transient from '../engine/transient.ts?raw';
import nonlinear from '../engine/nonlinear.ts?raw';
import waveforms from '../engine/waveforms.ts?raw';
import scope from '../instruments/scope.ts?raw';
import netlist from '../compiler/netlist.ts?raw';
import dc from '../engine/dc.ts?raw';
import advanced from '../engine/advanced.ts?raw';
import relay from '../engine/relay.ts?raw';

export interface SourceEntry { id: string; title: string; path: string; functions: string[]; code: string; fingerprint: string }
/** Diagnostic content identity, not a cryptographic integrity/security hash. */
export function sourceFingerprint(code: string): string {
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) hash = Math.imul(hash ^ code.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}
const entry = (id: string, title: string, path: string, functions: string[], code: string): SourceEntry => ({ id, title, path, functions, code, fingerprint: sourceFingerprint(code) });
/** Explicit allowlist: Vite reads the executed modules in this same build; no config/secrets glob. */
export const SOURCES: SourceEntry[] = [
  entry('netlist', 'Netlist derleyicisi', 'src/compiler/netlist.ts', ['compileNetlist'], netlist),
  entry('models', 'Komponent modelleri / DC damgaları', 'src/engine/models.ts', ['resistor', 'voltageSource', 'currentSource', 'idealSwitch'], models),
  entry('assembly', 'MNA matris damgalama', 'src/engine/assembly.ts', ['createAssembly', 'stamp'], assembly),
  entry('dc', 'Genel DC çözümü', 'src/engine/dc.ts', ['solveDC', 'simulateDC'], dc),
  entry('linear', 'Pivotlu Gauss ve geri yerine koyma', 'src/engine/linear.ts', ['solveLinear'], linear),
  entry('transient', 'Backward Euler / Trapez / Newton-Raphson', 'src/engine/transient.ts', ['assemble', 'solveStage', 'daeFor', 'simulateTransient'], transient),
  entry('backward-euler', 'Backward Euler companion modeli', 'src/engine/transient.ts', ['assemble'], transient),
  entry('trapezoidal', 'Trapez companion modeli', 'src/engine/transient.ts', ['assemble'], transient),
  entry('newton', 'Newton-Raphson çözüm döngüsü', 'src/engine/transient.ts', ['solveStage', 'scaledResidual'], transient),
  entry('nonlinear', 'Diyot akımı ve Jacobian', 'src/engine/nonlinear.ts', ['diodeIV', 'diodeEquation'], nonlinear),
  entry('advanced', 'Çok terminalli modeller / analitik Jacobian', 'src/engine/advanced.ts', ['advancedEvaluation', 'advancedEquation', 'stampAdvanced', 'primaryTerminals', 'voltagePaths'], advanced),
  entry('relay', 'Röle RL bobini / kabul edilmiş histerezis durumu', 'src/engine/relay.ts', ['nextRelayState', 'relayEquation'], relay),
  entry('waveforms', 'Sinüs / kare / üçgen kaynaklar', 'src/engine/waveforms.ts', ['sourceValue', 'nextSourceEvent'], waveforms),
  entry('scope', 'Diferansiyel prob ve ölçüm', 'src/instruments/scope.ts', ['createSignals', 'signalFor', 'sampleAt', 'measure'], scope),
];
export function findSource(id: string): SourceEntry | undefined {
  const exact = SOURCES.find(source => source.id === id || source.path === id.split('#')[0]);
  return exact;
}
