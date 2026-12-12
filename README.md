# Hammer

**What did it actually sell for?** Hammer turns sold listings into the median price, the spread, the trend and your profit.

> An independent project. It is not affiliated with, endorsed by or sponsored by
> eBay Inc. "eBay" is a trademark of eBay Inc. and is used here only to say which
> site's sold listings the tool reads.

A small web tool that turns eBay sold listings into a price you can defend: the
median, the middle-50% range, a trend, and a profit and break-even estimate.

It is a fresh TypeScript rebuild of the idea behind
[ebayMarketAnalyzer](https://github.com/driscoll42/ebayMarketAnalyzer). It shares
no code with that project. The design is in [`docs/design.md`](docs/design.md).

![The analyzer showing made-up sample data](docs/screenshot.png)

*The screenshot shows the built-in sample data, which is made up.*

## What it does and does not do

- **You bring the data.** You save an eBay sold-listings page yourself, or supply
  a CSV, and import the file. The tool never contacts eBay: no scraping, no
  background fetching, no CAPTCHA handling.
- **Your data stays local.** Sales are kept in your browser (IndexedDB) and leave
  it only when you export them.
- **It says when not to trust it.** Below a minimum number of sales (10 by
  default) it shows a thin-data notice in place of the median. Outliers are
  flagged, dimmed on the chart, and left out of the numbers unless you include
  them. The count sits next to every figure.

## Status

| Design-doc milestone | State |
| --- | --- |
| 1. Terms check | Done against eBay's own User Agreement (effective June 28, 2026). See [`docs/terms-check.md`](docs/terms-check.md). Importing a page you saved yourself reads as allowed for personal use. The extension would need eBay's permission. The final sign-off is the owner's. |
| 2. Parser and analytics core | Built and tested. The statistics are checked against hand-worked values. **The page parser has only been run on synthetic fixtures, not a real eBay page.** |
| 3. Web UI | Built, with browser tests in `e2e/` covering import, the numbers, profit, exports, reload, keyboard use of the chart and phone width. |
| 4. Capture extension | Not built. It would need eBay's prior express permission under the User Agreement. File import covers the same ground manually. |
| 5. Integration hook | Built: a summary JSON from the app or the command line. |
| 6. Optional adapters | CSV import is built. The Marketplace Insights adapter is written but has never called the live API and is not in the UI. |

The first thing to do with this is import one real saved page and see whether
the parser reads it. [`tests/fixtures/README.md`](tests/fixtures/README.md) says how.

## Run it

Needs Node 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints. Click **Try it with sample data** to see it
working before you import anything.

Other commands:

```bash
npm test
```

```bash
npm run test:e2e
```

The second runs the app in a real browser (Chromium through Playwright). The
first time, install the browser with `npx playwright install chromium`.

```bash
npm run build
```

## Get sold listings into it

1. Search for your item on eBay and tick **Sold items** in the filters.
2. Save the results page with Ctrl+S or Cmd+S. "Webpage, HTML only",
   "Webpage, Complete" and Chrome's "Webpage, Single File" (.mhtml) all work.
   In Safari, choose "Page Source"; Safari's .webarchive format cannot be read.
3. Drop the saved file on the app window, or click **Import new search**.

If the search has several pages of results, save each one and use **Add pages**
to put them in the same search. An item is only ever counted once per search.

eBay shows roughly the last 90 days of sold listings, so that is the window you
get.

### CSV instead

Any CSV with **title**, **price** and **date** columns works. Optional columns:
item number, shipping, currency, condition, format, quantity, category. Header
names are matched loosely ("Sold For", "Date Sold" and "Item Number" are fine).
Dates can be `2026-10-12`, `Oct 12, 2026`, `12 Oct 2026` or US-style
`10/12/2026`. Rows that cannot be read are skipped and listed with the reason.

## Things worth knowing about the numbers

- **Best-offer sales overstate the price.** When a listing sells to a best
  offer, eBay's results page shows the asking price, not the lower price that was
  accepted. The tool marks those sales and counts them in a note. Use the
  **Sale type** filter to look at auctions or Buy It Now alone.
- **Clean up the comps.** Every row of the sales table has an **Exclude** button
  for a sale that isn't a fair comparison (box only, wrong model). Excluded
  sales stay listed, struck through, with **Restore**, and the choice is kept
  per search.
- **Recent sales only.** **Sold within** keeps the most recent 30, 60 or 90
  days, counted back from the newest sale in the search, so an older saved
  page still works.
- **By condition.** When a search mixes conditions, a small table gives the
  median and count for new, open box, refurbished, used and for-parts sales.
  Groups below the minimum sample are marked "few".
- **Median first.** Resale prices skew high, so the headline is the median. The
  10% trimmed mean sits under it.
- **Outliers** are prices with a modified z-score above 3.5 (median and MAD
  based). One click includes or excludes them.
- **Trend** is a Theil-Sen line, which one odd sale cannot tilt, shown as percent
  per week. It is withheld when there are too few sales or they span under a week.
  Least squares, a curve and a 7-day average are available as alternatives.
- **Profit** is `P × (1 − fee% − other%) − per-order fee − shipping − cost`. Every
  input is yours to set. The fee fields start at 13.6% and $0.40, the commonly
  reported eBay US figures for most categories; check eBay's fee page for yours.
- **Reading the chart without a mouse.** Tab to the chart, then use the arrow
  keys to step through sales in date order (Page Up and Page Down jump ten,
  Home and End go to the first and last, Escape closes the details). Every sale
  is also in the sales table under the chart.
- **Mixed currencies.** Prices are shown in the currency most of the sales are
  in. Sales in another currency are left out, and counted in a note, until you
  type an exchange rate. The tool does not fetch rates.

## Summary JSON for other tools

The **Summary JSON** button, or the command line, gives the median, range, count,
caveats, a by-condition breakdown and the most recent comps, so a valuation can
cite real sales:

```bash
npm run summarize -- path/to/saved-page.html
```

Options: `--min-sample N`, `--currency CODE`, `--comps N`, `--include-outliers`.
Several files can be given and are pooled. Notes about skipped listings go to
stderr, the JSON to stdout. The shape is `SoldSummary` in
[`src/core/summary.ts`](src/core/summary.ts). A `thin: true` summary should be
passed on with its caveats, not treated as a firm price.

## How the code is laid out

Data flows one way: a source adapter produces `SaleRecord`s, the store keeps
them, the analytics read them. The UI never touches eBay markup.

| Path | What is there |
| --- | --- |
| `src/core/` | `SaleRecord`, statistics, outliers, trend fits, profit, filters, the analysis pipeline and the summary. No browser or eBay knowledge. |
| `src/sources/` | Adapters: `ebayPage.ts` (the only file that knows eBay's HTML), `mhtml.ts` (unwraps single-file saves), `csv.ts`, `marketplaceInsights.ts`, and `index.ts` with the shared `SalesSource` interface. |
| `src/store/` | IndexedDB storage for saved searches and sales. |
| `src/export/` | CSV, Excel, PNG and JSON downloads. |
| `src/ui/` | The React screen and the SVG chart. |
| `cli/` | The `summarize` command. |
| `tests/fixtures/` | Synthetic result pages for the parser tests. |
| `e2e/` | Browser tests of the built app. |
| `docs/` | The design doc, the terms check and the research notes with sources. |

When eBay changes its page layout, `src/sources/ebayPage.ts` is the one file to
fix. It fails with a message saying what it could not find instead of returning
quietly wrong numbers.

## Not decided yet

- **Licence.** None has been chosen, so by default nobody else may reuse this code.
- **Real eBay content stays out of the repo.** Saved pages, exported sales and listing screenshots are content belonging to eBay and its sellers. Keep them in `captures/`, which git ignores. See [`docs/terms-check.md`](docs/terms-check.md).
- The open questions at the end of the design doc.
