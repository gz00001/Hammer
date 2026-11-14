import { describe, expect, it } from 'vitest';
import { flagOutliers } from './outliers';

describe('flagOutliers', () => {
  it('flags a price far from the median by modified z-score', () => {
    // median 12.5, MAD 1.5: 100 scores 0.6745 * 87.5 / 1.5 = 39.3, 10 scores 1.12.
    expect(flagOutliers([10, 11, 12, 13, 14, 100])).toEqual([false, false, false, false, false, true]);
  });
  it('still finds the outlier when more than half the prices are identical (MAD of zero)', () => {
    // MAD is 0, so the mean absolute deviation is used: 45 / (1.253314 * 6.4286) = 5.6.
    expect(flagOutliers([5, 5, 5, 5, 5, 5, 50])).toEqual([false, false, false, false, false, false, true]);
  });
  it('flags nothing when every price is the same', () => {
    expect(flagOutliers([7, 7, 7, 7])).toEqual([false, false, false, false]);
  });
  it('respects a looser threshold', () => {
    // 20 scores 0.6745 * 7.5 / 1.5 = 3.37: inside 3.5, outside 3.
    const values = [10, 11, 12, 13, 14, 20];
    expect(flagOutliers(values, 3.5)[5]).toBe(false);
    expect(flagOutliers(values, 3)[5]).toBe(true);
  });
});
