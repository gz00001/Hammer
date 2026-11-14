/**
 * Source adapters. Each one turns some input into normalized SaleRecords, so the
 * store, analytics and UI never need to know where a sale came from.
 */
import type { SaleRecord } from '../core/types';
import { recordsFromCsv, type ImportContext } from './csv';
import { parseSoldListingsPage } from './ebayPage';
import { extractHtmlFromMhtml, isMhtml } from './mhtml';
import { fetchMarketplaceInsightsSales, type MarketplaceInsightsQuery } from './marketplaceInsights';

export interface FetchResult {
  records: SaleRecord[];
  /** A name for the saved search, when the source suggests one. */
  suggestedName: string | null;
  /** Plain-language notes about anything left out. */
  notes: string[];
}

/** The one interface every source adapter implements. */
export interface SalesSource<Input> {
  fetchSales(input: Input, ctx: ImportContext): Promise<FetchResult>;
}

export interface TextFile {
  name: string;
  text: string;
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

function importSavedPage(file: TextFile, ctx: ImportContext, parseHtml?: (html: string) => Document): FetchResult {
  const page = parseSoldListingsPage(file.text, ctx, parseHtml);
  const byReason = new Map<string, number>();
  for (const skip of page.skipped) byReason.set(skip.reason, (byReason.get(skip.reason) ?? 0) + 1);
  const notes = [...byReason].map(([reason, count]) => `Skipped ${plural(count, 'listing')}: ${reason}.`);
  if (page.ignoredAfterDivider > 0) {
    notes.push(`Ignored ${plural(page.ignoredAfterDivider, 'listing')} below eBay's "Results matching fewer words" line.`);
  }
  return { records: page.records, suggestedName: page.queryText, notes };
}

function importCsv(file: TextFile, ctx: ImportContext): FetchResult {
  const result = recordsFromCsv(file.text, ctx);
  return {
    records: result.records,
    suggestedName: file.name.replace(/\.[^.]+$/, '') || null,
    notes: result.skipped.map((skip) => `Skipped line ${skip.line}: ${skip.reason}.`),
  };
}

/** Reads a file the user chose: a saved eBay results page (HTML or single-file MHTML), or CSV. */
export function importFile(file: TextFile, ctx: ImportContext, parseHtml?: (html: string) => Document): FetchResult {
  if (/\.webarchive$/i.test(file.name)) {
    throw new Error('Safari .webarchive files cannot be read. In Safari, choose File > Save As and pick "Page Source" instead.');
  }
  if (/\.mht(ml)?$/i.test(file.name) || isMhtml(file.text)) {
    return importSavedPage({ name: file.name, text: extractHtmlFromMhtml(file.text) }, ctx, parseHtml);
  }
  const looksLikeHtml = /\.(html?|xml)$/i.test(file.name) || /<html|<!doctype html|<li[\s>]/i.test(file.text.slice(0, 20_000));
  const isCsv = /\.(csv|txt)$/i.test(file.name) && !/<html|<!doctype html/i.test(file.text.slice(0, 2000));
  return looksLikeHtml && !isCsv ? importSavedPage(file, ctx, parseHtml) : importCsv(file, ctx);
}

export const fileSource: SalesSource<TextFile> = {
  fetchSales: async (file, ctx) => importFile(file, ctx),
};

export const marketplaceInsightsSource: SalesSource<MarketplaceInsightsQuery> = {
  fetchSales: async (query, ctx) => ({
    records: await fetchMarketplaceInsightsSales(query, ctx),
    suggestedName: query.q,
    notes: [],
  }),
};
