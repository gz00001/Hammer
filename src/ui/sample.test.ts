import { describe, expect, it } from 'vitest';
import { sampleSales } from './sample';

describe('sampleSales', () => {
  const sales = sampleSales('q1', '2026-11-14');

  it('labels every record as sample data so it is never mistaken for real sales', () => {
    expect(sales.length).toBeGreaterThan(50);
    expect(sales.every((s) => s.title.startsWith('[Sample]'))).toBe(true);
  });
  it('returns the same sales every time', () => {
    expect(sampleSales('q1', '2026-11-14')).toEqual(sales);
  });
  it('stays inside the 90 days before the given date', () => {
    const dates = sales.map((s) => s.soldDate).sort();
    expect(dates[0]! >= '2026-08-16').toBe(true);
    expect(dates[dates.length - 1]! <= '2026-11-14').toBe(true);
  });
  it('has distinct item numbers', () => {
    expect(new Set(sales.map((s) => s.itemId)).size).toBe(sales.length);
  });
});
