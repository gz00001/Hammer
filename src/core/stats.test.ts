import { describe, expect, it } from 'vitest';
import { median, quantile, summarize, trimmedMean } from './stats';

describe('median', () => {
  it('averages the two middle values of an even-length list', () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
  it('takes the middle value of an odd-length list regardless of input order', () => {
    expect(median([9, 1, 5])).toBe(5);
  });
  it('is null for an empty list', () => {
    expect(median([])).toBeNull();
  });
});

describe('quantile', () => {
  it('interpolates linearly between neighbours (spreadsheet QUARTILE.INC method)', () => {
    expect(quantile([10, 20, 30, 40], 0.25)).toBe(17.5);
    expect(quantile([10, 20, 30, 40], 0.75)).toBe(32.5);
  });
  it('lands exactly on a data point when the rank is whole', () => {
    expect(quantile([1, 2, 3, 4, 5, 6, 7, 8, 9], 0.25)).toBe(3);
  });
});

describe('trimmedMean', () => {
  it('drops the top and bottom 10 percent so one extreme sale does not move it', () => {
    // Ten values: one is cut from each end, leaving 2..9, mean 5.5.
    expect(trimmedMean([1, 2, 3, 4, 5, 6, 7, 8, 9, 100], 0.1)).toBe(5.5);
  });
  it('is the plain mean when the list is too short to trim anything', () => {
    expect(trimmedMean([1, 2, 6], 0.1)).toBe(3);
  });
});

describe('summarize', () => {
  it('reports count, median, quartiles, IQR, minimum and maximum', () => {
    expect(summarize([40, 10, 30, 20])).toEqual({
      count: 4,
      median: 25,
      trimmedMean: 25,
      q1: 17.5,
      q3: 32.5,
      iqr: 15,
      min: 10,
      max: 40,
    });
  });
  it('is null when there are no values', () => {
    expect(summarize([])).toBeNull();
  });
});
