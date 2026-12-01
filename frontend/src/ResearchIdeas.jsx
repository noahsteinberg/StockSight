import { useEffect, useRef, useState } from 'react';
import { useAccount } from './auth-context.js';
import { WatchlistStar } from './AnalysisWatchlist.jsx';
import { CompareToggle } from './CompareTray.jsx';
import IdeaCard from './IdeaCard.jsx';

function parseIdeas(body, method, page) {
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  if (!body || body.calculation_version !== 'research-ideas-v1' || body.method !== method ||
      !Number.isInteger(body.eligible_count) || !Number.isInteger(body.matching_count) ||
      body.eligible_count < 0 || body.matching_count < body.eligible_count ||
      !Array.isArray(body.items) || body.items.length > 6 ||
      body.page !== page || body.page_size !== 6 ||
      body.items.length !== Math.min(6, Math.max(0, body.eligible_count - (page - 1) * 6)) ||
      new Set(body.items.map(item => item.symbol)).size !== body.items.length ||
      body.items.some(item => !/^[A-Z][A-Z0-9.^=-]{0,15}$/.test(item.symbol) ||
        typeof item.name !== 'string' || !finite(item.metric_pct) ||
        (method === 'variability' && item.metric_pct < 0) ||
        item.as_of !== body.latest_session || typeof item.reason !== 'string' ||
        typeof item.series_revision !== 'string' || !item.series_revision)) {
    throw new Error('Research ideas were incomplete. Try again.');
  }
  return body;
}

export default function ResearchIdeas({ query, sector, mine, watchlist, selection }) {
  const account = useAccount();
  const panel = useRef(null);
  const [method, setMethod] = useState('momentum');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const owner = mine ? account.user?.sub : 'public';
  const source = JSON.stringify([query, sector, mine, owner, method]);
  const [chosenPage, setChosenPage] = useState(null);
  const page = chosenPage?.source === source ? chosenPage.value : 1;
  function choosePage(value) {
    setChosenPage({ source, value, height: panel.current?.getBoundingClientRect().height || 0 });
  }
  const panelHeight = chosenPage?.source === source ? chosenPage.height : 0;
  const key = JSON.stringify([source, page, attempt]);
  const fetchPrivate = account.authorizedFetch;
  const allowed = !mine || account.isAuthenticated;
  const current = result?.key === key ? result : null;
  const data = current?.data ?? (result?.source === source && result.attempt === attempt ? result.data : null);
  const loading = !current;
  const shownPage = data?.page ?? page;
  useEffect(() => {
    if (!allowed) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let active = true;
    const params = new URLSearchParams({ query, method, page: String(page) });
    if (!mine && sector) params.set('sector', sector);
    const path = `/api/${mine ? 'me/' : ''}research-ideas?${params}`;
    const request = mine ? fetchPrivate(path, { signal: controller.signal }) : fetch(path, { signal: controller.signal });
    request.then(async response => {
      if (!response.ok) throw new Error('Research ideas are temporarily unavailable.');
      const data = parseIdeas(await response.json(), method, page);
      if (active) setResult({ key, source, attempt, data });
    }).catch(error => {
      if (active) setResult({ key, error: error.name === 'AbortError' ? 'Research ideas timed out. Try again.' : error.message });
    }).finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [key, query, sector, mine, method, page, allowed, fetchPrivate, source, attempt]);

  return <section className="page-panel research-ideas" ref={panel} style={{ minHeight: panelHeight || undefined }} aria-busy={allowed && loading} aria-labelledby="ideas-title">
    <div className="panel-heading"><h2 id="ideas-title">Research ideas</h2>
      <label className="explore-sector-filter"><span>Find candidates by</span><select value={method} onChange={event => setMethod(event.target.value)}>
        <option value="momentum">Recent momentum</option>
        <option value="variability">Lower historical variability</option>
      </select></label></div>
    <p className="research-ideas-intro">{method === 'momentum' ? 'Biggest price moves over the last 20 sessions' : 'Calmest day-to-day prices over the last 20 sessions'}, within the search and sector filters above. Past prices only, not a forecast.</p>
    {!allowed ? <p>Sign in to use your saved sectors, or turn off Use my preferences.</p>
      : !current && !data ? <p role="status">Finding research ideas…</p>
      : current?.error ? <div role="alert"><p>{current.error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry research ideas</button></div>
      : <>
        <p role="status">{data.items.length > 0 ? `Showing ${(shownPage - 1) * 6 + 1}–${(shownPage - 1) * 6 + data.items.length} of ${data.eligible_count} research candidates` : 'No research candidates on this page'}
          {data.latest_session && ` · as of ${data.latest_session}`}.
          {data.eligible_count < data.matching_count && ` ${data.matching_count - data.eligible_count} matching stocks were excluded for earlier dates, short history, or recorded split events.`}</p>
        {!data.items.length && (shownPage > 1
          ? <p>This page has no candidates. <button type="button" onClick={() => choosePage(1)}>First ideas page</button></p>
          : <p>No candidates meet these filters and history requirements. Try another sector or clear your filters.</p>)}
        <ol className="idea-grid" start={(shownPage - 1) * 6 + 1}>{data.items.map((item, index) => {
          const rank = (shownPage - 1) * 6 + index + 1;
          return <IdeaCard key={item.symbol} symbol={item.symbol} name={item.name} sector={item.sector} rank={rank}
            rankLabel={`Rank ${rank} by ${method === 'momentum' ? 'recent momentum' : 'lower variability'}`}
            linkLabel={`Research candidate ${item.symbol} ${item.name}`} method={method} value={item.metric_pct}
            actions={<><WatchlistStar symbol={item.symbol} watchlist={watchlist} context="Research idea" /><CompareToggle symbol={item.symbol} selection={selection} context="Research idea" /></>}>
            <a className="idea-card-link" href={`#/analysis?symbol=${encodeURIComponent(item.symbol)}`}>View analysis</a>
          </IdeaCard>;
        })}</ol>
        {data.eligible_count > 6 && <nav className="explore-pages" aria-label="Research idea pages">
          <button type="button" disabled={loading || shownPage === 1} onClick={() => choosePage(shownPage - 1)}>‹ Previous ideas</button>
          <span>Page {shownPage} of {Math.ceil(data.eligible_count / 6)}</span>
          <button type="button" disabled={loading || shownPage * 6 >= data.eligible_count} onClick={() => choosePage(shownPage + 1)}>Next ideas ›</button>
        </nav>}
      </>}
    <details className="recommendation-method"><summary>How these suggestions are chosen</summary><p>Momentum measures percentage price change over 20 stored sessions. Variability measures the sample standard deviation of 20 daily percentage changes. Both require 21 valid closing prices through the newest stored date and exclude recorded split windows. These describe past prices; future returns and suitability have not been evaluated.</p></details>
  </section>;
}
