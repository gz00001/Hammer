import type { SoldSummary } from '../core/summary';
import type { SaleFormat, SaleRecord } from '../core/types';

/** A cell as write-excel-file takes it: a plain value or a value with formatting. */
export type SheetCell =
  | string
  | number
  | null
  | { value: string; fontWeight: 'bold' }
  | { value: Date; type: DateConstructor; format: string };

const FORMAT_LABELS: Record<SaleFormat, string> = {
  auction: 'Auction',
  buyItNow: 'Buy It Now',
  bestOffer: 'Best offer',
  unknown: '',
};

const HEADERS = ['Item number', 'Title', 'Sold price', 'Shipping', 'Currency', 'Sold date', 'Condition', 'Format', 'Quantity', 'Link'];

/** Listing titles are written by strangers; stop a spreadsheet from running one as a formula. */
const defuse = (text: string): string => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

/** Rows for the Sales worksheet. */
export function salesSheet(records: readonly SaleRecord[]): SheetCell[][] {
  const header: SheetCell[] = HEADERS.map((value) => ({ value, fontWeight: 'bold' }));
  const rows = records.map((record): SheetCell[] => {
    const [year, month, day] = record.soldDate.split('-').map(Number) as [number, number, number];
    return [
      record.itemId,
      defuse(record.title),
      record.soldPrice,
      record.shippingPrice,
      record.currency,
      { value: new Date(Date.UTC(year, month - 1, day)), type: Date, format: 'yyyy-mm-dd' },
      record.condition === null ? null : defuse(record.condition),
      FORMAT_LABELS[record.format],
      record.quantity,
      `https://www.ebay.com/itm/${record.itemId}`,
    ];
  });
  return [header, ...rows];
}

/** Rows for the Summary worksheet: a label and a value per line. */
export function summarySheet(summary: SoldSummary): SheetCell[][] {
  const rows: SheetCell[][] = [
    ['Search', summary.query],
    ['Generated', summary.generatedAt],
    ['Currency', summary.currency],
    ['Price counted', summary.priceBasis === 'item' ? 'Item price only' : 'Item price plus shipping'],
    ['Sales counted', summary.sampleSize],
    ['Median', summary.median],
    ['Trimmed mean (10%)', summary.trimmedMean],
    ['Lower quartile', summary.q1],
    ['Upper quartile', summary.q3],
    ['Minimum', summary.min],
    ['Maximum', summary.max],
    ['Outliers left out', summary.outliersExcluded],
    ['First sale', summary.dateRange?.from ?? null],
    ['Last sale', summary.dateRange?.to ?? null],
    ['Trend, % per week', summary.trendPctPerWeek],
  ];
  for (const caveat of summary.caveats) rows.push(['Note', caveat]);
  return rows;
}
