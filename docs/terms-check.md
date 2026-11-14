# Terms check (design-doc milestone 1)

Checked 2026-11-14. **This is not legal advice and it is not a final answer.**
eBay's own site could not be reached from the environment this was written in,
so everything below rests on news coverage of the User Agreement, not on the
agreement's text. The gate in the design doc is "a written yes or no", and that
call still belongs to the repo owner after reading the agreement directly.

## What the coverage says

- eBay's User Agreement has long barred using "any robot, spider, scraper, data
  mining tools, data gathering and extraction tools, or other automated means"
  to access its services without eBay's express permission. Several outlets
  quote this wording when describing the previous version of the agreement.
- An update posted in January 2026, effective 20 February 2026, added AI
  "buy-for-me agents, LLM-driven bots, or any end-to-end flow that attempts to
  place orders without human review" to that list.
- eBay's stated aim for the 2026 change is stopping bots that outpace human
  buyers or scalp. That is about automated buying, which this tool does not do.

Label: **Fact-checked against secondary sources only.** Sources are in
[`research.md`](research.md).

## What that means for each way of getting data

| Method | Reading | Status in this repo |
| --- | --- | --- |
| Automated scraping or crawling | Plainly inside the prohibition. Also a design-doc anti-goal. | Not built, and will not be. |
| Browser extension that reads the open results page (design option B) | Unclear, leaning no. An extension that pulls listing data out of the page is plausibly a "data gathering and extraction tool", even though a person loaded the page. | Not built. Waits on a firm answer. |
| Importing a page the user saved themselves (design option E) | The tool never accesses eBay's services; the user views and saves a page with their own browser. This is the lowest-risk route and is what the original project fell back to. Whether saving and analysing your own copy for private pricing research is acceptable is still a question the agreement's text has to answer. | Built. This is the first data source. |
| Marketplace Insights API | The sanctioned route. Needs eBay's approval per application. | Adapter written, unused. |
| Terapeak / Product Research in Seller Hub | eBay's own research tool. Not confirmed to offer an export. | Not used. A CSV made from it by hand can be imported. |

## Recommendation

1. Keep the repo private and use it for your own pricing research until you have
   read the current User Agreement yourself.
2. Do not build or publish the capture extension on the strength of this note.
3. Apply for Marketplace Insights access if a public release is ever the goal;
   it is the only route eBay explicitly offers for sold-price data.

## To finish this milestone

- Read the "Using eBay" section of the current User Agreement at ebay.com and
  the API License Agreement at developer.ebay.com.
- Write the yes or no here, with the date and the clause it rests on.
