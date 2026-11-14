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
If it reads the page correctly, add a trimmed copy here as a third fixture with
a test of hand-checked values. If it does not, the error message says which
part of the page it could not read.
