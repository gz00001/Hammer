import type { PriceBasis } from '../core/analysis';
import { DEFAULT_MIN_SAMPLE } from '../core/analysis';
import type { ConditionGroup } from '../core/filters';
import type { SaleFormat } from '../core/types';
import type { TrendKind } from './Chart';

/** Filter fields exactly as typed, kept per saved search. */
export interface FilterFields {
  exclude: string;
  include: string;
  minPrice: string;
  maxPrice: string;
  condition: ConditionGroup | 'any';
  format: SaleFormat | 'any';
  /** '' for all sales, or a number of days such as '30'. */
  recentDays: string;
}

export const EMPTY_FILTERS: FilterFields = {
  exclude: '',
  include: '',
  minPrice: '',
  maxPrice: '',
  condition: 'any',
  format: 'any',
  recentDays: '',
};

/** Everything the user can set, as typed. Kept in the browser between visits. */
export interface Settings {
  currentQueryId: string | null;
  filtersByQuery: Record<string, FilterFields>;
  /** Item numbers excluded by hand, per saved search. */
  excludedByQuery: Record<string, string[]>;
  priceBasis: PriceBasis;
  includeOutliers: boolean;
  minSample: string;
  trendKind: TrendKind;
  /** Overrides the currency prices are shown in. Blank means the most common one. */
  displayCurrency: string;
  /** rates[code] as typed: how many display-currency units one unit of `code` is worth. */
  rates: Record<string, string>;
  cost: string;
  feePct: string;
  otherPct: string;
  fixedFee: string;
  shipCost: string;
  /** Blank means "use the median". */
  salePrice: string;
  msrp: string;
}

/**
 * Starting values only, all editable. The fee figures are the commonly reported
 * eBay US rate for most categories; eBay's own fee page is the authority.
 */
export const DEFAULT_SETTINGS: Settings = {
  currentQueryId: null,
  filtersByQuery: {},
  excludedByQuery: {},
  priceBasis: 'item',
  includeOutliers: false,
  minSample: String(DEFAULT_MIN_SAMPLE),
  trendKind: 'theilSen',
  displayCurrency: '',
  rates: {},
  cost: '',
  feePct: '13.6',
  otherPct: '0',
  fixedFee: '0.40',
  shipCost: '0',
  salePrice: '',
  msrp: '',
};

// Storage keys keep the project's earlier name so saved searches survive the rename.
const KEY = 'sold-price-analyzer:settings';

export function loadSettings(): Settings {
  try {
    const stored = localStorage.getItem(KEY);
    return stored ? { ...DEFAULT_SETTINGS, ...(JSON.parse(stored) as Partial<Settings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private windows can refuse storage; the app still works for the session.
  }
}
