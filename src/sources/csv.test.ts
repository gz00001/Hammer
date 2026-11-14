import { describe, expect, it } from 'vitest';
import { sale } from '../core/testing';
import { parseCsv, recordsFromCsv, toCsv } from './csv';

const ctx = { queryId: 'q1', capturedAt: '2026-11-14T00:00:00.000Z' };

describe('parseCsv', () => {
  it('handles quoted commas, doubled quotes, newlines inside quotes and CRLF', () => {
    const text = 'a,b\r\n"x, y","say ""hi"""\r\n"two\nlines",z\r\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['two\nlines', 'z'],
    ]);
  });
});

describe('toCsv', () => {
  it('round-trips records through recordsFromCsv unchanged', () => {
    const records = [
      sale({ itemId: '111', title: 'Card, "mint" condition', soldPrice: 412.5, shippingPrice: 12, condition: 'Pre-Owned', format: 'auction', quantity: 2, categoryId: '27386' }),
      sale({ itemId: '222', title: 'Plain', shippingPrice: null, currency: 'GBP', soldDate: '2026-09-30' }),
    ];
    expect(recordsFromCsv(toCsv(records), ctx).records).toEqual(records);
  });

  it('defuses titles a spreadsheet would run as a formula', () => {
    const csv = toCsv([sale({ title: '=HYPERLINK("http://evil.example","click")' })]);
    const titleCell = parseCsv(csv)[1]![1]!;
    expect(titleCell.startsWith("'=")).toBe(true);
  });
});

describe('recordsFromCsv', () => {
  it('accepts loose headers and money and date formats from a hand-made sheet', () => {
    const text = 'Item Number,Name,Sold For,Shipping,Date Sold,Type\n123456789012,RTX 3080,"$1,412.00",Free,"Oct 12, 2026",Auction\n';
    expect(recordsFromCsv(text, ctx).records).toEqual([
      sale({
        itemId: '123456789012',
        title: 'RTX 3080',
        soldPrice: 1412,
        shippingPrice: 0,
        soldDate: '2026-10-12',
        format: 'auction',
      }),
    ]);
  });

  it('takes the currency from the price when there is no currency column', () => {
    const text = 'title,price,date\nWidget,£20.00,2026-10-01\n';
    expect(recordsFromCsv(text, ctx).records[0]?.currency).toBe('GBP');
  });

  it('gives rows without an item number distinct, repeatable ids', () => {
    const text = 'title,price,date\nWidget,20,2026-10-01\nGadget,30,2026-10-02\n';
    const first = recordsFromCsv(text, ctx).records.map((r) => r.itemId);
    const second = recordsFromCsv(text, ctx).records.map((r) => r.itemId);
    expect(new Set(first).size).toBe(2);
    expect(second).toEqual(first);
  });

  it('skips rows it cannot read and reports the line and reason', () => {
    const text = 'title,price,date\nGood,20,2026-10-01\nBad price,abc,2026-10-01\nBad date,20,someday\n';
    const result = recordsFromCsv(text, ctx);
    expect(result.records.map((r) => r.title)).toEqual(['Good']);
    expect(result.skipped).toEqual([
      { line: 3, reason: 'price "abc" is not a number' },
      { line: 4, reason: 'date "someday" is not a date I can read' },
    ]);
  });

  it('says which required column is missing', () => {
    expect(() => recordsFromCsv('title,date\nWidget,2026-10-01\n', ctx)).toThrow(/price/i);
  });
});
