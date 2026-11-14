import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_OPTIONS } from '../core/analysis';
import { buildSummary } from '../core/summary';
import { sale, salesAt } from '../core/testing';
import { salesSheet, summarySheet } from './sheets';

describe('salesSheet', () => {
  it('has a header row, then one row per sale with real numbers and dates', () => {
    const rows = salesSheet([
      sale({ itemId: '111', title: 'Card', soldPrice: 412.5, shippingPrice: 12, soldDate: '2026-10-12', condition: 'Used', format: 'auction' }),
    ]);
    expect(rows[0]!.map((cell) => (cell as { value: string }).value)).toEqual([
      'Item number', 'Title', 'Sold price', 'Shipping', 'Currency', 'Sold date', 'Condition', 'Format', 'Quantity', 'Link',
    ]);
    expect(rows[1]).toEqual([
      '111', 'Card', 412.5, 12, 'USD',
      { value: new Date(Date.UTC(2026, 9, 12)), type: Date, format: 'yyyy-mm-dd' },
      'Used', 'Auction', 1, 'https://www.ebay.com/itm/111',
    ]);
  });
  it('leaves shipping blank when the source did not show it', () => {
    expect(salesSheet([sale({ shippingPrice: null })])[1]![3]).toBeNull();
  });
  it('defuses titles a spreadsheet would run as a formula', () => {
    expect(salesSheet([sale({ title: '=1+1' })])[1]![1]).toBe("'=1+1");
  });
});

describe('summarySheet', () => {
  it('lists the headline numbers and caveats as label and value rows', () => {
    const analysis = analyze(salesAt([10, 12, 14]), DEFAULT_OPTIONS);
    const summary = buildSummary({ queryName: 'thing', analysis, options: DEFAULT_OPTIONS, generatedAt: '2026-11-14T12:00:00.000Z' });
    const rows = summarySheet(summary);
    expect(rows).toContainEqual(['Search', 'thing']);
    expect(rows).toContainEqual(['Median', 12]);
    expect(rows).toContainEqual(['Sales counted', 3]);
    expect(rows).toContainEqual(['Note', 'Only 3 sales back these numbers (fewer than 10), so treat them as a rough guide.']);
  });
});
