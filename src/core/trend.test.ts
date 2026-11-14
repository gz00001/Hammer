import { describe, expect, it } from 'vitest';
import {
  dayNumber,
  dayToIso,
  leastSquares,
  polynomialFit,
  rollingWindow,
  theilSen,
  weeklyChangePct,
} from './trend';

describe('dayNumber', () => {
  it('counts whole days so consecutive dates differ by one', () => {
    expect(dayNumber('2026-03-01') - dayNumber('2026-02-28')).toBe(1);
  });
  it('round-trips through dayToIso', () => {
    expect(dayToIso(dayNumber('2026-10-12'))).toBe('2026-10-12');
  });
});

describe('theilSen', () => {
  it('keeps the slope of the bulk of the points when one sale is extreme', () => {
    const fit = theilSen([
      { x: 0, y: 1 },
      { x: 1, y: 3 },
      { x: 2, y: 5 },
      { x: 3, y: 7 },
      { x: 4, y: 100 },
    ]);
    expect(fit).toEqual({ slope: 2, intercept: 1 });
  });
  it('ignores pairs sold on the same day instead of dividing by zero', () => {
    const fit = theilSen([
      { x: 0, y: 10 },
      { x: 0, y: 30 },
      { x: 2, y: 24 },
    ]);
    // Slopes: (24-10)/2 = 7 and (24-30)/2 = -3, median 2. Intercepts 10, 30, 20, median 20.
    expect(fit).toEqual({ slope: 2, intercept: 20 });
  });
  it('handles thousands of sales by sampling instead of comparing every pair', () => {
    const points = Array.from({ length: 6000 }, (_, i) => ({ x: i % 90, y: 200 + 3 * (i % 90) }));
    const fit = theilSen(points);
    expect(fit?.slope).toBeCloseTo(3, 10);
    expect(fit?.intercept).toBeCloseTo(200, 10);
  });
  it('is null when every sale is on one day', () => {
    expect(theilSen([{ x: 5, y: 1 }, { x: 5, y: 2 }])).toBeNull();
  });
});

describe('leastSquares', () => {
  it('fits an exact line', () => {
    const fit = leastSquares([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
    expect(fit?.slope).toBeCloseTo(2, 10);
    expect(fit?.intercept).toBeCloseTo(1, 10);
  });
});

describe('polynomialFit', () => {
  it('recovers a quadratic and evaluates it between the points', () => {
    const points = [0, 1, 2, 3, 4].map((x) => ({ x, y: x * x + 3 }));
    const curve = polynomialFit(points, 2);
    expect(curve?.(2.5)).toBeCloseTo(9.25, 6);
  });
  it('stays accurate on real day numbers, which are large', () => {
    const base = dayNumber('2026-08-01');
    const points = [0, 10, 20, 30, 40].map((d) => ({ x: base + d, y: 0.05 * d * d + 100 }));
    const curve = polynomialFit(points, 2);
    expect(curve?.(base + 25)).toBeCloseTo(131.25, 4);
  });
  it('is null when there are not enough distinct days for the degree', () => {
    expect(polynomialFit([{ x: 1, y: 1 }, { x: 2, y: 2 }], 2)).toBeNull();
  });
});

describe('rollingWindow', () => {
  const points = [
    { x: 0, y: 10 },
    { x: 1, y: 20 },
    { x: 2, y: 30 },
    { x: 8, y: 100 },
  ];
  it('gives the median of the trailing 7 days at each day with a sale', () => {
    expect(rollingWindow(points, 7, 'median')).toEqual([
      { x: 0, y: 10 },
      { x: 1, y: 15 },
      { x: 2, y: 20 },
      // Days 2 to 8 hold 30 and 100.
      { x: 8, y: 65 },
    ]);
  });
  it('gives the mean when asked', () => {
    expect(rollingWindow(points, 7, 'mean')[2]).toEqual({ x: 2, y: 20 });
    expect(rollingWindow([{ x: 0, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 9 }], 7, 'mean')).toEqual([{ x: 0, y: 4 }]);
  });
});

describe('weeklyChangePct', () => {
  it('expresses the slope as percent per week of the fitted mid-range price', () => {
    // Fitted price at the midpoint (day 7) is 100, and it rises 7 per week.
    expect(weeklyChangePct({ slope: 1, intercept: 93 }, 0, 14)).toBeCloseTo(7, 10);
  });
  it('is null when the fitted mid-range price is not positive', () => {
    expect(weeklyChangePct({ slope: 1, intercept: -50 }, 0, 14)).toBeNull();
  });
});
