import { describe, expect, it } from 'vitest';
import { sale } from '../core/testing';
import { fetchMarketplaceInsightsSales, mapItemSale } from './marketplaceInsights';

const ctx = { queryId: 'q1', capturedAt: '2026-11-14T00:00:00.000Z' };

const apiItem = (n: number, extra: object = {}) => ({
  itemId: `v1|35610000000${n}|0`,
  title: `Card ${n}`,
  lastSoldPrice: { value: '412.00', currency: 'USD' },
  lastSoldDate: '2026-10-12T18:22:05.000Z',
  condition: 'Used',
  buyingOptions: ['FIXED_PRICE'],
  totalSoldQuantity: 1,
  categories: [{ categoryId: '27386' }],
  ...extra,
});

describe('mapItemSale', () => {
  it('turns an API item into a record', () => {
    expect(mapItemSale(apiItem(1), ctx)).toEqual(
      sale({
        itemId: '356100000001',
        title: 'Card 1',
        soldPrice: 412,
        soldDate: '2026-10-12',
        condition: 'Used',
        format: 'buyItNow',
        categoryId: '27386',
        source: 'api',
      }),
    );
  });
  it('reads auctions, best offers and sold quantity', () => {
    expect(mapItemSale(apiItem(1, { buyingOptions: ['AUCTION'] }), ctx)?.format).toBe('auction');
    expect(mapItemSale(apiItem(1, { buyingOptions: ['FIXED_PRICE', 'BEST_OFFER'] }), ctx)?.format).toBe('bestOffer');
    expect(mapItemSale(apiItem(1, { totalSoldQuantity: 3 }), ctx)?.quantity).toBe(3);
  });
  it('drops an item with no sold price', () => {
    expect(mapItemSale(apiItem(1, { lastSoldPrice: undefined }), ctx)).toBeNull();
  });
});

describe('fetchMarketplaceInsightsSales', () => {
  it('pages through results and sends the token and marketplace', async () => {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const pages = [
      { total: 3, itemSales: [apiItem(1), apiItem(2)] },
      { total: 3, itemSales: [apiItem(3)] },
    ];
    const fetchFn = async (url: string, init: { headers: Record<string, string> }) => {
      calls.push({ url, headers: init.headers });
      return { ok: true, status: 200, json: async () => pages[calls.length - 1], text: async () => '' };
    };

    const records = await fetchMarketplaceInsightsSales(
      { q: 'rtx 3080', token: 'TOKEN', marketplaceId: 'EBAY_GB', pageSize: 2, fetchFn },
      ctx,
    );

    expect(records.map((r) => r.itemId)).toEqual(['356100000001', '356100000002', '356100000003']);
    expect(calls.map((c) => c.url)).toEqual([
      'https://api.ebay.com/buy/marketplace_insights/v1_beta/item_sales/search?q=rtx+3080&limit=2&offset=0',
      'https://api.ebay.com/buy/marketplace_insights/v1_beta/item_sales/search?q=rtx+3080&limit=2&offset=2',
    ]);
    expect(calls[0]?.headers).toEqual({ Authorization: 'Bearer TOKEN', 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_GB' });
  });

  it('explains a refusal instead of returning nothing', async () => {
    const fetchFn = async () => ({ ok: false, status: 403, json: async () => ({}), text: async () => 'Insufficient permissions' });
    await expect(fetchMarketplaceInsightsSales({ q: 'x', token: 'T', fetchFn }, ctx)).rejects.toThrow(
      /403.*Insufficient permissions/,
    );
  });
});
