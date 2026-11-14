# External research

Gathered 2026-11-14 to fill gaps the design doc left to the builder. Most of it
came through web search summaries; the pages themselves, and all of ebay.com,
could not be opened from the build environment. Labels follow the design doc:
**Verified** (primary source read), **Fact-checked** (several independent
secondary sources agree), **Unverified** (one source, a vendor, or conflicting
reports).

## eBay's results-page markup (drives `src/sources/ebayPage.ts`)

| Finding | Label | Used for |
| --- | --- | --- |
| eBay has been moving search results from the old `li.s-item` layout to `li.s-card`, and scrapers need both. | Fact-checked | The parser accepts both layouts. |
| A real listing card carries a `data-listingid` attribute; filtering on it drops non-listing rows. | Unverified (one guide) | Item number, with the `/itm/<number>` link as a fallback. |
| Title is in `.s-card__title` (old: `.s-item__title`), price in `.s-card__price`, condition in `.s-card__subtitle`, link in `a.s-card__link`. | Fact-checked | Field extraction. |
| The sold date is a caption whose text starts with "Sold". | Unverified (one guide) | The parser looks for "Sold <date>" anywhere in the card, so it does not depend on the caption's class name. |
| Shipping and bid count sit in `.s-card__attribute-row` rows; bids only appear on auctions. | Unverified | Shipping and sale type are read from the card's text, again not from class names. |
| The first card is a "Shop on eBay" placeholder to skip. | Fact-checked | Skipped. |
| Sold listings are the `LH_Sold=1&LH_Complete=1` filter and cover about 90 days. | Fact-checked | README instructions. |

Because none of this was confirmed against a live page, the test fixtures are
synthetic and the parser is deliberately loose about class names and strict
about failing loudly.

## Best-offer prices

Sellers on eBay's community forums report that when a listing sells to a best
offer, the sold results show the original asking price, sometimes struck
through and sometimes not, and that the accepted amount is not shown. Guides
say the accepted price can be 10 to 30 percent lower. Label: **Fact-checked**
(many forum reports; no official eBay statement found).

Effect on the build: a struck-through price, "Best offer accepted" and
"or Best Offer" all mark a sale as best offer; the app and the summary JSON
carry a caveat with the count.

## Marketplace Insights API (drives `src/sources/marketplaceInsights.ts`)

- `GET /buy/marketplace_insights/v1_beta/item_sales/search`, sales from the last
  90 days, up to 10,000 items. Label: **Fact-checked** (eBay documentation via
  search results).
- `ItemSales` fields include `itemId`, `title`, `lastSoldPrice`, `lastSoldDate`,
  `totalSoldQuantity`, `condition`, `buyingOptions`, `categories`. Label:
  **Fact-checked** for `lastSoldPrice`, `lastSoldDate` and `totalSoldQuantity`,
  whose definitions on eBay's type page showed in the search results;
  **Unverified** for the rest (a third-party summary of the spec).
- Access is a Limited Release needing the `buy.marketplace.insights` scope and
  eBay's approval. One vendor says it is closed to new developers. Label:
  **Unverified**.

## Fees (starting values in the profit panel)

Third-party fee guides for 2026 mostly give 13.6% final value fee for most US
categories, plus $0.30 per order up to $10 and $0.40 above. Two calculators
give 13.25% or 13.35% instead. eBay's own fee page was not reached. Label:
**Unverified**. The app uses 13.6% and $0.40 as editable starting values and
says so beside the fields.

## Terapeak / Product Research

Reported as free for sellers in Seller Hub with up to three years of sold data,
and as showing the true accepted price for best-offer sales. No source confirmed
a built-in CSV export; a forum user said there is none. Label: **Unverified**.
Worth a look as a better source than the public results page, since it would
fix the best-offer problem.

## Statistics choices

- Outlier rule: modified z-score `0.6745 × (x − median) / MAD` with a cutoff of
  3.5, from Iglewicz and Hoaglin (1993) as given in the NIST/SEMATECH
  e-Handbook of Statistical Methods, section 1.3.5.17. From the builder's own
  knowledge, not looked up in this session.
- Quartiles use linear interpolation (spreadsheet `QUARTILE.INC`), so a user can
  reproduce them.
- Trend: Theil-Sen, as the design doc suggested.

## Sources

Markup:
- <https://liveproxies.io/blog/how-to-scrape-ebay>
- <https://www.scrapingbee.com/blog/how-to-scrape-ebay/>
- <https://guides.proxiesapi.com/posts/scrape-ebay-listings-sold-prices-python>
- <https://www.browse.sh/skills/ebay.com/search-products-i9m1v2>
- <https://thunderbit.com/blog/scrape-ebay-with-python>
- <https://blog.apify.com/pricing-an-inherited-household-with-ebay-data/>
- <https://www.blog.datahut.co/post/scraping-ebay/>
- <https://www.sparkproxy.io/blog/how-to-scrape-ebay-listings>

Best offers:
- <https://community.ebay.com/t5/Selling/Best-Offer-Accepted-sold-comps-displaying-weird/m-p/34819713>
- <https://community.ebay.com/t5/Selling/Wrong-Prices-Displaying-in-Sold-Comps/m-p/34813983>
- <https://community.ebay.com/t5/Selling/Why-don-t-Sold-comps-for-accepted-offers-Best-Offer-listings/m-p/34806978>
- <https://blog.vendoo.co/ebay-price-guide>

Marketplace Insights:
- <https://developer.ebay.com/api-docs/buy/marketplace-insights/resources/item_sales/methods/search>
- <https://developer.ebay.com/api-docs/buy/marketplace-insights/types/sal:ItemSales>
- <https://www.soldcomps.io/blog/ebay-marketplace-insights-api-access>
- <https://compsniper.com/guides/get-sold-items-ebay-api>

User Agreement:
- <https://www.theregister.com/2026/01/22/ebay_updates_legalese_to_ban/>
- <https://www.emarketer.com/content/ebay-joins-amazon-tightening-control-over-ai-shopping-agents>
- <https://valueaddedresource.net/ebay-bans-ai-agents-updates-arbitration-user-agreement-feb-2026/>
- <https://www.webpronews.com/ebay-bans-ai-shopping-agents-in-2026-user-agreement-overhaul>

Fees:
- <https://taxomate.com/blog/ebay-accounting/ebay-seller-fees>
- <https://linkmybooks.com/blog/ebay-fees>
- <https://www.underpriced.app/blog/ebay-fees-complete-guide-2026>

Terapeak:
- <https://innovation.ebayinc.com/stories/ebays-mobile-app-offers-a-goldmine-of-insights-for-sellers/>
- <https://community.ebay.com/t5/Selling/How-you-can-export-data-in-CSV-or-Excel-format-for-analysis-from/td-p/34562531>
- <https://www.valueaddedresource.net/ebay-product-price-research-changes/>
