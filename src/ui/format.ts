import { dayNumber } from '../core/trend';

export function formatMoney(value: number, currency: string, digits = 2): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    // An unknown currency code from a hand-made CSV should not break the screen.
    return `${value.toFixed(digits)} ${currency}`;
  }
}

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const formatDay = (day: number): string => shortDate.format(new Date(day * 86_400_000));
export const formatIsoDate = (iso: string): string => longDate.format(new Date(dayNumber(iso) * 86_400_000));

/** Reads a number a user typed. Blank or unreadable text gives null. */
export function readNumber(text: string): number | null {
  const cleaned = text.replace(/[,\s$£€%]/g, '');
  if (cleaned === '') return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;
