import { median } from './stats';

/**
 * Cutoff recommended by Iglewicz and Hoaglin (1993) for the modified z-score,
 * as given in the NIST/SEMATECH e-Handbook, section 1.3.5.17.
 */
export const DEFAULT_OUTLIER_THRESHOLD = 3.5;

/**
 * Marks prices far from the median. Returns one flag per input value, in order.
 *
 * Uses the modified z-score, 0.6745 * (x - median) / MAD, which unlike a
 * mean-and-standard-deviation rule is not dragged around by the outliers it is
 * trying to find. When more than half the prices are identical the MAD is zero,
 * so the mean absolute deviation stands in for it (scaled by 1.253314).
 */
export function flagOutliers(values: readonly number[], threshold = DEFAULT_OUTLIER_THRESHOLD): boolean[] {
  const center = median(values);
  if (center === null) return [];
  const deviations = values.map((value) => Math.abs(value - center));
  const mad = median(deviations)!;

  let scale: number;
  if (mad > 0) {
    scale = mad / 0.6745;
  } else {
    const meanDeviation = deviations.reduce((sum, d) => sum + d, 0) / deviations.length;
    if (meanDeviation === 0) return values.map(() => false);
    scale = 1.253314 * meanDeviation;
  }
  return deviations.map((deviation) => deviation / scale > threshold);
}
