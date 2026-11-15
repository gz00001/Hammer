import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_OPTIONS } from './analysis';
import { buildSummary } from './summary';
import { sale, salesAt } from './testing';

const generatedAt = '2026-11-14T12:00:00.000Z';

describe('buildSummary', () => {
  it('gives another tool the median, range, count and the comps behind them', () => {
    const records = salesAt([100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 5000]);
    const summary = buildSummary({
      queryName: 'rtx 3080',
      analysis: analyze(records, DEFAULT_OPTIONS),
      options: DEFAULT_OPTIONS,
      generatedAt,
      maxComps: 2,
    });
    expect(summary).toEqual({
      query: 'rtx 3080',
      generatedAt,
      currency: 'USD',
      priceBasis: 'item',
      sampleSize: 10,
      minSample: 10,
      thin: false,
      median: 145,
      trimmedMean: 145,
      q1: 122.5,
      q3: 167.5,
      min: 100,
      max: 190,
      outliersExcluded: 1,
      dateRange: { from: '2026-10-01', to: '2026-10-10' },
      trendPctPerWeek: 48.3,
      caveats: [],
      byCondition: [{ condition: 'unknown', label: 'Condition not given', sampleSize: 10, median: 145, thin: false }],
      comps: [
        { itemId: '200000000009', title: 'Example item', price: 190, soldDate: '2026-10-10', condition: null, format: 'buyItNow', url: 'https://www.ebay.com/itm/200000000009' },
        { itemId: '200000000008', title: 'Example item', price: 180, soldDate: '2026-10-09', condition: null, format: 'buyItNow', url: 'https://www.ebay.com/itm/200000000008' },
      ],
    });
  });

  it('mentions sales the user excluded', () => {
    const records = salesAt([10, 12, 14, 16]);
    const options = { ...DEFAULT_OPTIONS, excludedIds: [records[0]!.itemId] };
    const summary = buildSummary({ queryName: 'x', analysis: analyze(records, options), options, generatedAt });
    expect(summary.caveats).toContain('1 sale was excluded by hand as not a fair comparison.');
  });

  it('says so when the sample is thin', () => {
    const summary = buildSummary({
      queryName: 'rare thing',
      analysis: analyze(salesAt([10, 12, 14]), DEFAULT_OPTIONS),
      options: DEFAULT_OPTIONS,
      generatedAt,
    });
    expect(summary.thin).toBe(true);
    expect(summary.caveats).toContain('Only 3 sales back these numbers (fewer than 10), so treat them as a rough guide.');
  });

  it('warns that best-offer sales show asking prices', () => {
    const records = [...salesAt([10, 12, 14]), sale({ itemId: '9', soldPrice: 13, format: 'bestOffer' })];
    const summary = buildSummary({ queryName: 'x', analysis: analyze(records, DEFAULT_OPTIONS), options: DEFAULT_OPTIONS, generatedAt });
    expect(summary.caveats.some((c) => c.startsWith('1 sale closed on a best offer'))).toBe(true);
  });

  it('has null statistics and no comps when nothing matched', () => {
    const summary = buildSummary({ queryName: 'x', analysis: analyze([], DEFAULT_OPTIONS), options: DEFAULT_OPTIONS, generatedAt });
    expect(summary.median).toBeNull();
    expect(summary.sampleSize).toBe(0);
    expect(summary.comps).toEqual([]);
  });
});
