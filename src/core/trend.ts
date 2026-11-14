import { median } from './stats';

/** A sale as a chart point: x is a day number, y is a price. */
export interface Point {
  x: number;
  y: number;
}

export interface Line {
  slope: number;
  intercept: number;
}

const MS_PER_DAY = 86_400_000;

/** Whole days since 1970-01-01 for a YYYY-MM-DD date. */
export function dayNumber(isoDate: string): number {
  return Math.round(Date.parse(`${isoDate}T00:00:00Z`) / MS_PER_DAY);
}

export function dayToIso(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Above this many points Theil-Sen compares a spread-out sample, since pair count grows as n squared. */
const THEIL_SEN_MAX_POINTS = 1000;

/**
 * Theil-Sen line: the median of the slopes between every pair of points.
 * One extreme sale cannot tilt it, which is why it is the default trendline.
 */
export function theilSen(points: readonly Point[]): Line | null {
  let sample = points;
  if (points.length > THEIL_SEN_MAX_POINTS) {
    const sorted = [...points].sort((a, b) => a.x - b.x);
    const step = sorted.length / THEIL_SEN_MAX_POINTS;
    sample = Array.from({ length: THEIL_SEN_MAX_POINTS }, (_, i) => sorted[Math.floor(i * step)]!);
  }
  const slopes: number[] = [];
  for (let i = 0; i < sample.length; i++) {
    for (let j = i + 1; j < sample.length; j++) {
      const a = sample[i]!;
      const b = sample[j]!;
      if (a.x !== b.x) slopes.push((b.y - a.y) / (b.x - a.x));
    }
  }
  const slope = median(slopes);
  if (slope === null) return null;
  const intercept = median(sample.map((p) => p.y - slope * p.x))!;
  return { slope, intercept };
}

/** Ordinary least-squares line. Offered as an option; outliers pull it. */
export function leastSquares(points: readonly Point[]): Line | null {
  const n = points.length;
  if (n === 0) return null;
  const meanX = points.reduce((s, p) => s + p.x, 0) / n;
  const meanY = points.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.x - meanX) ** 2;
    sxy += (p.x - meanX) * (p.y - meanY);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  return { slope, intercept: meanY - slope * meanX };
}

/**
 * Least-squares polynomial of the given degree. Returns a function of x, or null
 * when there are too few distinct days to pin the curve down.
 */
export function polynomialFit(points: readonly Point[], degree: number): ((x: number) => number) | null {
  const distinctDays = new Set(points.map((p) => p.x)).size;
  if (distinctDays < degree + 1) return null;

  // Day numbers are around 20,000, and powers of that wreck the arithmetic,
  // so fit against x rescaled to roughly -1..1.
  const xs = points.map((p) => p.x);
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  const center = (min + max) / 2;
  const halfRange = (max - min) / 2 || 1;
  const scaled = (x: number): number => (x - center) / halfRange;

  // Normal equations: (V^T V) c = V^T y, where V is the Vandermonde matrix.
  const size = degree + 1;
  const matrix: number[][] = Array.from({ length: size }, () => new Array<number>(size + 1).fill(0));
  for (const p of points) {
    const u = scaled(p.x);
    const powers = Array.from({ length: 2 * degree + 1 }, (_, k) => u ** k);
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) matrix[row]![col]! += powers[row + col]!;
      matrix[row]![size]! += powers[row]! * p.y;
    }
  }

  // Gaussian elimination with partial pivoting.
  for (let col = 0; col < size; col++) {
    let pivot = col;
    for (let row = col + 1; row < size; row++) {
      if (Math.abs(matrix[row]![col]!) > Math.abs(matrix[pivot]![col]!)) pivot = row;
    }
    if (Math.abs(matrix[pivot]![col]!) < 1e-12) return null;
    [matrix[col], matrix[pivot]] = [matrix[pivot]!, matrix[col]!];
    for (let row = col + 1; row < size; row++) {
      const factor = matrix[row]![col]! / matrix[col]![col]!;
      for (let k = col; k <= size; k++) matrix[row]![k]! -= factor * matrix[col]![k]!;
    }
  }
  const coefficients = new Array<number>(size).fill(0);
  for (let row = size - 1; row >= 0; row--) {
    let sum = matrix[row]![size]!;
    for (let k = row + 1; k < size; k++) sum -= matrix[row]![k]! * coefficients[k]!;
    coefficients[row] = sum / matrix[row]![row]!;
  }

  return (x: number): number => {
    const u = scaled(x);
    return coefficients.reduceRight((acc, c) => acc * u + c, 0);
  };
}

/**
 * Rolling median or mean over a trailing window of days, with one output point
 * per day that had at least one sale.
 */
export function rollingWindow(points: readonly Point[], windowDays: number, kind: 'median' | 'mean'): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const days = [...new Set(sorted.map((p) => p.x))];
  let start = 0;
  let end = 0;
  return days.map((day) => {
    while (end < sorted.length && sorted[end]!.x <= day) end++;
    while (sorted[start]!.x <= day - windowDays) start++;
    const window = sorted.slice(start, end).map((p) => p.y);
    const y = kind === 'median' ? median(window)! : window.reduce((s, v) => s + v, 0) / window.length;
    return { x: day, y };
  });
}

/**
 * The trend as percent per week, relative to the fitted price at the middle of
 * the date range. Null when that fitted price is not positive.
 */
export function weeklyChangePct(line: Line, firstDay: number, lastDay: number): number | null {
  const midPrice = line.intercept + line.slope * ((firstDay + lastDay) / 2);
  if (midPrice <= 0) return null;
  return ((line.slope * 7) / midPrice) * 100;
}
