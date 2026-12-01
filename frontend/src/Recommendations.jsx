import { useRef, useState } from 'react';
import { useAccount } from './auth-context.js';
import { sectorNames } from './explore-api.js';
import { patternHash } from './pattern-route.js';
import { WatchlistStar } from './AnalysisWatchlist.jsx';
import CompareTray, { CompareToggle } from './CompareTray.jsx';
import useRecommendations from './use-recommendations.js';
import IdeaCard from './IdeaCard.jsx';

const methodName = method => method === 'momentum' ? 'recent momentum' : 'smaller historical swings';
const percent = value => `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
const price = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
const reasons = { profile_mismatch: 'Outside your saved sectors', stale_history: 'Latest session is missing', short_history: 'Fewer than 21 closes', invalid_history: 'History needs a data check', recorded_event: 'Recorded split/distribution in the window', unaligned_history: 'Observation dates do not align' };

function Controls({ method, setMethod, mine, setMine }) {
  const account = useAccount();
  return <div className="recommendation-controls">
    <label>Recommend by<select value={method} onChange={e => setMethod(e.target.value)}>
      <option value="momentum">Stronger recent momentum</option><option value="variability">Smaller historical swings</option>
    </select></label>
    <label className="recommendation-profile"><input type="checkbox" checked={mine} disabled={!account.isAuthenticated} onChange={e => setMine(e.target.checked)} />Use my saved sectors</label>
    <a href="#/preferences">{account.isAuthenticated ? 'Edit research profile' : 'Sign in to personalize'}</a>
  </div>;
}

function MethodNotes() {
  return <details className="recommendation-method"><summary>How recommendations work</summary>
    <p>Momentum ranks the percentage price change across 20 stored sessions. Smaller swings ranks the sample standard deviation of 20 daily close changes. Both require 21 valid closes through the latest stored session and exclude recorded split windows.</p>
    <p>Top means first by your chosen historical rule, not best future investment. Ties use the displayed two-decimal percentage. Saved sectors filter candidates only when you turn them on; purpose and months/years preferences do not generate forecasts.</p>
    <p>This is an explainable, rules-based research tool, not a trained AI model. The 5/21-session examples describe what happened in selected past setups. They do not predict returns or estimate a chance of profit.</p>
  </details>;
}

function Unavailable({ data }) {
  return <div className="recommendation-empty" role="status"><h3>{data.reason === 'no_profile_sectors' ? 'Choose sectors to personalize your recommendations' : data.reason === 'incomplete_comparison' ? 'We cannot choose a fair top pick yet' : 'No recommendations match these choices'}</h3>
    <p>{data.reason === 'no_profile_sectors' ? 'Save sectors in your research profile, or turn off Use my saved sectors to compare all selected stocks.' : data.reason === 'incomplete_comparison' ? 'The selected stocks need complete, aligned recent history. We have not forced a winner.' : 'Try a different sector, clear the search, or turn off your saved-sector filter.'}</p>
    {!!data.exclusions.length && <ul>{data.exclusions.slice(0, 8).map((e, i) => <li key={`${e.symbol}:${i}`}>{e.symbol}: {reasons[e.reason]}.</li>)}</ul>}
  </div>;
}

function PatternLinks({ symbol, caption }) {
  return <div className="recommendation-pattern-links">{caption && <span>{caption}</span>}{[5, 21].map(h => <a key={h} href={patternHash(symbol, h)} aria-label={`${h}-session examples for ${symbol}`}>{caption ? `${h} sessions` : `${h}-session examples ↗`}</a>)}</div>;
}

function Candidate({ item, rank, leader, method, watchlist, selection }) {
  return <IdeaCard className="recommendation-candidate" symbol={item.symbol} name={item.name} sector={item.sector} rank={rank}
    rankLabel={`Rank ${rank} by ${methodName(method)}`} leader={leader} tag={item.profile_match ? 'Your sectors' : null}
    method={method} value={item.display_metric_pct}
    actions={<>{watchlist && <WatchlistStar symbol={item.symbol} watchlist={watchlist} context="Recommendation" />}
      {selection && <CompareToggle symbol={item.symbol} selection={selection} context="Recommendation" />}</>}>
    <span className="idea-card-close"><b>{price(item.latest_close)}</b> last stored close</span>
    <PatternLinks symbol={item.symbol} caption="Past patterns" />
  </IdeaCard>;
}

function Sources({ items }) {
  const sources = [...new Map(items.map(item => [item.source_url, item.source])).entries()];
  if (!sources.length) return null;
  return <p className="recommendation-sources">Prices: {sources.map(([url, name], i) => <span key={url}>{i ? ', ' : ''}<a href={url} target="_blank" rel="noopener noreferrer">{name}</a></span>)}</p>;
}

export function CompareRecommendations({ symbols, comparison, onReload, preferences }) {
  const [method, setMethod] = useState('momentum');
  const [mine, setMine] = useState(false);
  const account = useAccount();
  const effectiveMine = mine && account.isAuthenticated;
  const resource = useRecommendations({ method, mine: effectiveMine, symbols, enabled: Boolean(comparison), profileRevision: preferences?.data?.updated_at || '' });
  const data = resource.data;
  const mismatch = data?.status === 'available' && comparison?.stocks.some(stock => data.series_revisions[stock.symbol] !== stock.series_revision || data.items.some(i => i.symbol === stock.symbol && i.as_of !== stock.as_of));
  return <section className="page-panel compare-recommendations" aria-labelledby="compare-recommendation-title">
    <div className="recommendation-heading"><div><span className="pattern-eyebrow">STOCKSIGHT RECOMMENDATIONS</span><h2 id="compare-recommendation-title">Which stock stands out?</h2></div><a href="#/recommendations">Explore more recommendations ↗</a></div>
    <Controls method={method} setMethod={setMethod} mine={effectiveMine} setMine={setMine} />
    <p className="recommendation-context">Among your {symbols.length} selected stocks, ranked by {methodName(method)}. The 20-session ranking is separate from the chart range and the 5/21-session examples.</p>
    {!comparison || resource.loading ? <p role="status">Checking the selected stocks…</p> : resource.error ? <div role="alert"><p>{resource.error}</p><button type="button" onClick={resource.retry}>Retry recommendations</button></div> : data && <>
      {mismatch ? <div role="alert"><p>Stored data changed. Refresh the chart and recommendations together.</p><button type="button" onClick={() => { onReload(); resource.retry(); }}>Refresh comparison and recommendations</button></div> : data.status === 'unavailable' ? <Unavailable data={data} /> : <>
        <div className="recommendation-verdict" role="status"><span>{data.leading_count > 1 ? 'Joint top picks' : data.eligible_count === 1 && effectiveMine ? 'Your only matching candidate' : 'Top recommendation to explore'}</span>
          <strong>{data.leader_symbols.slice(0, 4).join(' · ')}</strong><p>{data.leading_count > 1 ? 'Tied at the displayed precision; there is no unique winner.' : `Leads by ${methodName(method)} among ${data.eligible_count} eligible stocks.`}</p>
          {method === 'momentum' && data.items[0]?.momentum_pct <= 0 && <p>All eligible stocks had flat or negative momentum. This is a relative ranking, not a reason to buy.</p>}
          <small>As of {data.latest_session}{effectiveMine ? ` · Your saved sectors: ${data.sectors.join(', ')}` : ''}</small>
        </div>
        <div className="recommendation-compare-table" role="region" aria-label="Selected stock recommendation metrics" tabIndex="0">
          <table><caption className="sr-only">Historical recommendation metrics for your selected stocks</caption>
            <thead><tr><th scope="col">Stock</th><th scope="col">20-session change</th><th scope="col">Daily swings</th><th scope="col">Stored close</th><th scope="col">Investigate</th></tr></thead>
            <tbody>{data.items.map(item => <tr key={item.symbol} className={data.leader_symbols.includes(item.symbol) ? 'is-leading' : ''}>
              <th scope="row"><a href={`#/analysis?symbol=${encodeURIComponent(item.symbol)}`}>{item.symbol}</a><small>{item.name}{item.profile_match ? ' · Profile match' : ''}</small><a className="recommendation-source" href={item.source_url} target="_blank" rel="noopener noreferrer">Source ↗</a></th>
              <td>{percent(method === 'momentum' ? item.display_metric_pct : item.momentum_pct)}</td>
              <td>{(method === 'variability' ? item.display_metric_pct : item.variability_pct).toFixed(2)}%</td>
              <td>{price(item.latest_close)}</td><td><PatternLinks symbol={item.symbol} /></td>
            </tr>)}</tbody>
          </table>
        </div>
        {!!data.exclusions.length && <p className="muted">{data.exclusions.map(e => `${e.symbol}: ${reasons[e.reason]}`).join(' · ')}</p>}
      </>}
    </>}
    <MethodNotes />
  </section>;
}

export default function Recommendations({ filters, preferences, watchlist, selection }) {
  const account = useAccount();
  const { method, mine, sector, query, page } = filters;
  const resultsPanel = useRef(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const [edit, setEdit] = useState(null);
  const draft = edit?.query === query ? edit.value : query;
  function setDraft(value) { setEdit({ query, value }); }
  const effectiveMine = mine && account.isAuthenticated;
  function update(changes) {
    setPanelHeight(changes.page ? resultsPanel.current?.getBoundingClientRect().height || 0 : 0);
    const next = { ...filters, page: 1, ...changes };
    const params = new URLSearchParams();
    if (next.method === 'variability') params.set('method', next.method);
    if (next.mine) params.set('mine', '1');
    else if (next.sector) params.set('sector', next.sector);
    if (next.query) params.set('q', next.query);
    if (next.page > 1) params.set('page', String(next.page));
    // Keep this shortlist in its history entry and notify the hash-based router immediately.
    const hash = '#/recommendations' + (params.size ? '?' + params : '');
    window.history.replaceState(window.history.state, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  const resource = useRecommendations({ enabled: !mine || account.isAuthenticated, method, mine: effectiveMine, sector: effectiveMine ? null : sector, query, page, profileRevision: preferences?.data?.updated_at || '' });
  const data = resource.data;
  const shownPage = data?.page ?? page;
  return <section className="app-page recommendations-page" aria-labelledby="recommendations-title">
    <div className="page-heading"><h1 id="recommendations-title">Stock recommendations</h1><span className="historical-badge">Explainable historical rules</span></div>
    <p className="recommendations-intro">Stocks worth a closer look, ranked by a simple rule you choose. Open any card to see its chart or how similar past setups played out.</p>
    <div className="page-panel recommendation-filters"><Controls method={method} setMethod={value => update({ method: value })} mine={mine} setMine={value => update({ mine: value })} />
      <div className="recommendation-search"><form onSubmit={e => { e.preventDefault(); update({ query: draft.trim() }); }}><label htmlFor="recommendation-search">Filter by ticker or company</label><div><input id="recommendation-search" value={draft} maxLength={40} onChange={e => setDraft(e.target.value)} placeholder="Search recommendations" /><button type="submit">Apply search</button></div></form>
        <label>Sector<select disabled={mine} value={sector} onChange={e => update({ sector: e.target.value })}><option value="">All sectors</option>{sectorNames.map(s => <option key={s}>{s}</option>)}</select></label>
        {(query || sector) && <button type="button" onClick={() => { setDraft(''); update({ query: '', sector: '' }); }}>Clear filters</button>}</div>
    </div>
    {mine && !account.isAuthenticated ? <p role="status">Sign in to use your saved sectors. <button type="button" onClick={() => update({ mine: false })}>Browse all stocks</button></p> : resource.loading && !data ? <div className="page-panel" role="status">Finding recommendations…</div> : resource.error ? <div className="page-panel" role="alert"><p>{resource.error}</p><button type="button" onClick={resource.retry}>Retry recommendations</button></div> : data && <div className="page-panel recommendation-results" ref={resultsPanel} style={{ minHeight: panelHeight || undefined }} aria-busy={resource.loading}>
      <div className="recommendation-toolbar">
        <p className="recommendation-coverage" role="status"><b>{data.eligible_count} eligible stocks</b> · {data.latest_session ? `as of ${data.latest_session}` : data.reason === 'no_profile_sectors' ? 'Choose a research profile' : 'No stored session available'}{effectiveMine && data.sectors.length ? ` · Matching ${data.sectors.join(', ')}` : ''}</p>
        <button type="button" className="recommendation-refresh" disabled={resource.loading} onClick={resource.retry}>Refresh rankings</button>
      </div>
      {data.status === 'unavailable' ? <Unavailable data={data} /> : <>
        {shownPage === 1 && data.leading_count > 1 && <p>Several stocks tie at the displayed precision. Top labels do not imply one unique winner.</p>}
        <ol className="recommendation-grid">{data.items.map((item, index) => <Candidate rank={(shownPage - 1) * 6 + index + 1} key={item.symbol} item={item} leader={data.leader_symbols.includes(item.symbol)} method={method} watchlist={watchlist} selection={selection} />)}</ol>
        {!data.items.length && <p>No results on this page. <button type="button" onClick={() => update({ page: 1 })}>First page</button></p>}
        {data.eligible_count > 6 && <nav className="explore-pages" aria-label="Recommendation pages"><button type="button" disabled={resource.loading || shownPage === 1} onClick={() => update({ page: shownPage - 1 })}>‹ Previous recommendations</button><span>Page {shownPage} of {Math.ceil(data.eligible_count / 6)}</span><button type="button" disabled={resource.loading || shownPage * 6 >= data.eligible_count} onClick={() => update({ page: shownPage + 1 })}>Next recommendations ›</button></nav>}
        <Sources items={data.items} />
      </>}
      <MethodNotes />
    </div>}
    <CompareTray selection={selection} />
  </section>;
}
