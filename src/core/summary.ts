import type { Analysis, AnalysisOptions, PriceBasis } from './analysis';
import { CONDITION_LABELS, type ConditionGroup } from './filters';
import type { SaleFormat } from './types';

/** One sold listing cited as evidence for the numbers. */
export interface Comp {
  itemId: string;
  title: string;
  price: number;
  soldDate: string;
  condition: string | null;
  format: SaleFormat;
  url: string;
}

/**
 * The summary other tools consume, for example as grounding for a valuation.
 * Prices are in `currency`, rounded to cents.
 */
export interface SoldSummary {
  query: string;
  generatedAt: string;
  currency: string;
  priceBasis: PriceBasis;
  /** How many sales the statistics are built from. */
  sampleSize: number;
  minSample: number;
  /** True when sampleSize is below minSample; the numbers are then a rough guide only. */
  thin: boolean;
  median: number | null;
  trimmedMean: number | null;
  q1: number | null;
  q3: number | null;
  min: number | null;
  max: number | null;
  outliersExcluded: number;
  dateRange: { from: string; to: string } | null;
  trendPctPerWeek: number | null;
  /** Plain-language warnings a consumer should pass on with the numbers. */
  caveats: string[];
  /** The same sales split by condition, most valuable group first. */
  byCondition: { condition: ConditionGroup; label: string; sampleSize: number; median: number; thin: boolean }[];
  /** The most recent sales behind the numbers, newest first. */
  comps: Comp[];
}

const cents = (value: number | undefined): number | null =>
  value === undefined ? null : Math.round(value * 100) / 100;

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

export function buildSummary(input: {
  queryName: string;
  analysis: Analysis;
  options: AnalysisOptions;
  generatedAt: string;
  maxComps?: number;
}): SoldSummary {
  const { analysis, options } = input;
  const stats = analysis.stats;
  const sampleSize = analysis.used.length;

  const caveats: string[] = [];
  if (analysis.thin && sampleSize > 0) {
    caveats.push(
      `Only ${plural(sampleSize, 'sale')} back these numbers (fewer than ${options.minSample}), so treat them as a rough guide.`,
    );
  }
  if (analysis.bestOfferCount > 0) {
    caveats.push(
      `${plural(analysis.bestOfferCount, 'sale')} closed on a best offer. eBay shows the asking price for those, not the lower accepted price, so the real figures are likely lower.`,
    );
  }
  if (analysis.unconvertedCount > 0) {
    caveats.push(
      `${plural(analysis.unconvertedCount, 'sale')} in ${analysis.unconvertedCurrencies.join(', ')} left out because no exchange rate was given.`,
    );
  }
  if (analysis.missingShippingCount > 0) {
    caveats.push(
      `${plural(analysis.missingShippingCount, 'sale')} did not show a shipping charge and are counted at the item price alone.`,
    );
  }

  if (analysis.excluded.length > 0) {
    caveats.push(
      `${plural(analysis.excluded.length, 'sale')} ${analysis.excluded.length === 1 ? 'was' : 'were'} excluded by hand as not a fair comparison.`,
    );
  }

  const comps = [...analysis.used]
    .reverse()
    .slice(0, input.maxComps ?? 20)
    .map((point) => ({
      itemId: point.record.itemId,
      title: point.record.title,
      price: cents(point.price)!,
      soldDate: point.record.soldDate,
      condition: point.record.condition,
      format: point.record.format,
      url: `https://www.ebay.com/itm/${point.record.itemId}`,
    }));

  return {
    query: input.queryName,
    generatedAt: input.generatedAt,
    currency: options.displayCurrency,
    priceBasis: options.priceBasis,
    sampleSize,
    minSample: options.minSample,
    thin: analysis.thin,
    median: cents(stats?.median),
    trimmedMean: cents(stats?.trimmedMean),
    q1: cents(stats?.q1),
    q3: cents(stats?.q3),
    min: cents(stats?.min),
    max: cents(stats?.max),
    outliersExcluded: options.includeOutliers ? 0 : analysis.outlierCount,
    dateRange: analysis.dateRange,
    trendPctPerWeek: analysis.weeklyChangePct === null ? null : Math.round(analysis.weeklyChangePct * 10) / 10,
    caveats,
    byCondition: analysis.byCondition.map((row) => ({
      condition: row.group,
      label: CONDITION_LABELS[row.group],
      sampleSize: row.count,
      median: cents(row.median)!,
      thin: row.count < options.minSample,
    })),
    comps,
  };
}
