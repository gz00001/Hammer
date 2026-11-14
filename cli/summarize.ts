/**
 * Prints the sold-price summary as JSON for one or more files, so other tools
 * (a valuation prompt, a script) can use real sold comps as grounding.
 *
 *   npm run summarize -- saved-page.html [more files] [--min-sample 10] [--currency USD] [--comps 20]
 *
 * Files are saved eBay sold-listings pages or CSV. Nothing is fetched.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser } from 'linkedom';
import { analyze, DEFAULT_OPTIONS, type AnalysisOptions } from '../src/core/analysis';
import { buildSummary } from '../src/core/summary';
import type { SaleRecord } from '../src/core/types';
import { importFile } from '../src/sources/index';

const USAGE = 'Usage: npm run summarize -- <saved-page.html | sales.csv> [more files] [--min-sample N] [--currency CODE] [--comps N] [--include-outliers]';

const parseHtml = (html: string): Document =>
  new DOMParser().parseFromString(html, 'text/html') as unknown as Document;

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export function run(argv: string[], generatedAt = new Date().toISOString()): RunResult {
  const files: string[] = [];
  const options: AnalysisOptions = { ...DEFAULT_OPTIONS };
  let displayCurrency: string | null = null;
  let maxComps = 20;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--min-sample') options.minSample = Number(argv[++i]);
    else if (arg === '--currency') displayCurrency = (argv[++i] ?? '').toUpperCase();
    else if (arg === '--comps') maxComps = Number(argv[++i]);
    else if (arg === '--include-outliers') options.includeOutliers = true;
    else if (arg.startsWith('--')) return { exitCode: 2, stdout: '', stderr: `Unknown option ${arg}\n${USAGE}\n` };
    else files.push(arg);
  }
  if (files.length === 0) return { exitCode: 2, stdout: '', stderr: `${USAGE}\n` };

  const byItem = new Map<string, SaleRecord>();
  const notes: string[] = [];
  let name: string | null = null;
  for (const path of files) {
    try {
      const result = importFile(
        { name: basename(path), text: readFileSync(path, 'utf8') },
        { queryId: 'cli', capturedAt: generatedAt },
        parseHtml,
      );
      name ??= result.suggestedName;
      notes.push(...result.notes.map((note) => `${basename(path)}: ${note}`));
      for (const record of result.records) if (!byItem.has(record.itemId)) byItem.set(record.itemId, record);
    } catch (error) {
      return { exitCode: 1, stdout: '', stderr: `${basename(path)}: ${(error as Error).message}\n` };
    }
  }

  const records = [...byItem.values()];
  // Show prices in the currency most of the sales are in unless told otherwise.
  const counts = new Map<string, number>();
  for (const record of records) counts.set(record.currency, (counts.get(record.currency) ?? 0) + 1);
  options.displayCurrency = displayCurrency ?? [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'USD';

  const summary = buildSummary({
    queryName: name ?? basename(files[0]!),
    analysis: analyze(records, options),
    options,
    generatedAt,
    maxComps,
  });
  return {
    exitCode: 0,
    stdout: `${JSON.stringify(summary, null, 2)}\n`,
    stderr: notes.length ? `${notes.join('\n')}\n` : '',
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = run(process.argv.slice(2));
  process.stderr.write(result.stderr);
  process.stdout.write(result.stdout);
  process.exitCode = result.exitCode;
}
