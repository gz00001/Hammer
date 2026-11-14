import { readFileSync } from 'node:fs';
import { DOMParser } from 'linkedom';
import { describe, expect, it } from 'vitest';
import { sale } from '../core/testing';
import { PageParseError, parseSoldListingsPage } from './ebayPage';

const ctx = { queryId: 'q1', capturedAt: '2026-11-14T00:00:00.000Z' };
const parseHtml = (html: string): Document =>
  new DOMParser().parseFromString(html, 'text/html') as unknown as Document;
const fixture = (name: string): string =>
  readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), 'utf8');
const parse = (html: string) => parseSoldListingsPage(html, ctx, parseHtml);

describe('parseSoldListingsPage on the s-card layout', () => {
  const result = parse(fixture('sold-s-card.html'));

  it('reads each sold listing into a record', () => {
    expect(result.records).toEqual([
      sale({
        itemId: '356100000001',
        title: 'NVIDIA GeForce RTX 3080 Founders Edition 10GB',
        soldPrice: 412,
        shippingPrice: 12.5,
        soldDate: '2026-10-12',
        condition: 'Pre-Owned',
        format: 'buyItNow',
      }),
      sale({
        itemId: '356100000002',
        title: 'ASUS TUF RTX 3080 OC 10GB, sealed',
        soldPrice: 388,
        shippingPrice: 0,
        soldDate: '2026-10-11',
        condition: 'Brand New',
        format: 'auction',
      }),
      sale({
        itemId: '356100000003',
        title: 'MSI Gaming X Trio RTX 3080',
        soldPrice: 450,
        shippingPrice: 15,
        soldDate: '2026-10-09',
        condition: 'Pre-Owned',
        format: 'bestOffer',
      }),
      sale({
        itemId: '356100000004',
        title: 'RTX 3080 for parts, no display',
        soldPrice: 150,
        shippingPrice: null,
        soldDate: '2026-10-08',
        condition: 'Parts Only',
        format: 'bestOffer',
      }),
    ]);
  });

  it('reports listings it had to skip, with the reason', () => {
    expect(result.skipped).toEqual([
      { itemId: '356100000005', title: 'RTX 3080 backplate, choose colour', reason: 'no single sold price (a price range or no price)' },
      { itemId: '356100000006', title: 'EVGA FTW3 RTX 3080', reason: 'no sold date I could read' },
    ]);
  });

  it('ignores listings below the "Results matching fewer words" divider and counts them', () => {
    expect(result.records.map((r) => r.itemId)).not.toContain('356100000007');
    expect(result.ignoredAfterDivider).toBe(1);
  });

  it('picks up the search text and layout', () => {
    expect(result.queryText).toBe('rtx 3080');
    expect(result.layout).toBe('s-card');
  });
});

describe('parseSoldListingsPage on the older s-item layout', () => {
  const result = parse(fixture('sold-s-item.html'));

  it('reads pounds, postage, day-first dates and the item number from the link', () => {
    expect(result.records).toEqual([
      sale({
        itemId: '266200000001',
        title: 'Sony PlayStation 5 Console Disc Edition',
        soldPrice: 249.99,
        shippingPrice: 8.5,
        currency: 'GBP',
        soldDate: '2026-09-30',
        condition: 'Pre-owned',
        format: 'auction',
      }),
      sale({
        itemId: '266200000002',
        title: 'PS5 Slim Digital Edition 1TB',
        soldPrice: 275,
        shippingPrice: 0,
        currency: 'GBP',
        soldDate: '2026-09-28',
        condition: 'Brand new',
        format: 'buyItNow',
      }),
      sale({
        itemId: '266200000003',
        title: 'PlayStation 5 with two controllers',
        soldPrice: 300,
        shippingPrice: 12,
        currency: 'GBP',
        soldDate: '2026-09-27',
        condition: 'Pre-owned',
        format: 'bestOffer',
      }),
    ]);
  });

  it('falls back to the page title for the search text', () => {
    expect(result.queryText).toBe('ps5 console');
    expect(result.layout).toBe('s-item');
  });
});

describe('parseSoldListingsPage failing loudly', () => {
  it('rejects a page that is not eBay search results', () => {
    expect(() => parse('<html><body><h1>My blog</h1><ul><li>Hello</li></ul></body></html>')).toThrow(PageParseError);
    expect(() => parse('<html><body><h1>My blog</h1></body></html>')).toThrow(/does not look like an eBay search results page/);
  });

  it('rejects active listings, which carry no sold dates', () => {
    const html = `<ul class="srp-results">
      <li class="s-card" data-listingid="111111111111"><div class="s-card__title">Thing one</div><span class="s-card__price">$10.00</span></li>
      <li class="s-card" data-listingid="222222222222"><div class="s-card__title">Thing two</div><span class="s-card__price">$12.00</span></li>
    </ul>`;
    expect(() => parse(html)).toThrow(/none of them has a sold date/);
  });

  it('marks a struck-through price as a best offer even when the page does not say so', () => {
    const html = `<ul><li class="s-card" data-listingid="333333333333">
      <div class="s-card__caption">Sold  Oct 1, 2026</div><div class="s-card__title">Thing</div>
      <span class="s-card__price strikethrough">$90.00</span></li></ul>`;
    expect(parse(html).records[0]?.format).toBe('bestOffer');
  });
});
