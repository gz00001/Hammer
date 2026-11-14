/** How the listing sold. `unknown` means the source did not say. */
export type SaleFormat = 'auction' | 'buyItNow' | 'bestOffer' | 'unknown';

/** Where a record came from: page capture, the official API, or a file the user imported. */
export type SaleSource = 'capture' | 'api' | 'import';

/** One sold listing, normalized. Every source adapter produces these. */
export interface SaleRecord {
  /** eBay item number. Dedupe key within a query. */
  itemId: string;
  title: string;
  /** Item price only, in `currency`. */
  soldPrice: number;
  /** Buyer-paid shipping when the source shows it. 0 means free shipping, null means not shown. */
  shippingPrice: number | null;
  /** ISO 4217 code. Converted at display time, never at import time. */
  currency: string;
  /** Day the sale ended, as YYYY-MM-DD. eBay result pages give a day, not a time. */
  soldDate: string;
  /** Condition text as the source gave it, for example "Pre-Owned". */
  condition: string | null;
  format: SaleFormat;
  /** Units sold in the listing. Defaults to 1. */
  quantity: number;
  categoryId: string | null;
  /** Links the record to the saved search it belongs to. */
  queryId: string;
  source: SaleSource;
  /** ISO datetime when the tool stored the record. */
  capturedAt: string;
}

/** A saved search: one eBay search whose sold listings were imported. */
export interface SavedQuery {
  id: string;
  /** The search text, or whatever name the user gave it. */
  name: string;
  createdAt: string;
}
