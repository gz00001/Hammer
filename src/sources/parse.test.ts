import { describe, expect, it } from 'vitest';
import { parseMoney, parseSoldDate } from './parse';

describe('parseMoney', () => {
  it.each([
    ['$412.00', { amount: 412, currency: 'USD' }],
    ['$1,234.56', { amount: 1234.56, currency: 'USD' }],
    ['US $89.99', { amount: 89.99, currency: 'USD' }],
    ['C $55.00', { amount: 55, currency: 'CAD' }],
    ['AU $1,050.00', { amount: 1050, currency: 'AUD' }],
    ['£249.99', { amount: 249.99, currency: 'GBP' }],
    ['EUR 1.234,56', { amount: 1234.56, currency: 'EUR' }],
    ['412,00 €', { amount: 412, currency: 'EUR' }],
    ['$1,234', { amount: 1234, currency: 'USD' }],
    ['349.5', { amount: 349.5, currency: null }],
  ])('reads %s', (text, expected) => {
    expect(parseMoney(text)).toEqual(expected);
  });

  it('refuses a price range, which has no single sold price', () => {
    expect(parseMoney('$10.00 to $20.00')).toBeNull();
  });
  it('refuses text with no number', () => {
    expect(parseMoney('Free')).toBeNull();
  });
});

describe('parseSoldDate', () => {
  it.each([
    ['Sold  Oct 12, 2026', '2026-10-12'],
    ['Sold 3 Sept 2026', '2026-09-03'],
    ['Sold 12 Oct 2026', '2026-10-12'],
    ['October 5, 2026', '2026-10-05'],
    ['2026-10-12', '2026-10-12'],
    ['2026-10-12T18:22:05.000Z', '2026-10-12'],
    ['10/12/2026', '2026-10-12'],
  ])('reads %s', (text, expected) => {
    expect(parseSoldDate(text)).toBe(expected);
  });

  it('refuses a date that does not exist', () => {
    expect(parseSoldDate('Feb 30, 2026')).toBeNull();
  });
  it('refuses text in a language it does not know rather than guessing', () => {
    expect(parseSoldDate('Verkauft 12. Okt. 2026')).toBeNull();
  });
});
