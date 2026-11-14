/**
 * Reads sold listings out of an eBay search-results page the user saved.
 *
 * This is the one module that knows eBay's markup. It works on a page the user
 * already loaded and saved; it never fetches anything. When eBay changes its
 * layout this is the only file to fix, and it fails with a message that says
 * what it could not find rather than returning quietly wrong numbers.
 */
import type { SaleFormat, SaleRecord, SaleSource } from '../core/types';
import type { ImportContext } from './csv';
import { parseMoney, parseSoldDate } from './parse';

export class PageParseError extends Error {
  override name = 'PageParseError';
}

export interface PageParseResult {
  records: SaleRecord[];
  /** The search the page was for, when the page says. */
  queryText: string | null;
  /** Which eBay layout the page used. */
  layout: 's-card' | 's-item';
  /** Listings found but left out, and why. */
  skipped: { itemId: string | null; title: string; reason: string }[];
  /** Listings below eBay's "Results matching fewer words" divider, which are looser matches. */
  ignoredAfterDivider: number;
}

const CARD_CLASSES = ['s-card', 's-item'];
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

/** Text of an element with a space between pieces, optionally leaving one subtree out. */
function spacedText(root: Element, exclude?: Element | null): string {
  const parts: string[] = [];
  const walk = (node: Node): void => {
    if (node === exclude) return;
    if (node.nodeType === TEXT_NODE) parts.push(node.textContent ?? '');
    else if (node.nodeType === ELEMENT_NODE) node.childNodes.forEach(walk);
  };
  walk(root);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

const isCard = (li: Element): boolean =>
  CARD_CLASSES.some((name) => li.classList.contains(name)) || li.hasAttribute('data-listingid');

const isFewerWordsDivider = (li: Element): boolean =>
  /REWRITE_START/.test(li.getAttribute('class') ?? '') ||
  (!isCard(li) && /results matching fewer words/i.test(li.textContent ?? ''));

function readItemId(card: Element): string | null {
  const attribute = card.getAttribute('data-listingid');
  if (attribute && /^\d{9,}$/.test(attribute)) return attribute;
  for (const link of card.querySelectorAll('a[href*="/itm/"]')) {
    const match = (link.getAttribute('href') ?? '').match(/\/itm\/(?:[^/?#]+\/)?(\d{9,})/);
    if (match) return match[1]!;
  }
  return null;
}

function readTitle(titleEl: Element | null): string {
  if (!titleEl) return '';
  return spacedText(titleEl)
    .replace(/\s*Opens in a new window or tab\s*$/i, '')
    .replace(/^New listing\s*/i, '')
    .trim();
}

function readShipping(text: string): number | null {
  if (/\bfree\s+(?:shipping|delivery|postage)\b/i.test(text)) return 0;
  const match = text.match(/\+\s*([^+]{1,24}?)\s+(?:shipping|delivery|postage)\b/i);
  return match ? (parseMoney(match[1]!)?.amount ?? null) : null;
}

function readFormat(text: string, struckThrough: boolean): SaleFormat {
  if (struckThrough || /best offer accepted/i.test(text)) return 'bestOffer';
  if (/\b\d+\s+bids?\b/i.test(text)) return 'auction';
  if (/\bor best offer\b/i.test(text)) return 'bestOffer';
  if (/\bbuy it now\b/i.test(text)) return 'buyItNow';
  return 'unknown';
}

const SOLD_DATE = /\bSold\s+((?:[A-Za-z]{3,9}\.?\s+\d{1,2},?\s+\d{4})|(?:\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}))/i;

function readQueryText(doc: Document): string | null {
  const box = doc.querySelector('#gh-ac, input[name="_nkw"]')?.getAttribute('value')?.trim();
  if (box) return box;
  const title = (doc.querySelector('title')?.textContent ?? '')
    .replace(/\|\s*eBay.*$/i, '')
    .replace(/\s+for sale\s*$/i, '')
    .trim();
  return title || null;
}

const browserParse = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

/**
 * @param parseHtml How to turn HTML into a Document. Defaults to the browser's
 *   DOMParser; Node callers pass one from a DOM library.
 */
export function parseSoldListingsPage(
  html: string,
  ctx: ImportContext & { source?: SaleSource },
  parseHtml: (html: string) => Document = browserParse,
): PageParseResult {
  const doc = parseHtml(html);
  const records: SaleRecord[] = [];
  const skipped: PageParseResult['skipped'] = [];
  const seen = new Set<string>();
  let listings = 0;
  let withSoldDate = 0;
  let ignoredAfterDivider = 0;
  let afterDivider = false;
  let layout: PageParseResult['layout'] | null = null;

  for (const li of doc.querySelectorAll('li')) {
    if (isFewerWordsDivider(li)) {
      afterDivider = true;
      continue;
    }
    if (!isCard(li)) continue;

    const titleEl = li.querySelector('.s-card__title, .s-item__title');
    const title = readTitle(titleEl);
    const itemId = readItemId(li);
    // eBay's first card is a "Shop on eBay" placeholder with no real item number.
    if (!itemId || /^shop on ebay$/i.test(title)) continue;

    layout ??= li.classList.contains('s-item') ? 's-item' : 's-card';
    if (afterDivider) {
      ignoredAfterDivider++;
      continue;
    }
    listings++;
    if (seen.has(itemId)) continue;
    seen.add(itemId);

    const details = spacedText(li, titleEl);
    const soldDate = parseSoldDate(details.match(SOLD_DATE)?.[1] ?? '');
    if (soldDate) withSoldDate++;

    const priceEls = [...li.querySelectorAll('.s-card__price, .s-item__price')];
    const priceEl = priceEls.length === 1 ? priceEls[0]! : null;
    const price = priceEl ? parseMoney(spacedText(priceEl)) : null;

    if (!price) {
      skipped.push({ itemId, title, reason: 'no single sold price (a price range or no price)' });
      continue;
    }
    if (!soldDate) {
      skipped.push({ itemId, title, reason: 'no sold date I could read' });
      continue;
    }

    const struckThrough =
      /strikethrough/i.test(priceEl!.getAttribute('class') ?? '') ||
      priceEl!.querySelector('[class*="strikethrough" i], [class*="STRIKETHROUGH"], s, del') !== null;
    const conditionEl = li.querySelector('.s-card__subtitle, .s-item__subtitle .SECONDARY_INFO, .SECONDARY_INFO');
    const condition = conditionEl ? spacedText(conditionEl).split(/[·|]/)[0]!.trim() : '';

    records.push({
      itemId,
      title,
      soldPrice: price.amount,
      shippingPrice: readShipping(details),
      currency: price.currency ?? ctx.defaultCurrency ?? 'USD',
      soldDate,
      condition: condition || null,
      format: readFormat(details, struckThrough),
      quantity: 1,
      categoryId: null,
      queryId: ctx.queryId,
      source: ctx.source ?? 'import',
      capturedAt: ctx.capturedAt,
    });
  }

  if (layout === null) {
    throw new PageParseError(
      'This does not look like an eBay search results page: I found no listings in it. ' +
        'Save the results page itself (search, tick "Sold items", then save the page as HTML).',
    );
  }
  if (listings > 0 && withSoldDate === 0) {
    throw new PageParseError(
      `I found ${listings} listings on this page but none of them has a sold date. ` +
        'Either these are active listings (tick "Sold items" on eBay and save again), ' +
        'the page is not from an English-language eBay site, or eBay has changed its layout.',
    );
  }
  if (records.length === 0) {
    const reasons = [...new Set(skipped.map((s) => s.reason))].join('; ');
    throw new PageParseError(
      `I found ${listings} listings on this page but could not read any of them (${reasons}). ` +
        'eBay may have changed its layout.',
    );
  }

  return { records, queryText: readQueryText(doc), layout, skipped, ignoredAfterDivider };
}
