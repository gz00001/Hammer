/**
 * Adapter for eBay's Marketplace Insights API (item_sales/search), the only
 * official source of sold prices.
 *
 * Status: written from eBay's published field list and not run against the live
 * API, because access is a Limited Release that eBay grants per application.
 * It is not wired into the UI. A browser cannot hold the OAuth client secret
 * safely or call api.ebay.com across origins, so using this for real means a
 * small server-side proxy that mints the token and forwards the call.
 */
import type { SaleFormat, SaleRecord } from '../core/types';
import type { ImportContext } from './csv';
import { parseSoldDate } from './parse';

/** The fields of eBay's ItemSales type that this adapter reads. */
export interface ItemSale {
  itemId?: string;
  title?: string;
  lastSoldPrice?: { value?: string; currency?: string };
  lastSoldDate?: string;
  condition?: string;
  buyingOptions?: string[];
  totalSoldQuantity?: number;
  categories?: { categoryId?: string }[];
}

function readFormat(options: string[] = []): SaleFormat {
  if (options.includes('AUCTION')) return 'auction';
  if (options.includes('BEST_OFFER')) return 'bestOffer';
  if (options.includes('FIXED_PRICE')) return 'buyItNow';
  return 'unknown';
}

export function mapItemSale(item: ItemSale, ctx: ImportContext): SaleRecord | null {
  // REST item ids look like "v1|356100000001|0"; the middle part is the item number.
  const itemId = item.itemId?.split('|')[1] ?? item.itemId;
  const soldPrice = Number(item.lastSoldPrice?.value);
  const soldDate = parseSoldDate(item.lastSoldDate ?? '');
  if (!itemId || !item.lastSoldPrice?.value || !Number.isFinite(soldPrice) || !soldDate) return null;

  return {
    itemId,
    title: item.title ?? '',
    soldPrice,
    shippingPrice: null,
    currency: item.lastSoldPrice.currency ?? ctx.defaultCurrency ?? 'USD',
    soldDate,
    condition: item.condition ?? null,
    format: readFormat(item.buyingOptions),
    quantity: item.totalSoldQuantity && item.totalSoldQuantity > 0 ? item.totalSoldQuantity : 1,
    categoryId: item.categories?.[0]?.categoryId ?? null,
    queryId: ctx.queryId,
    source: 'api',
    capturedAt: ctx.capturedAt,
  };
}

interface FetchResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export interface MarketplaceInsightsQuery {
  /** Search keywords. */
  q: string;
  /** OAuth application token with the buy.marketplace.insights scope. */
  token: string;
  marketplaceId?: string;
  baseUrl?: string;
  pageSize?: number;
  /** Stop after this many items even if eBay has more. */
  maxItems?: number;
  fetchFn?: (url: string, init: { headers: Record<string, string> }) => Promise<FetchResponse>;
}

export async function fetchMarketplaceInsightsSales(
  query: MarketplaceInsightsQuery,
  ctx: ImportContext,
): Promise<SaleRecord[]> {
  const base = query.baseUrl ?? 'https://api.ebay.com/buy/marketplace_insights/v1_beta';
  const pageSize = query.pageSize ?? 200;
  const maxItems = query.maxItems ?? 2000;
  const fetchFn = query.fetchFn ?? ((url, init) => fetch(url, init));
  const headers = {
    Authorization: `Bearer ${query.token}`,
    'X-EBAY-C-MARKETPLACE-ID': query.marketplaceId ?? 'EBAY_US',
  };

  const records: SaleRecord[] = [];
  for (let offset = 0; offset < maxItems; offset += pageSize) {
    const params = new URLSearchParams({ q: query.q, limit: String(pageSize), offset: String(offset) });
    const response = await fetchFn(`${base}/item_sales/search?${params}`, { headers });
    if (!response.ok) {
      throw new Error(`eBay Marketplace Insights refused the request (HTTP ${response.status}): ${await response.text()}`);
    }
    const page = (await response.json()) as { total?: number; itemSales?: ItemSale[] };
    const items = page.itemSales ?? [];
    for (const item of items) {
      const record = mapItemSale(item, ctx);
      if (record) records.push(record);
    }
    if (items.length === 0 || offset + pageSize >= (page.total ?? 0)) break;
  }
  return records;
}
