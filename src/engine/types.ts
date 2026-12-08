import type { TopologyNetlist } from '../compiler/netlist';

export type NetlistElement = TopologyNetlist['elements'][number];
export interface EngineDiagnostic { code: string; message: string; componentId?: string; nodeId?: string }
export interface DCUnknown { index: number; name: string; kind: 'voltage' | 'current'; unit: 'V' | 'A'; nodeId?: string; componentId?: string }
export interface StampEntry { row: number; column: number; value: number }
export interface RHSStampEntry { row: number; value: number }
export interface ComponentStamp {
  componentId: string; modelId: string; modelVersion: number; equation: string; sourceId: string;
  matrix: StampEntry[]; rhs: RHSStampEntry[];
}
export interface DCEquation {
  id: string; kind: 'kcl' | 'constraint'; unit: 'A' | 'V'; nodeId?: string; componentId?: string;
  coefficients: number[]; rhs: number; expression: string;
}
export interface DCResidual {
  rows: { index: number; unit: 'A' | 'V'; value: number; tolerance: number; scaled: number }[];
  maxAbsolute: number; maxScaled: number; maxKCL: number; maxConstraint: number;
}
export interface DCTolerances { absoluteVoltage: number; absoluteCurrent: number; relative: number }
export interface ComponentDCResult {
  componentId: string; label: string; kind: string; nodeA: string; nodeB: string;
  /** v = V(a)-V(b), i positive a→b; p = vi, positive absorption. */
  voltage: number; current: number; power: number;
  terminalCurrents?: Record<string, number>; terminalVoltages?: Record<string, number>;
  region?: string; operatingPoint?: Record<string, number>;
}
export interface DCTrace {
  engineVersion: string; method: string; analysis: 'dc'; netlistVersion: number; documentId: string; simulationRevision: string;
  modelVersions: { componentId: string; modelId: string; modelVersion: number }[];
  nodeMapping: { nodeId: string; terminals: string[]; reference: boolean; unknownIndex: number | null }[];
  unknowns: DCUnknown[]; stamps: ComponentStamp[]; componentEquations: { componentId: string; equation: string }[];
  equations: DCEquation[]; A: number[][]; b: number[]; x: number[]; residual: DCResidual;
  tolerances: DCTolerances;
  nonlinear?: { linearSolution: number[]; linearizationPoint: number[]; iterations: import('./transient-types').NewtonIterationTrace[]; omittedIterations: number };
  solver: { rowScales: number[]; columnScales: number[]; pivotRows: number[]; pivotThreshold: number };
  checks: {
    kcl: Record<string, number>; kclTolerances: Record<string, number>; kclScaled: Record<string, number>;
    maxKCL: number; maxKCLScaled: number; powerSum: number; powerTolerance: number;
  };
}
interface ResultBase { documentId: string; simulationRevision: string; diagnostics: EngineDiagnostic[] }
export interface DCSuccess extends ResultBase { status: 'success'; nodeVoltages: Record<string, number>; components: ComponentDCResult[]; trace: DCTrace }
export interface DCFailure extends ResultBase { status: 'failed'; trace?: Partial<DCTrace> }
export type DCResult = DCSuccess | DCFailure;

/** Models declare their actual DC behavior; future transient/nonlinear methods are separate capabilities. */
export interface DCModel {
  kind: string; modelId: string; version: number; sourceId: string;
  capabilities: readonly ('dc' | 'transient' | 'nonlinear')[];
  validate(element: NetlistElement): string[];
  branchUnknown(element: NetlistElement): boolean;
  providesVoltagePath(element: NetlistElement): boolean;
  voltageConstraint?(element: NetlistElement): number | null;
  equation(element: NetlistElement): string;
  stamp(element: NetlistElement, context: StampContext): void;
  current(element: NetlistElement, voltage: number, branchCurrent: number | undefined): number;
}
/** Shared matrix interface permits later companion or Jacobian stamps without UI dependencies. */
export interface StampContext {
  nodeIndex(nodeId: string): number | null;
  branchIndex(componentId: string): number;
  matrix(row: number | null, column: number | null, value: number): void;
  rhs(row: number | null, value: number): void;
}
