import type { ComponentStamp, DCUnknown, EngineDiagnostic } from './types';
import type { TransientAnalysisSettings } from '../domain/types';

export type TransientSettings = Omit<TransientAnalysisSettings, 'type' | 'reference'>;
export interface NewtonIterationTrace {
  iteration: number; residual: number; update: number; damping: number; voltageLimited: boolean; linearResidual: number;
}
export interface AlgebraicTrace {
  A: number[][]; b: number[]; x: number[]; linearSolution: number[]; linearizationPoint: number[];
  stamps: ComponentStamp[]; iterations: NewtonIterationTrace[]; omittedIterations: number;
  residual: number; maxKCL: number; powerSum: number;
  relayStates?: Record<string, boolean>;
}
export interface TransientStepTrace extends AlgebraicTrace {
  time: number; h: number; method: string; accepted: boolean; eventRestart?: AlgebraicTrace;
}
export type FailedAlgebraicTrace = Omit<AlgebraicTrace, 'maxKCL' | 'powerSum' | 'residual'> & { residual: number | null };
export interface FailedStepTrace extends FailedAlgebraicTrace { time: number; h: number; method: string; accepted: false }
export interface DAESystem {
  description: string; E: number[][]; G: number[][]; source: number[]; rowUnits: ('A' | 'V')[];
  relayReferenceStates?: Record<string, boolean>;
  nonlinear: { componentId: string; nodeA: string; nodeB: string; equation: string; terminals?: Record<string, string> }[];
  componentEquations: { componentId: string; equation: string }[];
}
export interface TransientTrace {
  engineVersion: string; analysis: 'transient'; documentId: string; simulationRevision: string;
  unknowns: DCUnknown[]; nodeMapping: { nodeId: string; terminals: string[]; reference: boolean; unknownIndex: number | null }[];
  dae: DAESystem; steps: TransientStepTrace[]; omittedSteps: number; maxTraceSteps: number;
  failure?: FailedStepTrace;
}
export interface TransientResult {
  analysis: 'transient'; status: 'success' | 'failed' | 'cancelled'; documentId: string; simulationRevision: string;
  settings: TransientSettings; times: number[]; nodeVoltages: Record<string, number[]>;
  componentCurrents: Record<string, number[]>; componentVoltages: Record<string, number[]>;
  components: { componentId: string; label: string; kind: string; nodeA: string; nodeB: string; terminals?: Record<string, string> }[];
  terminalCurrents?: Record<string, Record<string, number[]>>;
  componentPowers?: Record<string, number[]>;
  operatingPoints?: Record<string, Record<string, number[]>>;
  componentRegions?: Record<string, string[]>;
  diagnostics: EngineDiagnostic[]; trace: TransientTrace;
  summary: { acceptedSteps: number; maxIterations: number; maxResidual: number; elapsedMs: number; estimatedBytes: number };
}
export interface TransientAsyncOptions { signal?: AbortSignal; onProgress?: (acceptedSteps: number, time: number) => void }
