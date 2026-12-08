/** Dense equilibrated Gaussian elimination with partial row pivoting; never forms A⁻¹. */
export class NumericalError extends Error {
  constructor(public readonly code: 'singular-matrix' | 'numerical-overflow' | 'invalid-supply', message: string) { super(message); }
}
export function finite(value: number): number {
  if (!Number.isFinite(value)) throw new NumericalError('numerical-overflow', 'Sayısal taşma veya sonlu olmayan değer (NaN/Infinity). Değer ölçeklerini kontrol edin.');
  return value;
}
export function solveLinear(A: number[][], b: number[]) {
  const n = b.length;
  if (A.length !== n || A.some(row => row.length !== n)) throw new Error('Matris boyutu geçersiz.');
  A.forEach(row => row.forEach(finite)); b.forEach(finite);
  const rowScales = A.map(row => Math.max(...row.map(Math.abs)));
  if (rowScales.some(scale => scale === 0)) throw new NumericalError('singular-matrix', 'Tekil matris: sıfır denklem veya belirlenemeyen ideal dal akımı.');
  const rowScaled = A.map((row, i) => row.map(value => finite(value / rowScales[i])));
  const columnScales = Array.from({ length: n }, (_, j) => Math.max(...rowScaled.map(row => Math.abs(row[j]))));
  if (columnScales.some(scale => scale === 0)) throw new NumericalError('singular-matrix', 'Tekil matris: belirlenemeyen bilinmeyen.');
  const a = rowScaled.map(row => row.map((value, j) => finite(value / columnScales[j])));
  const rhs = b.map((value, i) => finite(value / rowScales[i]));
  const pivotRows: number[] = [];
  const pivotThreshold = 64 * Number.EPSILON * Math.max(1, n);
  for (let k = 0; k < n; k++) {
    let pivot = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[pivot][k])) pivot = i;
    if (Math.abs(a[pivot][k]) <= pivotThreshold) throw new NumericalError('singular-matrix', 'Tekil veya sayısal olarak çözülemeyen matris. Eşit paralel ideal kaynaklar ve ideal kapalı çevrimlerde dal akımı belirlenemeyebilir.');
    pivotRows.push(pivot);
    [a[k], a[pivot]] = [a[pivot], a[k]]; [rhs[k], rhs[pivot]] = [rhs[pivot], rhs[k]];
    for (let i = k + 1; i < n; i++) {
      const factor = finite(a[i][k] / a[k][k]); a[i][k] = 0;
      for (let j = k + 1; j < n; j++) a[i][j] = finite(a[i][j] - finite(factor * a[k][j]));
      rhs[i] = finite(rhs[i] - finite(factor * rhs[k]));
    }
  }
  const y = Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = rhs[i];
    for (let j = i + 1; j < n; j++) sum = finite(sum - finite(a[i][j] * y[j]));
    y[i] = finite(sum / a[i][i]);
  }
  const x = y.map((value, j) => finite(value / columnScales[j]));
  return { x, rowScales, columnScales, pivotRows, pivotThreshold };
}
