import { readFileSync } from 'node:fs';
import { DOMParser } from 'linkedom';
import { describe, expect, it } from 'vitest';
import { importFile } from './index';

const ctx = { queryId: 'q1', capturedAt: '2026-11-14T00:00:00.000Z' };
const parseHtml = (html: string): Document =>
  new DOMParser().parseFromString(html, 'text/html') as unknown as Document;
const page = readFileSync(new URL('../../tests/fixtures/sold-s-card.html', import.meta.url), 'utf8');

describe('importFile', () => {
  it('reads a saved eBay page and explains what it left out', () => {
    const result = importFile({ name: 'rtx 3080 for sale eBay.html', text: page }, ctx, parseHtml);
    expect(result.records).toHaveLength(4);
    expect(result.suggestedName).toBe('rtx 3080');
    expect(result.notes).toEqual([
      'Skipped 1 listing: no single sold price (a price range or no price).',
      'Skipped 1 listing: no sold date I could read.',
      'Ignored 1 listing below eBay\'s "Results matching fewer words" line.',
    ]);
  });

  it('reads a CSV file and names the search after the file', () => {
    const text = 'title,price,date\nWidget,20,2026-10-01\nBroken,abc,2026-10-01\n';
    const result = importFile({ name: 'my-comps.csv', text }, ctx, parseHtml);
    expect(result.records.map((r) => r.title)).toEqual(['Widget']);
    expect(result.suggestedName).toBe('my-comps');
    expect(result.notes).toEqual(['Skipped line 3: price "abc" is not a number.']);
  });

  it('recognises a saved page by its content when the extension is unhelpful', () => {
    const result = importFile({ name: 'download', text: page }, ctx, parseHtml);
    expect(result.records).toHaveLength(4);
  });
});
