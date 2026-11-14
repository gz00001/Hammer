export interface Money {
  amount: number;
  /** ISO code when the text names or implies one, otherwise null. */
  currency: string | null;
}

const CURRENCY_MARKERS: [RegExp, string][] = [
  [/\bC\s*\$/i, 'CAD'],
  [/\bAU\s*\$/i, 'AUD'],
  [/\bUS\s*\$/i, 'USD'],
  [/£|\bGBP\b/i, 'GBP'],
  [/€|\bEUR\b/i, 'EUR'],
  [/\bCAD\b/i, 'CAD'],
  [/\bAUD\b/i, 'AUD'],
  [/\$|\bUSD\b/i, 'USD'],
];

/**
 * Reads one price such as "$1,234.56", "C $55.00" or "EUR 1.234,56".
 * Returns null for a range ("$10.00 to $20.00") or text with no number,
 * because guessing a sold price is worse than skipping the listing.
 */
export function parseMoney(text: string): Money | null {
  const numbers = text.match(/\d[\d.,]*/g);
  if (!numbers || numbers.length !== 1) return null;
  let digits = numbers[0].replace(/[.,]+$/, '');

  // A final separator followed by one or two digits is the decimal point;
  // every other separator groups thousands.
  const decimal = digits.match(/[.,](\d{1,2})$/);
  let fraction = '';
  if (decimal) {
    fraction = decimal[1]!;
    digits = digits.slice(0, -decimal[0].length);
  }
  const amount = Number(`${digits.replace(/[.,]/g, '')}.${fraction || '0'}`);
  if (!Number.isFinite(amount)) return null;

  const currency = CURRENCY_MARKERS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
  return { amount, currency };
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!real) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * Reads the day a listing sold from text such as "Sold  Oct 12, 2026",
 * "Sold 12 Oct 2026", an ISO date, or a US-style 10/12/2026.
 * Returns null when it cannot be sure. Month names are English only.
 */
export function parseSoldDate(text: string): string | null {
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})(?:\b|T)/);
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const monthFirst = text.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (monthFirst) {
    const month = MONTHS[monthFirst[1]!.slice(0, 3).toLowerCase()];
    if (month) return isoDate(Number(monthFirst[3]), month, Number(monthFirst[2]));
  }

  const dayFirst = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/);
  if (dayFirst) {
    const month = MONTHS[dayFirst[2]!.slice(0, 3).toLowerCase()];
    if (month) return isoDate(Number(dayFirst[3]), month, Number(dayFirst[1]));
  }

  const slashed = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (slashed) return isoDate(Number(slashed[3]), Number(slashed[1]), Number(slashed[2]));

  return null;
}
