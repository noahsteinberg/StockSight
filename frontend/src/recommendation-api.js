import { sectorNames } from './explore-api.js';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const count = value => Number.isInteger(value) && value >= 0;
const symbol = value => typeof value === 'string' && /^[A-Z][A-Z0-9.^=-]{0,15}$/.test(value);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
const unique = values => Array.isArray(values) && new Set(values).size === values.length;
const excluded = ['profile_mismatch', 'stale_history', 'short_history', 'invalid_history', 'recorded_event', 'unaligned_history'];

export function parseRecommendations(body, { method, mine, symbols = [], page = 1 }) {
  const fail = () => { throw new Error('Recommendation data was incomplete or inconsistent. Try again.'); };
  if (!body || body.calculation_version !== 'historical-recommendations-v1' ||
      !['momentum', 'variability'].includes(method) || body.method !== method ||
      body.scope !== (symbols.length ? 'comparison' : 'catalog') || body.profile_applied !== mine ||
      !unique(body.requested_symbols) || body.requested_symbols.join(',') !== symbols.join(',') ||
      !unique(body.sectors) || body.sectors.some(s => !sectorNames.includes(s)) ||
      (body.latest_session !== null && !date(body.latest_session)) || body.page !== page || body.page_size !== 6 ||
      ![body.matching_count, body.eligible_count, body.leading_count].every(count) ||
      body.eligible_count > body.matching_count || body.leading_count > body.eligible_count ||
      !unique(body.leader_symbols) || body.leader_symbols.length !== body.leading_count || !body.leader_symbols.every(symbol) ||
      !body.series_revisions || typeof body.series_revisions !== 'object' ||
      Object.entries(body.series_revisions).some(([s, revision]) => !symbol(s) || typeof revision !== 'string' || !revision) ||
      !Array.isArray(body.exclusions) || body.exclusions.some(e => !e || !symbol(e.symbol) || !excluded.includes(e.reason)) ||
      !Array.isArray(body.items) || body.items.length > 6 || !unique(body.items.map(i => i?.symbol))) fail();
  for (const [index, item] of body.items.entries()) {
    if (!item || !symbol(item.symbol) || typeof item.name !== 'string' ||
        (item.sector !== null && !sectorNames.includes(item.sector)) ||
        !date(item.as_of) || item.as_of !== body.latest_session || !date(item.calculation_start) || item.calculation_start >= item.as_of ||
        item.series_revision !== body.series_revisions[item.symbol] || !finite(item.latest_close) || item.latest_close <= 0 ||
        ![item.momentum_pct, item.variability_pct, item.metric_pct, item.display_metric_pct].every(finite) || item.variability_pct < 0 ||
        item.metric_pct !== (method === 'momentum' ? item.momentum_pct : item.variability_pct) ||
        Number(item.display_metric_pct.toFixed(2)) !== item.display_metric_pct ||
        Math.abs(item.display_metric_pct - item.metric_pct) > .00500001 ||
        typeof item.reason !== 'string' || typeof item.profile_match !== 'boolean' ||
        item.profile_match !== (mine && body.sectors.includes(item.sector)) ||
        typeof item.source !== 'string' || typeof item.adjustment !== 'string' ||
        typeof item.source_url !== 'string' || !/^https?:\/\//.test(item.source_url) ||
        (symbols.length && !symbols.includes(item.symbol))) fail();
    const previous = body.items[index - 1];
    if (previous && (method === 'momentum' ? previous.display_metric_pct < item.display_metric_pct : previous.display_metric_pct > item.display_metric_pct)) fail();
  }
  if (body.items.length !== Math.min(6, Math.max(0, body.eligible_count - (page - 1) * 6))) fail();
  if (body.status === 'available') {
    if (body.reason !== null || !body.eligible_count || !body.leading_count || !date(body.latest_session)) fail();
    if (page === 1) {
      const top = body.items[0]?.display_metric_pct;
      if (symbols.length && body.leader_symbols.some(leader => !body.items.some(item => item.symbol === leader))) fail();
      if (top === undefined || body.items.some(i => body.leader_symbols.includes(i.symbol) !== (i.display_metric_pct === top))) fail();
    }
  } else if (body.status !== 'unavailable' || !['no_profile_sectors', 'no_candidates', 'incomplete_comparison'].includes(body.reason) || body.leading_count || body.leader_symbols.length) fail();
  return body;
}

export async function fetchRecommendations(options, signal, request = fetch) {
  const { method, mine, query = '', sector, symbols = [], page = 1 } = options;
  const params = new URLSearchParams({ method, page: String(page) });
  if (query) params.set('query', query);
  if (sector && !mine) params.set('sector', sector);
  if (symbols.length) params.set('symbols', symbols.join(','));
  const response = await request(`/api/${mine ? 'me/' : ''}recommendations?${params}`, { signal });
  if (!response.ok) throw new Error([401, 403].includes(response.status) ? 'Sign in again to use your saved sectors.' :
    response.status === 404 ? 'A selected stock has no stored history.' : 'Recommendations are temporarily unavailable. Try again.');
  return parseRecommendations(await response.json(), options);
}
