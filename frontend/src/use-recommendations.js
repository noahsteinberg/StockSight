import { useCallback, useEffect, useState } from 'react';
import { useAccount } from './auth-context.js';
import { fetchRecommendations } from './recommendation-api.js';

export default function useRecommendations({ method, mine, query = '', sector = null, symbols = [], page = 1, enabled = true, profileRevision = '' }) {
  const account = useAccount();
  const owner = mine ? account.isAuthenticated && account.user?.sub : 'public';
  const fetchPrivate = account.authorizedFetch;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const symbolKey = symbols.join(',');
  const key = JSON.stringify([owner, method, mine, query, sector, symbolKey, page, profileRevision, attempt]);
  const listKey = JSON.stringify([owner, method, mine, query, sector, symbolKey, profileRevision, attempt]);
  const allowed = Boolean(enabled && owner);
  useEffect(() => {
    if (!allowed) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let active = true;
    fetchRecommendations({ method, mine, query, sector, symbols: symbolKey ? symbolKey.split(',') : [], page }, controller.signal, mine ? fetchPrivate : fetch)
      .then(data => { if (active) setResult({ key, listKey, data }); })
      .catch(error => { if (active) setResult({ key, error: error.name === 'AbortError' ? 'Recommendations timed out. Try again.' : error.message }); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [allowed, key, method, mine, query, sector, symbolKey, page, fetchPrivate, listKey]);
  const current = result?.key === key ? result : null;
  return { data: allowed ? current?.data ?? (result?.listKey === listKey ? result.data : null) : null, error: allowed ? current?.error : null,
    loading: allowed && !current, allowed, retry: useCallback(() => setAttempt(v => v + 1), []) };
}
