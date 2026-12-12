# Terms check (design-doc milestone 1)

Checked 2026-12-12 against eBay's own text. **This is a careful reading, not
legal advice.** The final yes or no is the repo owner's to record at the end.

## Sources read

- **eBay User Agreement (US)**, read directly from
  <https://www.ebay.com/help/policies/member-behaviour-policies/user-agreement?id=4259>.
  The current version took effect on **June 28, 2026** for existing users. The
  previous amendment took effect on February 20, 2026, and the clauses below
  read the same in both.
- **eBay robots.txt**, read directly from <https://www.ebay.com/robots.txt>.
- **eBay API License Agreement**, not read: developer.ebay.com refused the
  request (HTTP 403). It only matters for the Marketplace Insights path.

## What the User Agreement says

All of these are in section 3, "Using eBay", which opens: "In connection with
using or accessing our Services you agree to comply with this User Agreement
... and you will not:"

1. **Automation.** "use any robot, spider, scraper, data mining tools, data
   gathering and extraction tools, or other automated means (including, without
   limitation buy-for-me agents, LLM-driven bots, or any end-to-end flow that
   attempts to place orders without human review) to access our Services for
   any purpose, except with the prior express permission of eBay;"
2. **Technical measures.** "circumvent any technical measures used to provide
   our Services;"
3. **Load.** "interfere with the functioning of our Services, such as by
   imposing an unreasonable or disproportionately large load on our
   infrastructure;"
4. **Intellectual property.** "infringe the copyright, trademark, patent,
   publicity, moral, database, and/or other intellectual property rights ...
   that belong to or are licensed to eBay. Some, but not all, actions that may
   constitute infringement are reproducing, performing, displaying,
   distributing, copying, reverse engineering, decompiling, disassembling, or
   preparing derivative works from content that belongs to eBay or someone
   else;"
5. **Commercial use.** "commercialize any eBay application or any information,
   data, or software associated with such application, except with the prior
   express permission of eBay;"
6. **Personal data.** "harvest or otherwise collect or use information about
   users without their consent."

robots.txt opens with the same rule: "The use of robots or other automated
means to access the eBay site without the express permission of eBay is
strictly prohibited." The only exception it names is search-engine indexing.

## What that means for each way of getting data

| Method | Reading | Verdict | In this repo |
| --- | --- | --- | --- |
| **Import a page you saved yourself** (what the app does now) | You browse eBay normally and save the page with your own browser. The tool then reads that file on your computer and never connects to eBay. The automation clause is about tools used "to access our Services", and this tool doesn't access them. Using it for your own pricing research doesn't copy, distribute or sell anything. | **Allowed for personal use, on this reading.** | Built. |
| **Browser extension that reads the open results page** (design option B) | The extension would pull listing data out of eBay pages while you are on the site, which comes close to a "data gathering and extraction tool" used while accessing the Services, "for any purpose". A person starting it doesn't change that. | **Needs eBay's prior express permission.** Don't build or ship it without that. | Not built. |
| **Automated scraping or crawling** (design option C) | Plainly inside clause 1 and robots.txt. Getting around CAPTCHAs would also break clause 2. | **Not allowed.** | Not built, and won't be. |
| **Marketplace Insights API** (design option A) | This is the permission route: access is granted by eBay and governed by the API License Agreement, which couldn't be read here. | **Allowed once eBay approves the app**, on the license's terms. | Adapter written, unused. |
| **CSV you made yourself**, for example by hand or from Seller Hub research | No automated access by the tool. | **Allowed**, the same as a saved page. | Built. |

## What that means for this repository being public

- **Publishing the code is fine on this reading.** The User Agreement governs
  how people use eBay. No clause covers publishing source code that reads files
  on a user's own computer. The original ebayMarketAnalyzer, which scraped eBay
  directly, was public too.
- **Don't publish eBay content.** Clause 4 covers copying and distributing
  content that belongs to eBay or its sellers, including database rights. So:
  - Don't commit real saved eBay pages, exported sales, or screenshots of real
    listings. The fixtures in `tests/fixtures/` are synthetic and are fine.
  - Keep real pages in `captures/`, which git ignores.
- **Don't sell the data or a hosted version without permission.** Clause 5,
  together with clause 4's database rights, makes selling sold-price data, or
  running this as a paid service fed by eBay pages, a question for eBay.
  Personal and private use doesn't raise it.
- **Don't collect seller details.** The parser doesn't record seller user IDs
  or feedback (clause 6), and it should stay that way.

## Decision

- [ ] **Owner's call:** accept the reading above (file import and CSV are fine
  for personal use, the extension needs eBay's permission, scraping is out),
  or get a lawyer's view before relying on it.

Date and initials: ____________
