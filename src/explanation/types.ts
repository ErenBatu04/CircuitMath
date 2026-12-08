import type { TopologyNetlist } from '../compiler/netlist';
import type { DCResult, DCUnknown, ComponentStamp } from '../engine/types';
import type { TransientResult, DAESystem, NewtonIterationTrace } from '../engine/transient-types';
export type ExplanationResult = DCResult | TransientResult;
export type SourceId = 'models'|'assembly'|'linear'|'transient'|'nonlinear'|'advanced'|'relay'|'waveforms'|'scope'|'netlist'|'dc';
export interface ExplanationEquation { id:string; label:string; symbolic:string; numeric:string; unit:string; sourceId:SourceId; residual?:number; note?:string }
export interface ExplainedComponent { id:string; label:string; kind:string; nodeA:string; nodeB:string; equation:ExplanationEquation; parameters:{name:string;value:number;unit:string}[]; assumptions:string; voltage:number;current:number;power:number; terminals?:Record<string,string>; terminalCurrents?:Record<string,number>; region?:string; operatingPoint?:Record<string,number> }
export interface MatrixView { A:number[][]; b:number[]; x:number[]; linearSolution:number[]; linearizationPoint?:number[]; stamps:ComponentStamp[]; unknowns:DCUnknown[]; rowUnits:string[]; residual:number; residualVector?:number[]; iterations:NewtonIterationTrace[]; omittedIterations:number; pivotRows?:number[]; note:string }
export interface AnalyticPoint { time:number; numeric:number; reference:number; absoluteError:number; relativeError:number|null }
export interface AnalyticReference { supported:boolean; reason:string; kind?:string; equation?:string; scalarODE?:string; target?:string; unit?:string; parameters?:Record<string,number|string>; points:AnalyticPoint[]; maxAbsoluteError?:number; maxRelativeError?:number; evaluate?:(time:number)=>number }
export interface Explanation {
  status:'empty'|'stale'|'failed'|'valid'; message:string; analysis:'dc'|'transient'; netlist:TopologyNetlist|null;
  nodes:{id:string;reference:boolean;terminals:string[];voltage:number}[];
  unknowns:DCUnknown[]; components:ExplainedComponent[]; kcl:ExplanationEquation[]; kvl:ExplanationEquation[];
  matrix:MatrixView|null; dae:DAESystem|null; daeEquations:ExplanationEquation[]; numerical:string[];
  availableSteps:{time:number;h:number;method:string}[]; selectedTime:number|null; requestedTime?:number|null; sampleIndex:number|null; traceAvailable:boolean;
  checks:ExplanationEquation[]; analytic:AnalyticReference; limitations:string[];
}
