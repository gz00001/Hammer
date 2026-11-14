import type { SaleFormat, SaleRecord } from '../core/types';
import { parseMoney, parseSoldDate } from './parse';

/** Splits CSV text into rows of cells, following RFC 4180 quoting. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^﻿/, '');

  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const COLUMNS = [
  'itemId', 'title', 'soldPrice', 'shippingPrice', 'currency', 'soldDate',
  'condition', 'format', 'quantity', 'categoryId', 'source', 'capturedAt',
] as const;

/** Listing titles are written by strangers; stop a spreadsheet from running one as a formula. */
function defuse(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function escapeCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Writes records as CSV that `recordsFromCsv` reads back. */
export function toCsv(records: readonly SaleRecord[]): string {
  const lines = [COLUMNS.join(',')];
  for (const record of records) {
    const cells = COLUMNS.map((column) => {
      const value = record[column];
      if (value === null) return '';
      return typeof value === 'string' ? defuse(value) : String(value);
    });
    lines.push(cells.map(escapeCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** Header spellings accepted for each field, compared with case and punctuation removed. */
const HEADER_ALIASES: Record<string, string[]> = {
  itemId: ['itemid', 'itemnumber', 'item', 'id', 'ebayitemnumber'],
  title: ['title', 'name', 'itemtitle', 'listingtitle'],
  soldPrice: ['soldprice', 'price', 'soldfor', 'saleprice', 'itemprice'],
  shippingPrice: ['shippingprice', 'shipping', 'shippingcost', 'postage'],
  currency: ['currency'],
  soldDate: ['solddate', 'date', 'datesold', 'enddate', 'saledate'],
  condition: ['condition'],
  format: ['format', 'type', 'listingtype', 'saletype'],
  quantity: ['quantity', 'qty', 'quantitysold'],
  categoryId: ['categoryid', 'category'],
};

function parseFormat(text: string): SaleFormat {
  const t = text.toLowerCase().replace(/[^a-z]/g, '');
  if (t.includes('auction') || t.includes('bid')) return 'auction';
  if (t.includes('offer')) return 'bestOffer';
  if (t.includes('buyitnow') || t.includes('fixed') || t === 'bin') return 'buyItNow';
  return 'unknown';
}

/** Small stable hash (FNV-1a) for rows that carry no item number. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface ImportContext {
  queryId: string;
  capturedAt: string;
  /** Used when neither a currency column nor the price text names one. */
  defaultCurrency?: string;
}

export interface CsvImportResult {
  records: SaleRecord[];
  /** Rows left out, with the 1-based line in the file and why. */
  skipped: { line: number; reason: string }[];
}

/**
 * Reads sales from CSV. Needs title, price and date columns; everything else is
 * optional. Throws when a required column is missing.
 */
export function recordsFromCsv(text: string, ctx: ImportContext): CsvImportResult {
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header) throw new Error('The CSV file is empty.');

  const normalized = header.map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const columnOf: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    columnOf[field] = normalized.findIndex((h) => aliases.includes(h));
  }
  for (const [field, label] of [['title', 'title'], ['soldPrice', 'price'], ['soldDate', 'date']] as const) {
    if (columnOf[field] === -1) {
      throw new Error(`The CSV file has no ${label} column. Found columns: ${header.join(', ')}.`);
    }
  }

  const records: SaleRecord[] = [];
  const skipped: CsvImportResult['skipped'] = [];

  rows.slice(1).forEach((row, index) => {
    const line = index + 2;
    const cell = (field: string): string => {
      const text = (row[columnOf[field]!] ?? '').trim();
      // Undo the formula guard that toCsv adds.
      return /^'[=+\-@]/.test(text) ? text.slice(1) : text;
    };

    const priceText = cell('soldPrice');
    const price = parseMoney(priceText);
    if (!price) return void skipped.push({ line, reason: `price "${priceText}" is not a number` });

    const dateText = cell('soldDate');
    const soldDate = parseSoldDate(dateText);
    if (!soldDate) return void skipped.push({ line, reason: `date "${dateText}" is not a date I can read` });

    const title = cell('title');
    const shippingText = cell('shippingPrice');
    const shipping = /free/i.test(shippingText) ? 0 : (parseMoney(shippingText)?.amount ?? null);
    const quantity = Number.parseInt(cell('quantity'), 10);

    records.push({
      itemId: cell('itemId') || `csv-${hash(`${line}|${title}|${soldDate}|${price.amount}`)}`,
      title,
      soldPrice: price.amount,
      shippingPrice: shipping,
      currency: cell('currency').toUpperCase() || price.currency || ctx.defaultCurrency || 'USD',
      soldDate,
      condition: cell('condition') || null,
      format: parseFormat(cell('format')),
      quantity: quantity > 0 ? quantity : 1,
      categoryId: cell('categoryId') || null,
      queryId: ctx.queryId,
      source: 'import',
      capturedAt: ctx.capturedAt,
    });
  });

  return { records, skipped };
}
