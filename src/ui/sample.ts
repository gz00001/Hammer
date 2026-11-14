import { dayNumber, dayToIso } from '../core/trend';
import type { SaleFormat, SaleRecord } from '../core/types';

/** Small seeded random generator (mulberry32) so the sample is identical on every load. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MODELS = ['Founders Edition 10GB', 'ASUS TUF OC 10GB', 'MSI Gaming X Trio', 'EVGA FTW3 Ultra', 'Gigabyte Eagle OC', 'Zotac Trinity'];

/**
 * Made-up sales for trying the tool before importing anything. Every title starts
 * with "[Sample]" and none of this is real eBay data.
 */
export function sampleSales(queryId: string, today: string): SaleRecord[] {
  const random = seeded(3080);
  const lastDay = dayNumber(today);
  const sales: SaleRecord[] = [];

  for (let i = 0; i < 132; i++) {
    const daysAgo = Math.floor(random() * 91);
    // A gentle decline over the window, with noise that skews high like real resale prices.
    const base = 395 + daysAgo * 0.42;
    const noise = (random() + random() + random() - 1.5) * 38 + (random() < 0.12 ? random() * 60 : 0);
    let price = base + noise;
    let title = `[Sample] RTX 3080 ${MODELS[Math.floor(random() * MODELS.length)]}`;
    let condition = random() < 0.82 ? 'Pre-Owned' : 'Brand New';
    const roll = random();
    let format: SaleFormat = roll < 0.45 ? 'auction' : roll < 0.85 ? 'buyItNow' : 'bestOffer';

    if (i % 33 === 7) {
      price = 95 + random() * 60;
      title = '[Sample] RTX 3080 for parts, no display';
      condition = 'Parts Only';
      format = 'auction';
    } else if (i % 44 === 21) {
      price = 880 + random() * 240;
      title = '[Sample] RTX 3080 complete gaming PC bundle';
    }

    sales.push({
      itemId: String(990000000000 + i),
      title,
      soldPrice: Math.round(price * 100) / 100,
      shippingPrice: random() < 0.4 ? 0 : Math.round((8 + random() * 14) * 100) / 100,
      currency: 'USD',
      soldDate: dayToIso(lastDay - daysAgo),
      condition,
      format,
      quantity: 1,
      categoryId: null,
      queryId,
      source: 'import',
      capturedAt: `${today}T00:00:00.000Z`,
    });
  }
  return sales;
}
