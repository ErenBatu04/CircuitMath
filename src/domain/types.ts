export type ComponentKind = 'resistor' | 'capacitor' | 'inductor' | 'diode' | 'germanium-diode' | 'schottky-diode' | 'led' | 'zener' | 'dc-source' | 'current-source' | 'ac-source' | 'ac-current-source' | 'ground' | 'switch' | 'potentiometer' | 'polarized-capacitor' | 'voltmeter' | 'ammeter' | 'lamp' | 'npn' | 'pnp' | 'nmos' | 'pmos' | 'opamp' | 'transformer' | 'relay';
export interface Point { x: number; y: number }
export type Rotation = 0 | 90 | 180 | 270;
export interface PinDefinition { id: string; label: string; position: Point }
export interface UnitOption { label: string; factor: number }
export interface ParameterDefinition {
  key: string; label: string; unit: string; defaultValue: number;
  min?: number; exclusiveMin?: boolean; max?: number; units: UnitOption[];
  optional?: boolean;
  choices?: { value: number; label: string }[];
}
export interface ComponentDefinition {
  kind: ComponentKind; label: string; prefix: string; category: string;
  pins: PinDefinition[]; parameters: ParameterDefinition[];
  modelId: string; modelVersion: 1; simulationStatus: 'unavailable' | 'dc' | 'transient';
  description?: string;
}
export interface CircuitComponent {
  id: string; kind: ComponentKind; label: string; position: Point;
  rotation: Rotation; parameters: Record<string, number>; modelId: string; modelVersion: 1;
}
export type Endpoint = { type: 'pin'; componentId: string; pinId: string } | { type: 'junction'; junctionId: string };
export interface Wire { id: string; from: Endpoint; to: Endpoint; waypoints: Point[] }
export interface Junction { id: string; position: Point }
export interface TransientAnalysisSettings {
  type: 'transient'; reference: 'ground'; startTime: number; endTime: number; timeStep: number;
  method: 'backward-euler' | 'trapezoidal'; initialization: 'operating-point' | 'user';
  maxIterations: number; absoluteVoltage: number; absoluteCurrent: number; relative: number;
  traceEvery: number; maxTraceSteps: number;
}
export type AnalysisSettings = { type: 'dc'; reference: 'ground' } | TransientAnalysisSettings;
export type ProbeTarget = Endpoint | { type: 'wire'; wireId: string };
export interface ScopeChannel {
  id: string; ordinal: number; name: string; color: string; visible: boolean;
  voltsPerDiv: number; offset: number; lineStyle: 'solid' | 'dashed' | 'dotted';
  positive: ProbeTarget | null; negative: ProbeTarget | null;
}
export interface CircuitDocument {
  schemaVersion: 1; id: string; title: string; revision: number;
  components: CircuitComponent[]; junctions: Junction[]; wires: Wire[];
  analysisSettings: AnalysisSettings;
  channels: ScopeChannel[];
  nextChannelOrdinal: number;
}
export const GRID_SIZE = 20;
