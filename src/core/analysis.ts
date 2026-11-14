import { matchesFilters, NO_FILTERS, type Filters } from './filters';
import { DEFAULT_OUTLIER_THRESHOLD, flagOutliers } from './outliers';
import { summarize, type Summary } from './stats';
import { dayNumber, rollingWindow, theilSen, weeklyChangePct, type Line, type Point } from './trend';
import type { SaleRecord } from './types';

/** Which price a sale counts as: the item alone, or item plus buyer-paid shipping. */
export type PriceBasis = 'item' | 'itemPlusShipping';

export interface AnalysisOptions {
  filters: Filters;
  priceBasis: PriceBasis;
  /** ISO code every price is shown in. */
  displayCurrency: string;
  /** rates[code] is how many units of the display currency one unit of `code` is worth. */
  rates: Record<string, number>;
  outlierThreshold: number;
  /** When true, flagged outliers still count toward the statistics and trend. */
  includeOutliers: boolean;
  /** Below this many sales the estimate is reported as thin. */
  minSample: number;
}

export const DEFAULT_MIN_SAMPLE = 10;

export const DEFAULT_OPTIONS: AnalysisOptions = {
  filters: NO_FILTERS,
  priceBasis: 'item',
  displayCurrency: 'USD',
  rates: {},
  outlierThreshold: DEFAULT_OUTLIER_THRESHOLD,
  includeOutliers: false,
  minSample: DEFAULT_MIN_SAMPLE,
};

/** One sale as analyzed: its display price, day number and outlier flag. */
export interface SalePoint {
  record: SaleRecord;
  price: number;
  day: number;
  isOutlier: boolean;
}

export interface Analysis {
  /** Every sale that passed the filters and could be priced, oldest first. */
  points: SalePoint[];
  /** The points the statistics and trend are built from. */
  used: SalePoint[];
  stats: Summary | null;
  /** True when fewer than `minSample` sales back the statistics. */
  thin: boolean;
  outlierCount: number;
  filteredOutCount: number;
  /** Sales left out because no exchange rate was given for their currency. */
  unconvertedCount: number;
  unconvertedCurrencies: string[];
  /** Under the item-plus-shipping basis: sales whose shipping the source did not show. */
  missingShippingCount: number;
  /** Used sales that closed on a best offer. eBay shows their asking price, not the accepted one. */
  bestOfferCount: number;
  rollingMedian: Point[];
  /** Theil-Sen line through the used points. Null when the sample is thin or spans under a week. */
  trend: Line | null;
  weeklyChangePct: number | null;
  dateRange: { from: string; to: string } | null;
}

export const ROLLING_WINDOW_DAYS = 7;
/** A trend is only reported when the sales cover at least this many days. */
export const MIN_TREND_SPAN_DAYS = 7;

export function analyze(records: readonly SaleRecord[], options: AnalysisOptions): Analysis {
  let filteredOutCount = 0;
  let unconvertedCount = 0;
  let missingShippingCount = 0;
  const unconverted = new Set<string>();
  const priced: Omit<SalePoint, 'isOutlier'>[] = [];

  for (const record of records) {
    const rate = record.currency === options.displayCurrency ? 1 : options.rates[record.currency];
    if (rate === undefined || !(rate > 0)) {
      unconvertedCount++;
      unconverted.add(record.currency);
      continue;
    }
    let native = record.soldPrice;
    let lacksShipping = false;
    if (options.priceBasis === 'itemPlusShipping') {
      if (record.shippingPrice === null) lacksShipping = true;
      else native += record.shippingPrice;
    }
    const price = native * rate;
    if (!matchesFilters(record, price, options.filters)) {
      filteredOutCount++;
      continue;
    }
    if (lacksShipping) missingShippingCount++;
    priced.push({ record, price, day: dayNumber(record.soldDate) });
  }

  priced.sort((a, b) => a.day - b.day || a.price - b.price);
  const flags = flagOutliers(
    priced.map((p) => p.price),
    options.outlierThreshold,
  );
  const points: SalePoint[] = priced.map((p, i) => ({ ...p, isOutlier: flags[i]! }));
  const used = options.includeOutliers ? points : points.filter((p) => !p.isOutlier);

  const xy: Point[] = used.map((p) => ({ x: p.day, y: p.price }));
  const first = used[0];
  const last = used[used.length - 1];
  const thin = used.length < options.minSample;
  // A slope through a handful of sales, or through a few days, is noise. Say nothing instead.
  const spansAWeek = first !== undefined && last !== undefined && last.day - first.day >= MIN_TREND_SPAN_DAYS;
  const trend = !thin && spansAWeek ? theilSen(xy) : null;

  return {
    points,
    used,
    stats: summarize(used.map((p) => p.price)),
    thin,
    outlierCount: points.length - points.filter((p) => !p.isOutlier).length,
    filteredOutCount,
    unconvertedCount,
    unconvertedCurrencies: [...unconverted].sort(),
    missingShippingCount,
    bestOfferCount: used.filter((p) => p.record.format === 'bestOffer').length,
    rollingMedian: rollingWindow(xy, ROLLING_WINDOW_DAYS, 'median'),
    trend,
    weeklyChangePct: trend && first && last ? weeklyChangePct(trend, first.day, last.day) : null,
    dateRange: first && last ? { from: first.record.soldDate, to: last.record.soldDate } : null,
  };
}
