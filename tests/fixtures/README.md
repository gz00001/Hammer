# Parser fixtures

**These two pages are synthetic.** They were written by hand from third-party
descriptions of eBay's search-results markup (see `docs/research.md`), because
eBay could not be reached from the environment this was built in and the tool
must not fetch eBay pages itself. They are not copies of real eBay pages.

- `sold-s-card.html` follows the newer `s-card` layout on a US-style page.
- `sold-s-item.html` follows the older `s-item` layout on a UK-style page.

The parser has therefore **not yet been checked against a real saved page**.
To do that: run a search on eBay, tick "Sold items", save the page as HTML,
and either import it in the app or run `npm run summarize -- path/to/page.html`.
Keep the saved page in `captures/`, which git ignores, and don't commit it.
This repository is public, and a real page is eBay's and its sellers' content
(see `docs/terms-check.md`). If the parser reads the page correctly, write a
new synthetic fixture here that copies only the page's structure, with made-up
titles, prices and item numbers, and add a test of hand-checked values. If it
doesn't, the error message says which part of the page it couldn't read.
