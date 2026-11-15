import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react';
import { analyze, type AnalysisOptions } from '../core/analysis';
import { CONDITION_LABELS, parseKeywords, type ConditionGroup } from '../core/filters';
import { DEFAULT_OUTLIER_THRESHOLD } from '../core/outliers';
import { breakEvenPrice, profit, type ProfitInputs } from '../core/profit';
import { buildSummary } from '../core/summary';
import type { SaleFormat, SaleRecord, SavedQuery } from '../core/types';
import { exportChartPng, exportCsv, exportExcel, exportSummaryJson, fileBase } from '../export/download';
import { importFile } from '../sources/index';
import { openStore, type Store } from '../store/db';
import { Chart, TREND_LABELS, type ReferenceLine, type TrendKind } from './Chart';
import { formatIsoDate, formatMoney, plural, readNumber } from './format';
import { sampleSales } from './sample';
import { EMPTY_FILTERS, loadSettings, saveSettings, type FilterFields, type Settings } from './settings';

interface Notice {
  kind: 'info' | 'error';
  lines: string[];
}

const CONDITIONS: [ConditionGroup | 'any', string][] = [
  ['any', 'Any'],
  ['new', 'New'],
  ['openBox', 'Open box'],
  ['refurbished', 'Refurbished'],
  ['used', 'Used'],
  ['parts', 'For parts'],
];
const FORMATS: [SaleFormat | 'any', string][] = [
  ['any', 'Any'],
  ['auction', 'Auction'],
  ['buyItNow', 'Buy It Now'],
  ['bestOffer', 'Best offer'],
];
const FORMAT_TEXT: Record<SaleFormat, string> = { auction: 'Auction', buyItNow: 'Buy It Now', bestOffer: 'Best offer', unknown: '' };

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function App() {
  const [store, setStore] = useState<Store | null>(null);
  const [queries, setQueries] = useState<SavedQuery[]>([]);
  const [records, setRecords] = useState<SaleRecord[]>([]);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const newFileInput = useRef<HTMLInputElement>(null);
  const addFileInput = useRef<HTMLInputElement>(null);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  useEffect(() => {
    let opened: Store | null = null;
    let cancelled = false;
    openStore()
      .then(async (s) => {
        if (cancelled) return s.close();
        opened = s;
        setStore(s);
        setQueries(await s.listQueries());
      })
      .catch((error: Error) => setNotice({ kind: 'error', lines: [`Could not open local storage: ${error.message}`] }));
    return () => {
      cancelled = true;
      opened?.close();
    };
  }, []);

  const current = queries.find((q) => q.id === settings.currentQueryId) ?? queries[queries.length - 1] ?? null;
  const currentId = current?.id ?? null;

  useEffect(() => {
    if (!store || !currentId) return setRecords([]);
    let cancelled = false;
    void store.getSales(currentId).then((sales) => {
      if (!cancelled) setRecords(sales);
    });
    return () => {
      cancelled = true;
    };
  }, [store, currentId]);

  const filters: FilterFields = { ...EMPTY_FILTERS, ...((currentId && settings.filtersByQuery[currentId]) || {}) };
  const excludedIds = useMemo(
    () => (currentId ? (settings.excludedByQuery[currentId] ?? []) : []),
    [currentId, settings.excludedByQuery],
  );
  const setExcluded = (ids: string[]): void => {
    if (!currentId) return;
    update({ excludedByQuery: { ...settings.excludedByQuery, [currentId]: ids } });
  };
  const setFilters = (patch: Partial<FilterFields>): void => {
    if (!currentId) return;
    update({ filtersByQuery: { ...settings.filtersByQuery, [currentId]: { ...filters, ...patch } } });
  };

  // Prices are shown in the currency most of the sales are in, unless the user picks another.
  const currencies = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of records) counts.set(record.currency, (counts.get(record.currency) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([code]) => code);
  }, [records]);
  const currency = currencies.includes(settings.displayCurrency) ? settings.displayCurrency : (currencies[0] ?? 'USD');

  const options: AnalysisOptions = useMemo(() => {
    const rates: Record<string, number> = {};
    for (const [code, text] of Object.entries(settings.rates)) {
      const [from, to] = code.split('>');
      const rate = readNumber(text);
      if (to === currency && from && rate !== null) rates[from] = rate;
    }
    return {
      filters: {
        minPrice: readNumber(filters.minPrice),
        maxPrice: readNumber(filters.maxPrice),
        excludeKeywords: parseKeywords(filters.exclude),
        includeKeywords: parseKeywords(filters.include),
        condition: filters.condition,
        format: filters.format,
        recentDays: readNumber(filters.recentDays),
      },
      priceBasis: settings.priceBasis,
      displayCurrency: currency,
      rates,
      outlierThreshold: DEFAULT_OUTLIER_THRESHOLD,
      includeOutliers: settings.includeOutliers,
      minSample: Math.max(1, Math.round(readNumber(settings.minSample) ?? 1)),
      excludedIds,
    };
  }, [filters, settings.priceBasis, settings.rates, settings.includeOutliers, settings.minSample, currency, excludedIds]);

  const analysis = useMemo(() => analyze(records, options), [records, options]);
  const summary = useMemo(
    () => buildSummary({ queryName: current?.name ?? '', analysis, options, generatedAt: new Date().toISOString() }),
    [current?.name, analysis, options],
  );
  const stats = analysis.stats;
  const money = (value: number): string => formatMoney(value, currency);

  const profitInputs: ProfitInputs = {
    feeRate: (readNumber(settings.feePct) ?? 0) / 100,
    otherRate: (readNumber(settings.otherPct) ?? 0) / 100,
    fixedFee: readNumber(settings.fixedFee) ?? 0,
    shippingCost: readNumber(settings.shipCost) ?? 0,
    itemCost: readNumber(settings.cost) ?? 0,
  };
  const breakEven = breakEvenPrice(profitInputs);
  const salePrice = readNumber(settings.salePrice) ?? (analysis.thin ? null : (stats?.median ?? null));
  const profitAtSale = salePrice === null ? null : profit(salePrice, profitInputs);
  const msrp = readNumber(settings.msrp);

  const references: ReferenceLine[] = useMemo(() => {
    const lines: ReferenceLine[] = [];
    if (profitInputs.itemCost > 0 && breakEven !== null) lines.push({ label: 'Your break-even', value: breakEven });
    if (msrp !== null && msrp > 0) {
      lines.push({ label: 'MSRP', value: msrp });
      const resale = breakEvenPrice({ ...profitInputs, itemCost: msrp });
      if (resale !== null) lines.push({ label: 'Break-even at MSRP', value: resale });
    }
    return lines;
    // Depends on the numbers inside profitInputs, which is rebuilt on every render.
  }, [breakEven, msrp, profitInputs.feeRate, profitInputs.otherRate, profitInputs.fixedFee, profitInputs.shippingCost, profitInputs.itemCost]);

  async function refresh(selectId: string | null): Promise<void> {
    if (!store) return;
    setQueries(await store.listQueries());
    update({ currentQueryId: selectId });
    if (selectId && selectId === currentId) setRecords(await store.getSales(selectId));
  }

  async function importFiles(files: File[], target: 'new' | 'current'): Promise<void> {
    if (!store || files.length === 0) return;
    const capturedAt = new Date().toISOString();
    const lines: string[] = [];
    const parsed: SaleRecord[] = [];
    let name: string | null = null;
    let failed = false;

    for (const file of files) {
      try {
        const result = importFile({ name: file.name, text: await file.text() }, { queryId: '', capturedAt });
        parsed.push(...result.records);
        name ??= result.suggestedName;
        lines.push(`${file.name}: read ${plural(result.records.length, 'sale')}.`, ...result.notes.map((note) => `${file.name}: ${note}`));
      } catch (error) {
        failed = true;
        lines.push(`${file.name}: ${(error as Error).message}`);
      }
    }

    if (parsed.length > 0) {
      const query = target === 'current' && current ? current : await store.createQuery(name ?? files[0]!.name);
      const result = await store.addSales(parsed.map((record) => ({ ...record, queryId: query.id })));
      lines.unshift(
        `Added ${plural(result.added, 'sale')} to "${query.name}"` +
          (result.duplicates > 0 ? `, and left out ${plural(result.duplicates, 'duplicate')} already there.` : '.'),
      );
      await refresh(query.id);
    }
    setNotice({ kind: failed ? 'error' : 'info', lines });
  }

  const onPick = (target: 'new' | 'current') => (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    void importFiles(files, target);
  };

  const onDrop = (event: DragEvent): void => {
    event.preventDefault();
    setDragging(false);
    void importFiles([...event.dataTransfer.files], 'new');
  };

  async function loadSample(): Promise<void> {
    if (!store) return;
    const query = await store.createQuery('Sample data (not real sales)');
    await store.addSales(sampleSales(query.id, new Date().toISOString().slice(0, 10)));
    await refresh(query.id);
    setNotice({ kind: 'info', lines: ['Loaded made-up sample sales so you can try the tool. Delete this search when you are done.'] });
  }

  async function renameCurrent(): Promise<void> {
    if (!store || !current) return;
    const name = window.prompt('Name for this search', current.name)?.trim();
    if (!name) return;
    await store.renameQuery(current.id, name);
    await refresh(current.id);
  }

  async function deleteCurrent(): Promise<void> {
    if (!store || !current) return;
    if (!window.confirm(`Delete "${current.name}" and its ${plural(records.length, 'stored sale')}? This cannot be undone.`)) return;
    await store.deleteQuery(current.id);
    const { [current.id]: _removed, ...filtersByQuery } = settings.filtersByQuery;
    const { [current.id]: _removedExclusions, ...excludedByQuery } = settings.excludedByQuery;
    update({ filtersByQuery, excludedByQuery });
    await refresh(null);
    setNotice(null);
  }

  const run = (action: () => void | Promise<void>) => () => {
    Promise.resolve()
      .then(action)
      .catch((error: Error) => setNotice({ kind: 'error', lines: [error.message] }));
  };

  const shown = analysis.points;
  const shownRecords = shown.map((p) => p.record);
  const headline = stats && !analysis.thin;
  const otherCaveats = summary.caveats.filter((c) => !c.startsWith('Only '));
  const foreign = currencies.filter((code) => code !== currency);

  return (
    <div
      className={`app${dragging ? ' dragging' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <input ref={newFileInput} type="file" accept=".html,.htm,.mhtml,.mht,.csv,text/html,text/csv,multipart/related" multiple hidden onChange={onPick('new')} />
      <input ref={addFileInput} type="file" accept=".html,.htm,.mhtml,.mht,.csv,text/html,text/csv,multipart/related" multiple hidden onChange={onPick('current')} />

      <aside className="sidebar">
        <h1>Sold-Price Analyzer</h1>

        <section>
          <h2>Search</h2>
          {queries.length > 0 && (
            <Field label="Saved search">
              <select value={currentId ?? ''} onChange={(e) => update({ currentQueryId: e.target.value })}>
                {queries.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="button-row">
            <button className="primary" onClick={() => newFileInput.current?.click()}>
              Import new search
            </button>
            {current && <button onClick={() => addFileInput.current?.click()}>Add pages</button>}
          </div>
          {current && (
            <div className="button-row">
              <button className="quiet" onClick={run(renameCurrent)}>
                Rename
              </button>
              <button className="quiet" onClick={run(deleteCurrent)}>
                Delete
              </button>
            </div>
          )}
        </section>

        {current && (
          <>
            <section>
              <h2>Filters</h2>
              <Field label="Sold within" hint="Counted back from the newest sale in this search">
                <select value={filters.recentDays} onChange={(e) => setFilters({ recentDays: e.target.value })}>
                  <option value="">All sales</option>
                  <option value="30">Most recent 30 days</option>
                  <option value="60">Most recent 60 days</option>
                  <option value="90">Most recent 90 days</option>
                </select>
              </Field>
              <Field label="Exclude words" hint="Comma-separated, whole words">
                <input value={filters.exclude} placeholder="box, parts" onChange={(e) => setFilters({ exclude: e.target.value })} />
              </Field>
              <Field label="Must include">
                <input value={filters.include} placeholder="10gb" onChange={(e) => setFilters({ include: e.target.value })} />
              </Field>
              <div className="pair">
                <Field label="Min price">
                  <input inputMode="decimal" value={filters.minPrice} onChange={(e) => setFilters({ minPrice: e.target.value })} />
                </Field>
                <Field label="Max price">
                  <input inputMode="decimal" value={filters.maxPrice} onChange={(e) => setFilters({ maxPrice: e.target.value })} />
                </Field>
              </div>
              <div className="pair">
                <Field label="Condition">
                  <select value={filters.condition} onChange={(e) => setFilters({ condition: e.target.value as ConditionGroup | 'any' })}>
                    {CONDITIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Sale type">
                  <select value={filters.format} onChange={(e) => setFilters({ format: e.target.value as SaleFormat | 'any' })}>
                    {FORMATS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </section>

            <section>
              <h2>Profit</h2>
              <div className="pair">
                <Field label="Your cost">
                  <input inputMode="decimal" value={settings.cost} placeholder="0" onChange={(e) => update({ cost: e.target.value })} />
                </Field>
                <Field label="Shipping you pay">
                  <input inputMode="decimal" value={settings.shipCost} onChange={(e) => update({ shipCost: e.target.value })} />
                </Field>
              </div>
              <div className="pair">
                <Field label="eBay fee %">
                  <input inputMode="decimal" value={settings.feePct} onChange={(e) => update({ feePct: e.target.value })} />
                </Field>
                <Field label="Fee per order">
                  <input inputMode="decimal" value={settings.fixedFee} onChange={(e) => update({ fixedFee: e.target.value })} />
                </Field>
              </div>
              <div className="pair">
                <Field label="Other % of sale">
                  <input inputMode="decimal" value={settings.otherPct} onChange={(e) => update({ otherPct: e.target.value })} />
                </Field>
                <Field label="Sale price">
                  <input
                    inputMode="decimal"
                    value={settings.salePrice}
                    placeholder={headline ? `${stats.median.toFixed(2)} (median)` : ''}
                    onChange={(e) => update({ salePrice: e.target.value })}
                  />
                </Field>
              </div>
              <p className="field-hint">Fees are starting values. Check eBay's fee page for your category and edit them.</p>
              <dl className="results">
                <dt>Break-even price</dt>
                <dd>{breakEven === null ? 'Fees take the whole sale' : money(breakEven)}</dd>
                <dt>{salePrice === null ? 'Profit' : `Profit at ${money(salePrice)}`}</dt>
                <dd className={profitAtSale !== null && profitAtSale < 0 ? 'loss' : undefined}>
                  {profitAtSale === null ? 'Enter a sale price' : `${profitAtSale < 0 ? 'Loss of ' : ''}${money(Math.abs(profitAtSale))}`}
                </dd>
              </dl>
              <Field label="MSRP (optional)" hint="Draws the retail price and the resale break-even on the chart">
                <input inputMode="decimal" value={settings.msrp} onChange={(e) => update({ msrp: e.target.value })} />
              </Field>
            </section>

            <section>
              <h2>Options</h2>
              <Field label="Price counted">
                <select value={settings.priceBasis} onChange={(e) => update({ priceBasis: e.target.value as Settings['priceBasis'] })}>
                  <option value="item">Item price only</option>
                  <option value="itemPlusShipping">Item price plus shipping</option>
                </select>
              </Field>
              <div className="pair">
                <Field label="Trendline">
                  <select value={settings.trendKind} onChange={(e) => update({ trendKind: e.target.value as TrendKind })}>
                    <option value="theilSen">Robust</option>
                    <option value="linear">Least squares</option>
                    <option value="polynomial">Curved</option>
                    <option value="rollingMean">7-day average</option>
                    <option value="none">None</option>
                  </select>
                </Field>
                <Field label="Minimum sales">
                  <input inputMode="numeric" value={settings.minSample} onChange={(e) => update({ minSample: e.target.value })} />
                </Field>
              </div>
              {currencies.length > 1 && (
                <>
                  <Field label="Show prices in">
                    <select value={currency} onChange={(e) => update({ displayCurrency: e.target.value })}>
                      {currencies.map((code) => (
                        <option key={code}>{code}</option>
                      ))}
                    </select>
                  </Field>
                  {foreign.map((code) => (
                    <Field key={code} label={`1 ${code} in ${currency}`} hint="Sales in this currency are left out until you give a rate">
                      <input
                        inputMode="decimal"
                        value={settings.rates[`${code}>${currency}`] ?? ''}
                        onChange={(e) => update({ rates: { ...settings.rates, [`${code}>${currency}`]: e.target.value } })}
                      />
                    </Field>
                  ))}
                </>
              )}
            </section>
          </>
        )}

        <p className="footnote">Your data stays in this browser. The tool never contacts eBay.</p>
      </aside>

      <main className="main">
        {notice && (
          <div className={`notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
            <div>
              <strong>{notice.kind === 'error' ? 'Problem' : 'Done'}</strong>
              {notice.lines.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
            <button className="quiet" onClick={() => setNotice(null)} aria-label="Dismiss">
              Dismiss
            </button>
          </div>
        )}

        {!current && (
          <div className="empty">
            <h2>What did these sell for?</h2>
            <ol>
              <li>Search for your item on eBay and tick <strong>Sold items</strong> in the filters.</li>
              <li>Save the results page with Ctrl+S or Cmd+S. Any of the browser's web page formats works, except Safari's .webarchive.</li>
              <li>Drop the saved file anywhere on this window, or use <strong>Import new search</strong>.</li>
            </ol>
            <p>A CSV with title, price and date columns works too. More than one page of results? Add each page to the same search.</p>
            <div className="button-row">
              <button className="primary" onClick={() => newFileInput.current?.click()}>
                Import new search
              </button>
              <button onClick={run(loadSample)}>Try it with sample data</button>
            </div>
          </div>
        )}

        {current && records.length > 0 && (
          <>
            <div className="stats">
              <div className="tile hero">
                {headline ? (
                  <>
                    <span className="tile-label">{settings.priceBasis === 'item' ? 'Median sold price' : 'Median sold price with shipping'}</span>
                    <span className="tile-value">{money(stats.median)}</span>
                    <span className="tile-note">Trimmed mean {money(stats.trimmedMean)}</span>
                  </>
                ) : (
                  <>
                    <span className="tile-label">Thin data</span>
                    <span className="tile-value thin">{stats ? `Only ${plural(stats.count, 'sale')}` : 'No sales match'}</span>
                    <span className="tile-note">
                      {stats
                        ? `Fewer than the ${options.minSample} needed for a price you can lean on. Their median is ${money(stats.median)}, as a rough guide only.`
                        : 'Loosen the filters to see sales.'}
                    </span>
                  </>
                )}
              </div>
              <div className="tile">
                <span className="tile-label">Middle 50% of sales</span>
                <span className="tile-value small">{stats ? `${money(stats.q1)} to ${money(stats.q3)}` : 'None'}</span>
                <span className="tile-note">{stats ? `Lowest ${money(stats.min)}, highest ${money(stats.max)}` : ''}</span>
              </div>
              <div className="tile">
                <span className="tile-label">Sales counted</span>
                <span className="tile-value small">{analysis.used.length}</span>
                <span className="tile-note">
                  {analysis.dateRange ? `${formatIsoDate(analysis.dateRange.from)} to ${formatIsoDate(analysis.dateRange.to)}` : ''}
                </span>
              </div>
              <div className="tile">
                <span className="tile-label">Trend</span>
                <span className="tile-value small">
                  {analysis.weeklyChangePct === null
                    ? 'Not enough data'
                    : `${analysis.weeklyChangePct > 0 ? '+' : analysis.weeklyChangePct < 0 ? '−' : ''}${Math.abs(analysis.weeklyChangePct).toFixed(1)}% per week`}
                </span>
                <span className="tile-note">
                  {analysis.weeklyChangePct === null ? 'Needs enough sales over at least a week' : analysis.weeklyChangePct < 0 ? 'Prices are falling' : 'Prices are rising'}
                </span>
              </div>
            </div>

            <ul className="caveats">
              {analysis.outlierCount > 0 && (
                <li>
                  {plural(analysis.outlierCount, 'outlier')} far from the median {settings.includeOutliers ? 'counted in' : 'left out of'} the numbers.{' '}
                  <button className="link" onClick={() => update({ includeOutliers: !settings.includeOutliers })}>
                    {settings.includeOutliers ? 'Leave them out' : 'Include them'}
                  </button>
                </li>
              )}
              {analysis.filteredOutCount > 0 && <li>{plural(analysis.filteredOutCount, 'sale')} hidden by your filters.</li>}
              {analysis.excluded.length > 0 && (
                <li>
                  {plural(analysis.excluded.length, 'sale')} {analysis.excluded.length === 1 ? 'was' : 'were'} excluded by hand as not a fair comparison.{' '}
                  <button className="link" onClick={() => setExcluded([])}>
                    Restore all
                  </button>
                </li>
              )}
              {otherCaveats.filter((caveat) => !caveat.includes('excluded by hand')).map((caveat) => (
                <li key={caveat}>
                  {caveat}
                  {caveat.includes('best offer') && filters.format === 'any' && (
                    <>
                      {' '}
                      <span className="field-hint">Use the Sale type filter to look at auctions or Buy It Now alone.</span>
                    </>
                  )}
                </li>
              ))}
            </ul>

            {analysis.byCondition.length > 1 && (
              <section className="card condition-card" aria-label="Median by condition">
                <h2>Median by condition</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Condition</th>
                      <th className="num">Median</th>
                      <th className="num">Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.byCondition.map((row) => {
                      const few = row.count < options.minSample;
                      return (
                        <tr key={row.group} className={few ? 'outlier' : undefined}>
                          <td>{CONDITION_LABELS[row.group]}</td>
                          <td className="num">{money(row.median)}</td>
                          <td className="num">
                            {row.count}
                            {few ? ' (few)' : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="field-hint">Rows marked "few" have fewer than {options.minSample} sales, so read them as rough.</p>
              </section>
            )}

            {shown.length > 0 && (
              <div className="card">
                <Chart analysis={analysis} currency={currency} trendKind={settings.trendKind} references={references} svgRef={svgRef} />
                <div className="button-row exports">
                  <button onClick={run(() => exportCsv(shownRecords, current.name))}>Export CSV</button>
                  <button onClick={run(() => exportExcel(shownRecords, summary))}>Export Excel</button>
                  <button
                    onClick={run(() =>
                      exportChartPng(
                        svgRef.current!,
                        current.name,
                        headline
                          ? `Median sold ${money(stats.median)} from ${plural(stats.count, 'sale')}${settings.trendKind !== 'none' && analysis.trend ? ` · ${TREND_LABELS[settings.trendKind]}` : ''}`
                          : `Thin data: ${plural(analysis.used.length, 'sale')}`,
                        `${fileBase(current.name)}-sold.png`,
                      ),
                    )}
                  >
                    Save chart as PNG
                  </button>
                  <button onClick={run(() => exportSummaryJson(summary))}>Summary JSON</button>
                </div>
              </div>
            )}

            <details className="card table-card">
              <summary>
                Sales table ({shown.length}
                {analysis.excluded.length > 0 ? `, plus ${analysis.excluded.length} excluded` : ''})
              </summary>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Sold</th>
                      <th className="num">Price</th>
                      <th className="num">Shipping</th>
                      <th>Title</th>
                      <th>Condition</th>
                      <th>Type</th>
                      <th>Note</th>
                      <th>
                        <span className="visually-hidden">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...shown].reverse().map((point) => (
                      <tr key={point.record.itemId} className={point.isOutlier ? 'outlier' : undefined}>
                        <td>{formatIsoDate(point.record.soldDate)}</td>
                        <td className="num">{money(point.price)}</td>
                        <td className="num">
                          {point.record.shippingPrice === null ? '' : point.record.shippingPrice === 0 ? 'Free' : formatMoney(point.record.shippingPrice, point.record.currency)}
                        </td>
                        <td>
                          {/^\d+$/.test(point.record.itemId) ? (
                            <a href={`https://www.ebay.com/itm/${point.record.itemId}`} target="_blank" rel="noopener noreferrer">
                              {point.record.title}
                            </a>
                          ) : (
                            point.record.title
                          )}
                        </td>
                        <td>{point.record.condition ?? ''}</td>
                        <td>{FORMAT_TEXT[point.record.format]}</td>
                        <td>{point.isOutlier ? 'Outlier' : ''}</td>
                        <td>
                          <button
                            className="quiet small"
                            aria-label={`Exclude ${point.record.title}`}
                            title="Leave this sale out of every number"
                            onClick={() => setExcluded([...excludedIds, point.record.itemId])}
                          >
                            Exclude
                          </button>
                        </td>
                      </tr>
                    ))}
                    {[...analysis.excluded].reverse().map((point) => (
                      <tr key={`x-${point.record.itemId}`} className="excluded">
                        <td>{formatIsoDate(point.record.soldDate)}</td>
                        <td className="num">{money(point.price)}</td>
                        <td className="num" />
                        <td>{point.record.title}</td>
                        <td>{point.record.condition ?? ''}</td>
                        <td>{FORMAT_TEXT[point.record.format]}</td>
                        <td>Excluded</td>
                        <td>
                          <button
                            className="quiet small"
                            aria-label={`Restore ${point.record.title}`}
                            onClick={() => setExcluded(excludedIds.filter((id) => id !== point.record.itemId))}
                          >
                            Restore
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}

        {current && records.length === 0 && <div className="empty"><p>This search has no stored sales yet. Use <strong>Add pages</strong> to import some.</p></div>}
      </main>

      {dragging && <div className="drop-hint">Drop saved eBay pages or CSV files to import them as a new search</div>}
    </div>
  );
}
