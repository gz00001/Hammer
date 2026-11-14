# Design Doc: eBay Sold-Price Analyzer (rebuild of ebayMarketAnalyzer)

Nov 14, 2026 · @Grayson Ziel

## Summary

We rebuild the idea behind ebayMarketAnalyzer as a small TypeScript web tool that turns eBay sold-listing data into price statistics, trend charts and a profit estimate. Because eBay now restricts sold-price data, the tool takes its data through user-assisted capture first, with an official-API adapter ready if eBay ever grants access.

- **What it is:** a new tool inspired by the Python project, not a fork. The original lists no license, so we reuse its ideas and none of its code.
- **Who it is for:** Grayson and any reseller who wants fast sold comps.
- **Recommended approach:** a data-source interface with three adapters: user-assisted page capture (ships first), Marketplace Insights API (only if approved), and CSV import.
- **Status:** design draft, nothing built. Every factual claim carries a verification label in the Sources section.

## Background

[ebayMarketAnalyzer](https://github.com/driscoll42/ebayMarketAnalyzer) is a Python tool that compiles pricing statistics for eBay sold items, and its last push was in December 2022. It stopped being practical because eBay added CAPTCHAs and the author declined to evade them.

- **What it does:** average and median price, a scatter plot of sold prices by date with a median line and optional trendline, optional MSRP and scalper break-even lines, a cumulative profit plot with configurable tax and fee rates, and filters for category, price range and keywords.
- **How it got data:** it originally scraped eBay directly. The current workflow is manual: save the search results page source as an XML file, then run a script that parses it. It never used an official eBay API.
- **Outputs:** an Excel file of sold listings and saved plot images.
- **Known limits:** eBay exposes about 90 days of sold data, automated scraping is slow with seller feedback enabled (one example went from about 8 seconds to about 40 minutes), and some documented features are marked TO DO.
- **Maintenance:** the README does not say the project is unmaintained, but the last release is 0.5.0 and the linked articles date from 2020 to 2021. Treat it as abandoned.
- **License:** none listed on GitHub, so we do not copy code.

## Data access reality

The only official eBay source of sold-price data is the Marketplace Insights API, and it is limited to developers eBay approves. Everything else is either gone, unconfirmed or scraping.

| Source | Sold data? | Access today | Label |
| --- | --- | --- | --- |
| [Marketplace Insights API](https://developer.ebay.com/api-docs/buy/marketplace-insights/resources/item_sales/methods/search) | Yes, sales history for the last 90 days, up to 10,000 items per search | Limited Release, available only to select developers approved by eBay | Verified |
| [Finding API findCompletedItems](https://developer.ebay.com/DevZone/finding/CallRef/findCompletedItems.html) | Was, until deprecated | Deprecated October 15, 2020; eBay Developer Support says the whole Finding API was due to be decommissioned February 5, 2025 | Fact-checked |
| [Browse API](https://developer.ebay.com/api-docs/buy/browse/static/overview.html) | Not confirmed; named by eBay as the Finding API replacement for active listings | Public | Unverified / Uncertain |
| Scraping search result pages | Yes, what the original tool did | CAPTCHAs block automation; original author refuses to evade them | Verified |
| Terapeak in Seller Hub | Yes, per the original README | The README calls it free and official; I did not confirm current availability or export options | Unverified / Uncertain |

One eBay community volunteer (not eBay staff) says eBay does not support data mining to build historical pricing. Treat that as an unconfirmed opinion. Whether user-initiated capture of pages a seller is already viewing fits eBay's user agreement is a legal question I have not answered (Unverified / Uncertain), and it is the main open risk in this design.

## Goals, non-goals and anti-goals

The tool succeeds if a reseller can go from "what did these sell for?" to a defensible price and profit number in under a minute, without breaking eBay's rules.

**Goals**

- Median, trimmed mean and spread for any sold-item search, with outliers handled visibly.
- A sold-price-over-time chart with a trendline and a rolling median.
- A profit estimate with fee, shipping and cost inputs the user controls.
- Export to CSV and Excel, matching what the original offered.
- A data-source interface so the capture method can change without touching the analytics.

**Non-goals**

- Real-time monitoring or alerts.
- Seller feedback and multi-quantity history crawling (the slowest part of the original).
- Anything beyond the roughly 90 days of sold data eBay exposes.
- Mobile apps.

**Anti-goals** (a failure even if the code works)

- Defeating CAPTCHAs, rotating proxies or running a background crawler against eBay.
- Inflating views or watchers, or touching any listing the user does not own.
- Shipping medians built from too few sales without saying so.

## Users and use cases

The primary user is a reseller pricing an item before listing it.

- **Price check:** search an item, see the median sold price, the middle 50 percent range and how many sales back it.
- **Valuation input:** sold comps become the grounding data behind an AI valuation, so the estimate cites real sales instead of a guess.
- **Flip or keep:** enter purchase cost, shipping and fee rate, then see profit and break-even sale price.
- **Trend check:** see whether a category is rising or falling over the last 90 days before buying stock.
- **Hardware launches:** keep the original's MSRP line and scalper break-even view for items like GPUs and consoles.

## Approaches considered

I recommend option B as the first data source, hidden behind an interface so option A can be added later. Grayson has not chosen yet, so this is my pick, not a decision.

| Option | How it gets sold data | Strength | Weakness | Verdict |
| --- | --- | --- | --- | --- |
| A. Marketplace Insights API | Official REST call to item\_sales/search | Clean, legal, structured, 90 days | Needs eBay approval; small projects have struggled to get it | Build the adapter, use only if approved |
| B. User-assisted capture | A browser extension or bookmarklet reads the sold-listings page the user is already viewing and sends it to the tool | Works today, no CAPTCHA fight, one search at a time | Manual per search; legal fit unconfirmed | Recommended first |
| C. Automated scraping | A crawler with proxies and delays | Fully hands-off | CAPTCHAs, account and terms risk, the original author's own reason to stop | Rejected |
| D. Browse API plus inference | Track active listings and guess what ended as sold | Official access | Cannot tell sold from withdrawn; weak data | Rejected as a sold source, maybe useful for asking prices |
| E. Import files | The user uploads a CSV or XML they exported or saved | Zero eBay interaction by the tool | Same manual step as B, less smooth | Build as a fallback |

Why B over E alone: the original's manual XML flow proved the parsing works, and capture removes the save-and-run steps that made it clumsy. Why not C: it is the path the original author abandoned, and it fails the anti-goals above.

## Architecture and data model

Data flows one way: a source adapter produces normalized sale records, the store keeps them, and the analytics layer reads them. The UI never touches an adapter directly.

1. **Source adapters** implement one interface, `fetchSales(query) -> SaleRecord[]`. Adapters: page capture, Marketplace Insights, CSV or XML import.
2. **Parser and normalizer** turns raw page or API output into `SaleRecord`, converts currency to one display currency, and drops duplicates by item number.
3. **Store** keeps records locally first (IndexedDB in the browser), so no eBay data leaves the user's machine unless they choose to export it.
4. **Analytics** computes statistics, the trend and the profit model from stored records.
5. **UI** is a dark, single-page web app with the chart, a stats panel and an export button.

My calls (not agreed with Grayson): TypeScript throughout, Vite for the web app, and a Manifest V3 extension for the capture adapter. The builder may change these to fit the host project's stack.

**SaleRecord**

| Field | Type | Note |
| --- | --- | --- |
| itemId | string | eBay item number, the dedupe key |
| title | string | Used for brand and model extraction and keyword filters |
| soldPrice | number | Item price only |
| shippingPrice | number or null | Buyer-paid shipping when shown |
| currency | string | ISO code, converted at display time |
| soldDate | date | End date of the sale |
| condition | string or null | New, used, for parts |
| format | enum | Auction, buy it now, best offer |
| quantity | integer | Sold units in the listing, defaults to 1 |
| categoryId | string or null | Optional filter |
| queryId | string | Links the record to the search that found it |
| source | enum | capture, api, import |
| capturedAt | datetime | When the tool stored it |

## Features and analytics

The core output is one number the user can trust, plus enough context to see when they should not.

- **Statistics:** count, median, 10 percent trimmed mean, interquartile range, minimum and maximum. The median is the headline because resale prices skew high.
- **Outliers:** flag points far from the median using the median absolute deviation, show them dimmed on the chart, and let the user include or exclude them with one click.
- **Low-sample warning:** below a minimum sale count (suggested 10, builder to tune) the tool says the estimate is thin instead of showing a confident number.
- **Trend:** a rolling 7-day median line and a robust trendline (Theil-Sen suggested over least squares, because it resists outliers). The original offered linear, polynomial and rolling average, and we keep all three as options.
- **Filters:** price range, exclusion keywords, description keywords, condition, format.
- **Profit model**, with every input user-set and no fee rate hardcoded, since eBay's fees change:

```latex
profit = P \cdot (1 - f - t) - F - S - C
```

Here P is the sale price, f the eBay fee rate, t the sales-tax or other percentage cost, F any fixed per-order fee, S shipping paid by the seller and C the purchase cost. Break-even price is the P that makes profit zero.

- **Export:** CSV and Excel of the records, plus the chart as a PNG.

## UX sketch

One screen: search and filters on the left, the chart and stats on the right. The look is a calm dark theme with a single accent color, no sci-fi styling.

```
+--------------------------+--------------------------------------------+
| Search: [ RTX 3080     ] |  Median sold: $412    IQR: $385 - $440     |
| Exclude: [ box, parts  ] |  Sales: 143 (90 days)    Trend: -1.8% / wk |
| Price:  [ 150 ] - [ 900] |                                            |
| Condition: [ Any v ]     |   $  .  .   .:.  . .                       |
| Source: [ Capture v ]    |  440 .:. ::.:.:  :.:.  ---- median ----    |
|                          |  385    . .  . .:.   .   .  .             |
| Profit                   |      Aug        Sep        Oct             |
|  Cost [ 300 ]            |   (dots = sales, dimmed = outliers)        |
|  Fee  [ 13.0 %]          |                                            |
|  Ship [ 12 ]             |  [ Export CSV ] [ Export Excel ] [ PNG ]   |
| Break-even: $351         |                                            |
+--------------------------+--------------------------------------------+
```

The numbers in the sketch are placeholders to show layout. Capture flow: the user runs their search on eBay, clicks the extension button, and the tool opens with that search's records already loaded. If fewer than the minimum sample size arrive, the stats panel shows a thin-data notice in place of the median.

## Risks, compliance and mitigations

The largest risk is that eBay's terms do not permit even user-initiated capture. I am not a lawyer and have not read the current user agreement closely, so this needs a real check before any public release.

| Risk | Impact | Mitigation |
| --- | --- | --- |
| eBay terms disallow page capture or data reuse | High: could block a public release | Read the user agreement and API license first; keep data local; apply for Marketplace Insights access in parallel; keep the tool private until cleared |
| Page layout changes break the parser | Medium | Isolate parsing in one module with saved fixture pages and tests; fail loudly with a clear message |
| CAPTCHAs or rate limits on the user's own browsing | Low | Capture only the page the user already loaded; never fetch in the background |
| Small or biased samples mislead the user | Medium | Minimum sample warning, visible outliers, show the count next to every number |
| Fee assumptions go stale | Low | All rates are user inputs with no hardcoded defaults beyond an editable starting value |
| Marketplace Insights access never granted | Medium | The design does not depend on it; adapter stays optional |

## Milestones and what is left to the builder

Build in this order, with a gate after each step. No dates are set because they depend on how much time Grayson has.

1. **Terms check.** Read eBay's user agreement and API license; decide whether capture is allowed. Gate: a written yes or no.
2. **Parser and analytics core.** Parse saved sold-listings pages into `SaleRecord`, then compute statistics and the profit model, all with tests on saved fixture pages. Gate: statistics match a hand-checked sample.
3. **Web UI.** The single screen with chart, stats, filters and export. Gate: a real search produces a readable chart.
4. **Capture adapter.** The browser extension feeding the UI. Gate: one click from an eBay search to loaded records.
5. **Integration hook.** Expose the summary (median, range, count) as JSON so other tools can use it as grounding for valuations. Gate: a valuation cites the sold comps.
6. **Optional adapters.** Marketplace Insights if approved; CSV import.

**Left to the builder:** exact chart library, outlier threshold and minimum sample size, currency conversion source, storage details, extension packaging, and test layout.

## Open questions for Grayson

- [ ] Is this a standalone tool, a feature inside a larger app, or both?
- [ ] Is it for private use only, or do you plan to release it publicly (this decides how much the terms check matters)?
- [ ] Are you willing to apply for Marketplace Insights access, and do you already have an eBay developer account?
- [ ] Is TypeScript acceptable, so the analytics module can be shared?
- [ ] Do you want the hardware-launch features (MSRP line, scalper break-even), or only general resale?
- [ ] Is a browser extension acceptable for capture, or do you prefer a bookmarklet or file upload?

## Sources and verification status

Checked on 2026-11-14. I read these through web search results and one page fetch, and did not open every page in full, so treat the labels accordingly.

| Claim | Source | Label |
| --- | --- | --- |
| Original tool's features, data method, limits and maintenance signs | [ebayMarketAnalyzer README](https://github.com/driscoll42/ebayMarketAnalyzer) (fetched) | Verified |
| Repo last pushed December 2022, no license listed | GitHub search results via the gh CLI | Verified |
| Marketplace Insights: 90 days of sales, up to 10,000 items, Limited Release | [eBay API reference](https://developer.ebay.com/api-docs/buy/marketplace-insights/resources/item_sales/methods/search) and [overview](https://www.developer.ebay.com/api-docs/buy/marketplace-insights/overview.html) (search results) | Verified |
| findCompletedItems deprecated October 15, 2020; Finding API decommission date February 5, 2025 | [eBay Developer Support reply](https://community.ebay.com/t5/eBay-APIs-Talk-to-your-fellow/findCompletedItems-does-not-work/td-p/34819558) and the [Finding API page](https://developer.ebay.com/DevZone/finding/CallRef/findCompletedItems.html) | Fact-checked |
| Browse API as the replacement, and whether it returns sold items | [eBay community thread](https://community.ebay.com/t5/Traditional-APIs-Search/Issue-with-the-FindingService-API-when-using-findItemsAdvanced/m-p/35010559/highlight/true) | Unverified / Uncertain |
| Small developers finding Marketplace Insights hard to get | [eBay community thread](https://community.ebay.com/t5/eBay-APIs-Talk-to-your-fellow/Marketplace-Insights-API-query-about-small-project/m-p/34874973) | Unverified / Uncertain |
| eBay does not support data mining for historical pricing | Community volunteer reply, not eBay staff | Unverified / Uncertain |
| Terapeak is free and official | Original README only | Unverified / Uncertain |
| eBay user agreement permits user-initiated capture | Not checked | Unverified / Uncertain |
