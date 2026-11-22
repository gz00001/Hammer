import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const fixture = (name: string): string => fileURLToPath(new URL(`../tests/fixtures/${name}`, import.meta.url));

async function loadSample(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try it with sample data' }).click();
  await expect(page.locator('.tile.hero')).toContainText('Median sold price');
}

test('sample data shows a median, the spread, a trend and a chart', async ({ page }) => {
  await loadSample(page);
  await expect(page.locator('.tile.hero')).toContainText('$421.50');
  await expect(page.locator('.tile').nth(2)).toContainText('125');
  await expect(page.locator('.tile').nth(3)).toContainText('% per week');
  await expect(page.locator('.caveats')).toContainText('7 outliers far from the median left out');
  await expect(page.locator('.chart svg circle').first()).toBeVisible();
});

test('including outliers changes the count', async ({ page }) => {
  await loadSample(page);
  await page.getByRole('button', { name: 'Include them' }).click();
  await expect(page.locator('.tile').nth(2)).toContainText('132');
});

test('a saved results page imports, and a thin sample says so instead of giving a median', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(fixture('sold-s-card.html'));
  await expect(page.locator('.notice')).toContainText('Added 4 sales to "rtx 3080"');
  await expect(page.locator('.tile.hero')).toContainText('Thin data');
  await expect(page.locator('.tile.hero')).toContainText('Only 3 sales');
});

test('sales in another currency wait for an exchange rate', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles(fixture('sold-s-card.html'));
  await expect(page.locator('.tile.hero')).toContainText('Only 3 sales');
  await page.locator('input[type=file]').nth(1).setInputFiles(fixture('sold-s-item.html'));
  await expect(page.locator('.caveats')).toContainText('3 sales in GBP left out');
  await page.getByLabel('1 GBP in USD').fill('1.3');
  await expect(page.locator('.tile.hero')).toContainText('Only 6 sales');
});

test('a page saved as a single file (MHTML) imports like a plain saved page', async ({ page }) => {
  const html = readFileSync(fixture('sold-s-card.html'), 'utf8');
  const mhtml = [
    'From: <Saved by Blink>',
    'MIME-Version: 1.0',
    'Content-Type: multipart/related; type="text/html"; boundary="----B----"',
    '',
    '------B----',
    'Content-Type: text/html',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    html.replace(/=/g, '=3D'),
    '------B------',
  ].join('\r\n');
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'rtx 3080 for sale eBay.mhtml',
    mimeType: 'multipart/related',
    buffer: Buffer.from(mhtml),
  });
  await expect(page.locator('.notice')).toContainText('Added 4 sales to "rtx 3080"');
});

test('a file that is not an eBay results page gets a clear error', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'notes.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<html><body><p>hello</p></body></html>'),
  });
  await expect(page.getByRole('alert')).toContainText('does not look like an eBay search results page');
});

test('the profit panel gives break-even and profit at the median', async ({ page }) => {
  await loadSample(page);
  await page.getByLabel('Your cost').fill('300');
  await page.getByLabel('Shipping you pay').fill('12');
  // (300 + 12 + 0.40) / (1 - 0.136) = 361.57; 421.50 * 0.864 - 312.40 = 51.78
  await expect(page.locator('.results')).toContainText('$361.57');
  await expect(page.locator('.results')).toContainText('$51.78');
});

test('exports download files named after the search', async ({ page }) => {
  await loadSample(page);
  const names: Record<string, string> = {
    'Export CSV': 'sample-data-not-real-sales-sold.csv',
    'Export Excel': 'sample-data-not-real-sales-sold.xlsx',
    'Save chart as PNG': 'sample-data-not-real-sales-sold.png',
    'Summary JSON': 'sample-data-not-real-sales-summary.json',
  };
  for (const [label, fileName] of Object.entries(names)) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label }).click()]);
    expect(download.suggestedFilename()).toBe(fileName);
    if (fileName.endsWith('.json')) {
      const summary = JSON.parse(readFileSync((await download.path())!, 'utf8'));
      expect(summary.median).toBe(421.5);
      expect(summary.sampleSize).toBe(125);
    }
  }
});

test('saved searches survive a reload', async ({ page }) => {
  await loadSample(page);
  await page.reload();
  await expect(page.getByLabel('Saved search')).toHaveValue(/.+/);
  await expect(page.locator('.tile.hero')).toContainText('$421.50');
});

test('the chart can be read with the keyboard', async ({ page }) => {
  await loadSample(page);
  const chart = page.getByRole('group', { name: /Sold prices by date/ });
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.tooltip')).toContainText('Sold');
  const first = await page.locator('.tooltip').innerText();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.tooltip')).not.toHaveText(first);
  await page.keyboard.press('End');
  const last = await page.locator('.tooltip').innerText();
  expect(last).not.toBe(first);
  await page.keyboard.press('Escape');
  await expect(page.locator('.tooltip')).toHaveCount(0);
});

test('the layout fits a phone-width screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loadSample(page);
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflows).toBe(false);
});

test('a sale can be excluded from the comps, survives a reload, and can be restored', async ({ page }) => {
  await loadSample(page);
  await page.getByText('Sales table').click();
  // Pick a sale that is not an outlier, since outliers are already left out of the count.
  await page.locator('.table-card tbody tr:not(.outlier)').first().getByRole('button', { name: /^Exclude/ }).click();
  await expect(page.locator('.tile').nth(2)).toContainText('124');
  await expect(page.locator('.caveats')).toContainText('1 sale was excluded by hand');
  await page.reload();
  await expect(page.locator('.tile').nth(2)).toContainText('124');
  await page.getByRole('button', { name: 'Restore all' }).click();
  await expect(page.locator('.tile').nth(2)).toContainText('125');
});

test('the sold-within filter keeps only the most recent sales', async ({ page }) => {
  await loadSample(page);
  await page.getByLabel('Sold within').selectOption('30');
  const counted = Number(await page.locator('.tile').nth(2).locator('.tile-value').innerText());
  expect(counted).toBeGreaterThan(10);
  expect(counted).toBeLessThan(125);
  await expect(page.locator('.caveats')).toContainText('hidden by your filters');
});

test('medians are broken down by condition', async ({ page }) => {
  await loadSample(page);
  const panel = page.getByRole('region', { name: 'Median by condition' });
  await expect(panel).toContainText('New');
  await expect(panel).toContainText('Used');
});
