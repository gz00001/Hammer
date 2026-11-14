import type { SaleRecord } from './types';

/** Test helper: a complete SaleRecord with only the interesting fields spelled out. */
export function sale(overrides: Partial<SaleRecord> = {}): SaleRecord {
  return {
    itemId: '100000000001',
    title: 'Example item',
    soldPrice: 100,
    shippingPrice: null,
    currency: 'USD',
    soldDate: '2026-10-01',
    condition: null,
    format: 'buyItNow',
    quantity: 1,
    categoryId: null,
    queryId: 'q1',
    source: 'import',
    capturedAt: '2026-11-14T00:00:00.000Z',
    ...overrides,
  };
}

/** Test helper: one sale per price, on consecutive days, with distinct item numbers. */
export function salesAt(prices: number[], overrides: Partial<SaleRecord> = {}): SaleRecord[] {
  return prices.map((soldPrice, i) =>
    sale({
      itemId: String(200000000000 + i),
      soldPrice,
      soldDate: `2026-10-${String(i + 1).padStart(2, '0')}`,
      ...overrides,
    }),
  );
}
