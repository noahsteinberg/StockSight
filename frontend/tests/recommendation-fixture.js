// Synthetic contract data only. Never imported by application code.
export function recommendationFixture({ method = 'momentum', tie = false, mine = false, catalog = false } = {}) {
  const items = ['AAPL', 'MSFT'].map((symbol, index) => ({ symbol, name: `Synthetic ${symbol}`,
    sector: 'Information Technology', as_of: '2026-11-25', calculation_start: '2026-11-05',
    series_revision: `test-${symbol}`, latest_close: 110 + index * 10,
    source: 'Synthetic test only', source_url: 'https://example.test', adjustment: 'test only',
    momentum_pct: tie ? 10 : 10 + index * 10, variability_pct: tie ? .2 : .2 + index * .4,
    reason: 'Synthetic observed metric, not market data.', profile_match: mine,
  })).map(i => ({ ...i, metric_pct: method === 'momentum' ? i.momentum_pct : i.variability_pct,
    display_metric_pct: Number((method === 'momentum' ? i.momentum_pct : i.variability_pct).toFixed(2)) }));
  items.sort((a,b) => (method === 'momentum' ? b.display_metric_pct-a.display_metric_pct : a.display_metric_pct-b.display_metric_pct) || a.symbol.localeCompare(b.symbol));
  const leaders = items.filter(i => i.display_metric_pct === items[0].display_metric_pct).map(i => i.symbol);
  return { calculation_version: 'historical-recommendations-v1', method, scope: catalog ? 'catalog' : 'comparison',
    requested_symbols: catalog ? [] : ['AAPL','MSFT'], profile_applied: mine,
    sectors: mine ? ['Information Technology'] : [], latest_session: '2026-11-25', status: 'available', reason: null,
    matching_count: 2, eligible_count: 2, page: 1, page_size: 6, leading_count: leaders.length, leader_symbols: leaders,
    series_revisions: {AAPL:'test-AAPL',MSFT:'test-MSFT'}, items, exclusions: [] };
}

export function comparisonFixture() {
  const dates=Array.from({length:21},(_,i)=>`2026-11-${String(i+5).padStart(2,'0')}`);
  return { range:'1y',requested_sessions:252,common_sessions:21,start:dates[0],end:dates.at(-1),
    aligned_to_shared_cutoff:false,dates,stocks:['AAPL','MSFT'].map((symbol,i)=>({symbol,name:`Synthetic ${symbol}`,
      as_of:dates.at(-1),last_close:110+i*10,series_revision:`test-${symbol}`,start_close:100,end_close:110+i*10,
      period_change_pct:10+i*10,metric_status:'ok',split_events:[],indexed:dates.map((_,j)=>100+(i+1)*j/2)})) };
}
