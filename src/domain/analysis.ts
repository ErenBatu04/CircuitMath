import type { AnalysisSettings } from './types';

/** Validate editable analysis metadata without depending on the numerical engine or UI. */
export function validateAnalysisSettings(value: unknown): value is AnalysisSettings {
  if (!value || typeof value !== 'object') return false;
  const settings = value as Record<string, unknown>;
  if (settings.reference !== 'ground') return false;
  if (settings.type === 'dc') return true;
  if (settings.type !== 'transient') return false;
  const finite = (key: string) => typeof settings[key] === 'number' && Number.isFinite(settings[key]);
  if (!['startTime', 'endTime', 'timeStep', 'absoluteVoltage', 'absoluteCurrent', 'relative', 'maxIterations', 'traceEvery', 'maxTraceSteps'].every(finite)) return false;
  return Number(settings.startTime) >= 0 && Number(settings.endTime) > Number(settings.startTime)
    && Number(settings.timeStep) > 0 && Number(settings.absoluteVoltage) > 0 && Number(settings.absoluteCurrent) > 0
    && Number(settings.relative) > 0 && Number(settings.relative) < 1
    && Number.isInteger(settings.maxIterations) && Number(settings.maxIterations) >= 1 && Number(settings.maxIterations) <= 200
    && Number.isInteger(settings.traceEvery) && Number(settings.traceEvery) >= 1
    && Number.isInteger(settings.maxTraceSteps) && Number(settings.maxTraceSteps) >= 0 && Number(settings.maxTraceSteps) <= 32
    && ['backward-euler', 'trapezoidal'].includes(String(settings.method))
    && ['operating-point', 'user'].includes(String(settings.initialization));
}
