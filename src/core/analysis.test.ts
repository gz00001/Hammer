import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_OPTIONS } from './analysis';
import { NO_FILTERS } from './filters';
import { sale, salesAt } from './testing';

describe('analyze', () => {
  it('leaves outliers out of the statistics but keeps them as flagged points', () => {
    const result = analyze(salesAt([100, 110, 120, 130, 140, 1000]), DEFAULT_OPTIONS);
    expect(result.points).toHaveLength(6);
    expect(result.outlierCount).toBe(1);
    expect(result.points.filter((p) => p.isOutlier).map((p) => p.price)).toEqual([1000]);
    expect(result.stats?.count).toBe(5);
    expect(result.stats?.median).toBe(120);
  });

  it('counts outliers in the statistics when the user includes them', () => {
    const result = analyze(salesAt([100, 110, 120, 130, 140, 1000]), { ...DEFAULT_OPTIONS, includeOutliers: true });
    expect(result.stats?.count).toBe(6);
    expect(result.stats?.median).toBe(125);
  });

  it('marks the estimate thin below the minimum sample size', () => {
    const nine = analyze(salesAt([1, 2, 3, 4, 5, 6, 7, 8, 9]), { ...DEFAULT_OPTIONS, minSample: 10 });
    const ten = analyze(salesAt([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), { ...DEFAULT_OPTIONS, minSample: 10 });
    expect(nine.thin).toBe(true);
    expect(ten.thin).toBe(false);
  });

  it('converts foreign-currency sales with the given rate', () => {
    const result = analyze([sale({ soldPrice: 100, currency: 'GBP' })], {
      ...DEFAULT_OPTIONS,
      displayCurrency: 'USD',
      rates: { GBP: 1.25 },
    });
    expect(result.points[0]?.price).toBe(125);
  });

  it('sets aside sales it has no rate for and names the currency', () => {
    const records = [sale({ itemId: '1', currency: 'USD' }), sale({ itemId: '2', currency: 'EUR' })];
    const result = analyze(records, { ...DEFAULT_OPTIONS, displayCurrency: 'USD', rates: {} });
    expect(result.points).toHaveLength(1);
    expect(result.unconvertedCount).toBe(1);
    expect(result.unconvertedCurrencies).toEqual(['EUR']);
  });

  it('adds buyer-paid shipping when the price basis asks for it', () => {
    const records = [
      sale({ itemId: '1', soldPrice: 100, shippingPrice: 12 }),
      sale({ itemId: '2', soldPrice: 100, shippingPrice: null }),
    ];
    const result = analyze(records, { ...DEFAULT_OPTIONS, priceBasis: 'itemPlusShipping' });
    expect(result.points.map((p) => p.price).sort((a, b) => a - b)).toEqual([100, 112]);
    expect(result.missingShippingCount).toBe(1);
  });

  it('applies the price range to the displayed price and counts what it removed', () => {
    const result = analyze(salesAt([50, 200, 300, 2000]), {
      ...DEFAULT_OPTIONS,
      filters: { ...NO_FILTERS, minPrice: 150, maxPrice: 900 },
    });
    expect(result.points.map((p) => p.price)).toEqual([200, 300]);
    expect(result.filteredOutCount).toBe(2);
  });

  it('counts best-offer sales, whose shown price is the asking price', () => {
    const records = [sale({ itemId: '1', format: 'bestOffer' }), sale({ itemId: '2', format: 'auction' })];
    expect(analyze(records, DEFAULT_OPTIONS).bestOfferCount).toBe(1);
  });

  it('reports the trend as percent per week from the sales it used', () => {
    // 100 on day 1 rising 1 per day for 15 days: mid-range fitted price is 107.
    const prices = Array.from({ length: 15 }, (_, i) => 100 + i);
    const result = analyze(salesAt(prices), DEFAULT_OPTIONS);
    expect(result.trend?.slope).toBeCloseTo(1, 10);
    expect(result.weeklyChangePct).toBeCloseTo((7 / 107) * 100, 8);
    expect(result.dateRange).toEqual({ from: '2026-10-01', to: '2026-10-15' });
  });

  it('gives no trend when the sample is thin, since a few sales make a meaningless slope', () => {
    const result = analyze(salesAt([100, 90, 80]), DEFAULT_OPTIONS);
    expect(result.trend).toBeNull();
    expect(result.weeklyChangePct).toBeNull();
  });

  it('gives no trend when the sales span less than a week', () => {
    const sameWeek = Array.from({ length: 12 }, (_, i) =>
      sale({ itemId: String(i), soldPrice: 100 + i, soldDate: `2026-10-0${(i % 3) + 1}` }),
    );
    expect(analyze(sameWeek, DEFAULT_OPTIONS).trend).toBeNull();
  });

  it('leaves out sales the user excluded and lists them separately', () => {
    const records = salesAt([100, 110, 120, 130]);
    const result = analyze(records, { ...DEFAULT_OPTIONS, excludedIds: [records[1]!.itemId] });
    expect(result.points.map((p) => p.price)).toEqual([100, 120, 130]);
    expect(result.excluded.map((p) => p.record.itemId)).toEqual([records[1]!.itemId]);
    expect(result.excluded[0]?.price).toBe(110);
    expect(result.stats?.count).toBe(3);
    expect(result.filteredOutCount).toBe(0);
  });

  it('keeps only the most recent days of sales, counted back from the newest sale', () => {
    // Sales on Oct 1 to Oct 15; the last 7 days are Oct 9 to Oct 15.
    const prices = Array.from({ length: 15 }, (_, i) => 100 + i);
    const result = analyze(salesAt(prices), { ...DEFAULT_OPTIONS, filters: { ...NO_FILTERS, recentDays: 7 } });
    expect(result.dateRange).toEqual({ from: '2026-10-09', to: '2026-10-15' });
    expect(result.points).toHaveLength(7);
    expect(result.filteredOutCount).toBe(8);
  });

  it('gives the median and count for each condition group, most valuable first', () => {
    const records = [
      ...salesAt([300, 320, 340], { condition: 'Pre-Owned' }),
      ...salesAt([400, 420], { condition: 'Brand New' }).map((r, i) => ({ ...r, itemId: `n${i}` })),
      sale({ itemId: 'p1', soldPrice: 90, condition: 'For parts or not working' }),
    ];
    const result = analyze(records, { ...DEFAULT_OPTIONS, includeOutliers: true });
    expect(result.byCondition).toEqual([
      { group: 'new', count: 2, median: 410 },
      { group: 'used', count: 3, median: 320 },
      { group: 'parts', count: 1, median: 90 },
    ]);
  });

  it('returns empty results rather than failing when nothing matches', () => {
    const result = analyze([], DEFAULT_OPTIONS);
    expect(result.stats).toBeNull();
    expect(result.thin).toBe(true);
    expect(result.dateRange).toBeNull();
  });
});
