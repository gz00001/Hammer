import type { SaleFormat, SaleRecord } from './types';

export type ConditionGroup = 'new' | 'openBox' | 'refurbished' | 'used' | 'parts' | 'unknown';

/** Display names, in the order resale value usually runs, highest first. */
export const CONDITION_LABELS: Record<ConditionGroup, string> = {
  new: 'New',
  openBox: 'Open box',
  refurbished: 'Refurbished',
  used: 'Used',
  parts: 'For parts',
  unknown: 'Condition not given',
};

export const CONDITION_ORDER = Object.keys(CONDITION_LABELS) as ConditionGroup[];

/** Buckets eBay's many condition wordings into the few groups a reseller filters by. */
export function conditionGroup(condition: string | null): ConditionGroup {
  const text = (condition ?? '').toLowerCase();
  if (text.includes('parts')) return 'parts';
  if (text.includes('refurbished')) return 'refurbished';
  if (text.includes('open box') || /new\s*\(?other/.test(text)) return 'openBox';
  if (text.includes('pre-owned') || text.includes('preowned') || /\bused\b/.test(text)) return 'used';
  if (/\bnew\b/.test(text)) return 'new';
  return 'unknown';
}

export interface Filters {
  /** Bounds on the displayed price, inclusive. Null means no bound. */
  minPrice: number | null;
  maxPrice: number | null;
  /** Lowercase words or phrases; a title containing any of them is dropped. */
  excludeKeywords: string[];
  /** Lowercase words or phrases; a title must contain all of them. */
  includeKeywords: string[];
  condition: ConditionGroup | 'any';
  format: SaleFormat | 'any';
  /**
   * Keep only sales from the most recent this-many days, counted back from the
   * newest sale in the search (not from today, so older saved pages still work).
   */
  recentDays: number | null;
}

export const NO_FILTERS: Filters = {
  minPrice: null,
  maxPrice: null,
  excludeKeywords: [],
  includeKeywords: [],
  condition: 'any',
  format: 'any',
  recentDays: null,
};

/** Turns the comma-separated text a user types into a keyword list. */
export function parseKeywords(text: string): string[] {
  return text
    .split(',')
    .map((keyword) => keyword.trim().toLowerCase())
    .filter((keyword) => keyword.length > 0);
}

/**
 * True when the keyword appears in the title as whole words, so that excluding
 * "box" does not throw out every Xbox.
 */
function titleHasKeyword(title: string, keyword: string): boolean {
  const lower = title.toLowerCase();
  let from = 0;
  for (;;) {
    const at = lower.indexOf(keyword, from);
    if (at === -1) return false;
    const before = lower[at - 1];
    const after = lower[at + keyword.length];
    const isWordChar = (ch: string | undefined): boolean => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
    if (!isWordChar(before) && !isWordChar(after)) return true;
    from = at + 1;
  }
}

/** `price` is the price as displayed (after currency conversion and price basis). */
export function matchesFilters(record: SaleRecord, price: number, filters: Filters): boolean {
  if (filters.minPrice !== null && price < filters.minPrice) return false;
  if (filters.maxPrice !== null && price > filters.maxPrice) return false;
  if (filters.excludeKeywords.some((keyword) => titleHasKeyword(record.title, keyword))) return false;
  if (!filters.includeKeywords.every((keyword) => titleHasKeyword(record.title, keyword))) return false;
  if (filters.condition !== 'any' && conditionGroup(record.condition) !== filters.condition) return false;
  if (filters.format !== 'any' && record.format !== filters.format) return false;
  return true;
}
