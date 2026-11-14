export interface Summary {
  count: number;
  median: number;
  /** 10 percent trimmed mean. */
  trimmedMean: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
}

const ascending = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

/**
 * Quantile by linear interpolation between neighbours (the method spreadsheets call
 * QUARTILE.INC and R calls type 7), so the numbers match what a user would get by hand.
 */
function quantileOfSorted(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const rank = (sorted.length - 1) * p;
  const low = Math.floor(rank);
  const high = Math.ceil(rank);
  const lowValue = sorted[low]!;
  const highValue = sorted[high]!;
  return lowValue + (highValue - lowValue) * (rank - low);
}

export function quantile(values: readonly number[], p: number): number | null {
  return quantileOfSorted(ascending(values), p);
}

export function median(values: readonly number[]): number | null {
  return quantile(values, 0.5);
}

/** Mean after dropping `fraction` of the values from each end. */
export function trimmedMean(values: readonly number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = ascending(values);
  const cut = Math.floor(sorted.length * fraction);
  const kept = sorted.slice(cut, sorted.length - cut);
  return kept.reduce((sum, value) => sum + value, 0) / kept.length;
}

export function summarize(values: readonly number[]): Summary | null {
  if (values.length === 0) return null;
  const sorted = ascending(values);
  const q1 = quantileOfSorted(sorted, 0.25)!;
  const q3 = quantileOfSorted(sorted, 0.75)!;
  return {
    count: sorted.length,
    median: quantileOfSorted(sorted, 0.5)!,
    trimmedMean: trimmedMean(sorted, 0.1)!,
    q1,
    q3,
    iqr: q3 - q1,
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!,
  };
}
