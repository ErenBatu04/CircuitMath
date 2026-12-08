import { finite } from './linear';
import type { ComponentStamp, NetlistElement, StampContext } from './types';

/** Shared DC/transient/Jacobian assembly. Every recorded entry is added to the solved matrix. */
export function createAssembly(size: number, nodeIndex: StampContext['nodeIndex'], branchIndex: StampContext['branchIndex']) {
  const A = Array.from({ length: size }, () => Array<number>(size).fill(0));
  const b = Array<number>(size).fill(0);
  const stamps: ComponentStamp[] = [];
  function stamp(element: NetlistElement, equation: string, sourceId: string, apply: (context: StampContext) => void) {
    const contribution: ComponentStamp = { componentId: element.id, modelId: element.modelId, modelVersion: element.modelVersion, equation, sourceId, matrix: [], rhs: [] };
    apply({ nodeIndex, branchIndex,
      matrix(row, column, value) { finite(value); if (row === null || column === null) return; A[row][column] = finite(A[row][column] + value); contribution.matrix.push({ row, column, value }); },
      rhs(row, value) { finite(value); if (row === null) return; b[row] = finite(b[row] + value); contribution.rhs.push({ row, value }); },
    });
    stamps.push(contribution);
  }
  return { A, b, stamps, stamp };
}
