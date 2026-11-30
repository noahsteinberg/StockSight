import { useEffect, useRef, useState } from 'react';
import HistoricalChart from './HistoricalChart.jsx';
import StockSearchInput from './StockSearchInput.jsx';
import AnalysisWatchlist, { WatchlistStar } from './AnalysisWatchlist.jsx';
import useIndicators from './use-indicators.js';
import MarketQuote from './MarketQuote.jsx';
import useStockProfile from './use-stock-profile.js';
import { compareHash } from './use-compare-selection.js';
import { patternHash, analysisPatternHash } from './pattern-route.js';
import { PatternResults } from './PatternResults.jsx';

const ranges = [['1mo', '1M'], ['3mo', '3M'], ['1y', '1Y'], ['all', 'Max']];

function responseError(status, searching = false) {
  if (status === 404) return 'Symbol unavailable. Search for a supported stock.';
  if (status === 503) return searching ? 'Could not search stocks: price storage is unavailable.' : 'Could not load prices: price storage is unavailable.';
  if (status === 422) return 'Invalid request. Check your search or range.';
  return searching ? 'Could not search stocks. Check that the API is running.' : 'Could not load prices. Check that the API is running.';
}

export default function Analysis({ symbol, onSelectSymbol, watchlist, selection, defaultRange, chartDefaults, patternHorizon = 21, patternOpen = false }) {
  const comparing = selection?.symbols.includes(symbol);
  const tickerInput = useRef(null);
  const [inputError, setInputError] = useState('');
  const [draft, setDraft] = useState({ symbol, value: symbol });
  const input = draft.symbol === symbol ? draft.value : symbol;
  function setInput(value) { setDraft({ symbol, value }); }
  // A range picked here wins; until then the saved default (or 3M) applies.
  const [chosenRange, setRange] = useState(null);
  const range = chosenRange ?? defaultRange ?? '3mo';
  const [result, setResult] = useState({ loading: true });
  const [retry, setRetry] = useState(0);
  const [searchRequest, setSearchRequest] = useState(null);
  const [search, setSearch] = useState(null);
  const [showSma, setShowSma] = useState(chartDefaults.showSma);
  const [showRsi, setShowRsi] = useState(chartDefaults.showRsi);
  const [replaying, setReplaying] = useState(false);
  const requestKey = `${symbol}:${range}:${retry}`;

  useEffect(() => {
    if (!searchRequest) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/stocks?query=${encodeURIComponent(searchRequest.query)}`, { signal: controller.signal });
        if (!response.ok) throw new Error(responseError(response.status, true));
        const matches = await response.json();
        if (active) setSearch({ matches, query: searchRequest.query });
      } catch (error) {
        if (active) setSearch({ error: error.name === 'AbortError' ? 'Search timed out. Try again.' : error.message });
      } finally { clearTimeout(timeout); }
    }
    load();
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [searchRequest]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let active = true;
    async function load() {
      try {
        const response = await fetch(`/api/stocks/${encodeURIComponent(symbol)}/prices?range=${range}`, { signal: controller.signal });
        if (!response.ok) throw new Error(responseError(response.status));
        const data = await response.json();
        if (active) setResult({ data, symbol, key: requestKey });
      } catch (error) {
        if (active) setResult({ error: error.name === 'AbortError' ? 'Request timed out. Try again.' : error.message, symbol, key: requestKey });
      } finally { clearTimeout(timeout); }
    }
    load();
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [symbol, range, retry, requestKey]);

  function reload() { setResult({ loading: true, symbol }); }
  function closeSearch() {
    setSearch(null);
    setSearchRequest(null);
    tickerInput.current?.focus();
  }
  function clearSearch() {
    setInput('');
    setInputError('');
    closeSearch();
  }
  function handleSearchKeys(event) {
    if (event.key !== 'Escape' || !search) return;
    event.preventDefault();
    closeSearch();
  }
  function startSearch(event) {
    event.preventDefault();
    const query = input.trim();
    if (!query) {
      closeSearch();
      setInputError('Enter a ticker symbol or company name.');
      return;
    }
    setInputError('');
    setSearch({ loading: true });
    setSearchRequest({ query });
  }
  function openStock(next) {
    reload();
    onSelectSymbol(next);
    setInput(next);
    setInputError('');
    setSearch(null);
    setSearchRequest(null);
    setRetry(value => value + 1);
  }
  const loadingPrices = result.loading || result.key !== requestKey;
  const data = loadingPrices ? null : result.data;
  const indicators = useIndicators(symbol, range, showSma || showRsi, data);
  const profile = useStockProfile(symbol);

  return (
    <section className="analysis" id="analysis" aria-labelledby="analysis-title">
      <div className="section-heading"><h1 id="analysis-title">Stock analysis</h1><span className="historical-badge">Stored daily history</span></div>
      <div className="analysis-search" onKeyDown={handleSearchKeys}>
      <form className="analysis-toolbar" onSubmit={startSearch} role="search" noValidate>
        <label className="sr-only" htmlFor="ticker">Ticker</label>
        <StockSearchInput inputRef={tickerInput} value={input} invalid={inputError}
          onChange={value => { setInput(value); setInputError(''); }} onClear={clearSearch} onSelect={openStock} />
        <button type="submit">Search</button>
      </form>
      <AnalysisWatchlist symbol={symbol} watchlist={watchlist} onOpen={openStock} />
      {inputError && <p id="ticker-error" role="alert" className="validation-error">{inputError}</p>}
      {search && <div className="stock-search" aria-label="Stock search results" aria-live="polite" aria-busy={Boolean(search.loading)}>
        <div className="search-results-heading">
          <span>{search.matches ? `${search.matches.length} ${search.matches.length === 1 ? 'match' : 'matches'}${search.matches.length === 50 ? ' · Refine your search to see more' : ''}` : 'Search results'}</span>
          <button type="button" onClick={closeSearch}>Close results</button>
        </div>
        {search.loading && <p>Searching stocks.</p>}
        {search.error && <div role="alert"><p>{search.error}</p><button type="button" onClick={() => { setSearch({ loading: true }); setSearchRequest({ ...searchRequest }); }}>Retry search</button></div>}
        {search.matches?.length === 0 && <p>No matching stocks for &ldquo;{search.query}&rdquo;. Try another ticker or company name.</p>}
        {search.matches?.length > 0 && <ul>{search.matches.map(stock => <li key={stock.symbol}><button type="button" onClick={() => openStock(stock.symbol)}>{stock.symbol} <span>{stock.name}</span></button></li>)}</ul>}
      </div>}
      </div>
      {profile.data && <p className="stock-context">
        <strong>{profile.data.company_name || 'Company name not yet reviewed'}</strong>
        <span>{profile.data.sector ? `${profile.data.sector} · ${profile.data.sub_industry}` : 'Sector unknown'}</span>
        <a href="#/methodology">Sector source</a>
      </p>}
      <div className="chart-card">
      <div className="chart-toolbar"><span>Price & volume <span className="muted">· USD</span></span><fieldset><legend className="sr-only">Price history range</legend>{ranges.map(([value, label]) => <button key={value} type="button" aria-pressed={range === value} onClick={() => { if (range !== value) { reload(); setRange(value); } }}>{label}</button>)}</fieldset></div>
      <div aria-live="polite" aria-busy={Boolean(loadingPrices)}>
        {loadingPrices && <div className="analysis-message loading-state" role="status"><span className="loading-spinner" aria-hidden="true" /><p>Loading prices.</p><div className="chart-skeleton" aria-hidden="true" /></div>}
        {result.error && !loadingPrices && <div className="analysis-message error-state" role="alert"><p>{result.error}</p><button onClick={() => { reload(); setRetry(value => value + 1); }}>Retry</button></div>}
        {data?.bars.length === 0 && <p className="analysis-message">No observations in this range.</p>}
      </div>
      {data?.bars.length > 0 && <HistoricalChart
        key={requestKey} data={data} range={range} showSma={showSma} showRsi={showRsi}
        titleAction={<WatchlistStar symbol={data.symbol} watchlist={watchlist} />} onReplayChange={setReplaying}
        aside={replaying ? null : <a className="button-link" href="#/recommendations">Find stock recommendations ↗</a>}
        onToggleSma={() => setShowSma(value => !value)} onToggleRsi={() => setShowRsi(value => !value)}
        indicators={indicators} onReload={() => { reload(); setRetry(value => value + 1); indicators.retry(); }}>
        <div className="chart-actions">
          <button type="button" onClick={() => { reload(); setRetry(value => value + 1); indicators.retry(); watchlist.retry(); }}>Refresh data</button>
          {selection && <button type="button" aria-pressed={comparing} disabled={!comparing && selection.full}
            title={!comparing && selection.full ? 'Comparison holds up to 4 stocks' : undefined}
            onClick={() => selection.toggle(symbol)}>{comparing ? `Remove ${symbol} from comparison` : `Add ${symbol} to comparison`}</button>}
          {selection?.full && !comparing && <span className="muted">Four stocks selected. Remove one in <a href={compareHash(selection.symbols)}>Compare</a>.</span>}
        </div>
      </HistoricalChart>}
      </div>
      {!replaying && data?.bars.length > 0 && <div className="pattern-launch">
        <div><h2>Historical analysis in Predictions</h2><p>Open the full graphs and similar past periods for {symbol}.</p></div>
        <div className="pattern-launch-links">{[5, 21].map(h => <a className="button-link primary-link" key={h} href={patternHash(symbol, h)}>{h}-session analysis ↗</a>)}</div>
      </div>}
      {!replaying && data?.bars.length > 0 && <details className="analysis-patterns" open={patternOpen}
        onToggle={event => {
          if (event.currentTarget.open === patternOpen) return;
          window.location.hash = event.currentTarget.open ? analysisPatternHash(symbol, patternHorizon)
            : `#/analysis?symbol=${encodeURIComponent(symbol)}&horizon=${patternHorizon}`;
        }}>
        <summary>Historical patterns</summary>
        <p>See what followed similar setups over 5 trading sessions (about a week) or 21 (about a month).</p>
        {patternOpen && <PatternResults key={symbol} symbol={symbol} horizon={patternHorizon} chartHistory={data}
          onChangeHorizon={value => { window.location.hash = analysisPatternHash(symbol, value); }}
          onReloadChart={() => { reload(); setRetry(value => value + 1); indicators.retry(); }} />}
      </details>}
      {/* The delayed vendor quote is secondary to the stored history above it. */}
      <MarketQuote key={symbol} symbol={symbol} asOf={data?.as_of} replaying={replaying} />
    </section>
  );
}
