import { useState } from 'react';
import { useAccount } from './auth-context.js';
import { sectorNames } from './explore-api.js';
import { patternHash } from './pattern-route.js';
import { WatchlistStar } from './AnalysisWatchlist.jsx';
import CompareTray, { CompareToggle } from './CompareTray.jsx';
import useRecommendations from './use-recommendations.js';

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

function PatternLinks({ symbol }) {
  return <div className="recommendation-pattern-links">{[5, 21].map(h => <a key={h} href={patternHash(symbol, h)} aria-label={`${h}-session examples for ${symbol}`}>{h}-session examples ↗</a>)}</div>;
}

function Candidate({ item, leader, method, watchlist, selection }) {
  return <li className={leader ? 'recommendation-candidate is-leading' : 'recommendation-candidate'}>
    <span className="recommendation-label">{leader ? 'Top recommendation to explore' : 'Another candidate'}{item.profile_match ? ' · Profile match' : ''}</span>
    <div className="recommendation-stock"><a href={`#/analysis?symbol=${encodeURIComponent(item.symbol)}`}><strong>{item.symbol}</strong></a>
      {watchlist && <WatchlistStar symbol={item.symbol} watchlist={watchlist} context="Recommendation" />}
      {selection && <CompareToggle symbol={item.symbol} selection={selection} context="Recommendation" />}</div>
    <p>{item.name}</p><span className="muted">{item.sector || 'Sector not reviewed'}</span>
    <div className="recommendation-metric"><strong>{method === 'momentum' ? percent(item.display_metric_pct) : `${item.display_metric_pct.toFixed(2)}%`}</strong><span>{method === 'momentum' ? '20-session price change' : 'Daily variability over 20 changes'}</span></div>
    <p>{item.reason}</p><p className="recommendation-price">{price(item.latest_close)} stored close · {item.as_of}</p>
    <PatternLinks symbol={item.symbol} />
    <a className="recommendation-source" href={item.source_url} target="_blank" rel="noopener noreferrer">{item.source}</a>
  </li>;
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

export default function Recommendations({ preferences, watchlist, selection }) {
  const account = useAccount();
  const [method, setMethod] = useState('momentum');
  const [mine, setMine] = useState(false);
  const [sector, setSector] = useState('');
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [chosenPage, setPage] = useState(null);
  const effectiveMine = mine && account.isAuthenticated;
  const filterKey = JSON.stringify([method, effectiveMine, account.user?.sub, sector, query]);
  const page = chosenPage?.key === filterKey ? chosenPage.value : 1;
  const resource = useRecommendations({ method, mine: effectiveMine, sector: effectiveMine ? null : sector, query, page, profileRevision: preferences?.data?.updated_at || '' });
  const data = resource.data;
  return <section className="app-page recommendations-page" aria-labelledby="recommendations-title">
    <div className="page-heading"><h1 id="recommendations-title">Stock recommendations</h1><span className="historical-badge">Explainable historical rules</span></div>
    <p className="recommendations-intro">Find stocks worth a closer look, see exactly why they appear, and investigate their 5- or 21-session historical examples. Use your saved sectors to personalize the shortlist.</p>
    <div className="page-panel recommendation-filters"><Controls method={method} setMethod={setMethod} mine={effectiveMine} setMine={setMine} />
      <div className="recommendation-search"><form onSubmit={e => { e.preventDefault(); setQuery(draft.trim()); }}><label htmlFor="recommendation-search">Filter by ticker or company</label><div><input id="recommendation-search" value={draft} maxLength={40} onChange={e => setDraft(e.target.value)} placeholder="Search recommendations" /><button type="submit">Apply search</button></div></form>
        <label>Sector<select disabled={effectiveMine} value={sector} onChange={e => setSector(e.target.value)}><option value="">All sectors</option>{sectorNames.map(s => <option key={s}>{s}</option>)}</select></label>
        {(query || sector) && <button type="button" onClick={() => { setQuery(''); setDraft(''); setSector(''); }}>Clear filters</button>}</div>
    </div>
    {resource.loading ? <div className="page-panel" role="status">Finding recommendations…</div> : resource.error ? <div className="page-panel" role="alert"><p>{resource.error}</p><button type="button" onClick={resource.retry}>Retry recommendations</button></div> : data && <div className="page-panel recommendation-results">
      <p className="recommendation-coverage" role="status">{data.eligible_count} eligible stocks · {data.latest_session ? `As of ${data.latest_session}` : data.reason === 'no_profile_sectors' ? 'Choose a research profile' : 'No stored session available'}{effectiveMine && data.sectors.length ? ` · Matching ${data.sectors.join(', ')}` : ''}</p>
      {data.status === 'unavailable' ? <Unavailable data={data} /> : <>
        {page === 1 && data.leading_count > 1 && <p>Several stocks tie at the displayed precision. Top labels do not imply one unique winner.</p>}
        <ol className="recommendation-grid">{data.items.map(item => <Candidate key={item.symbol} item={item} leader={data.leader_symbols.includes(item.symbol)} method={method} watchlist={watchlist} selection={selection} />)}</ol>
        {!data.items.length && <p>No results on this page. <button type="button" onClick={() => setPage({ key: filterKey, value: 1 })}>First page</button></p>}
        {data.eligible_count > 6 && <nav className="explore-pages" aria-label="Recommendation pages"><button type="button" disabled={page === 1} onClick={() => setPage({ key: filterKey, value: page - 1 })}>‹ Previous recommendations</button><span>Page {page} of {Math.ceil(data.eligible_count / 6)}</span><button type="button" disabled={page * 6 >= data.eligible_count} onClick={() => setPage({ key: filterKey, value: page + 1 })}>Next recommendations ›</button></nav>}
      </>}
      <MethodNotes />
    </div>}
    <CompareTray selection={selection} />
  </section>;
}
