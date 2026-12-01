import { useEffect, useState } from 'react';
import PatternExplorer from './PatternExplorer.jsx';
import { fetchPatternSnapshot } from './pattern-api.js';
import { patternHash } from './pattern-route.js';

export function PatternResults({ symbol, horizon, chartHistory, onReloadChart, onChangeHorizon }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const key = `${symbol}:${attempt}`;
  const current = result?.key === key ? result : null;
  function reloadHistory() {
    onReloadChart?.();
    setAttempt(value => value + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let active = true;
    fetchPatternSnapshot(symbol, controller.signal)
      .then(data => { if (active) setResult({ key, data }); })
      .catch(error => { if (active) setResult({ key, error: error.name === 'AbortError' ? 'Stored history timed out. Try again.' : error.message }); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [symbol, key]);
  if (!current) return <div className="page-panel analysis-message" role="status">Loading stored history for {symbol}…</div>;
  if (current.error) return <div className="page-panel analysis-message" role="alert"><p>{current.error}</p>
    <button type="button" onClick={reloadHistory}>Retry stored history</button></div>;
  if (chartHistory && (chartHistory.snapshot_id !== current.data.snapshot_id || chartHistory.as_of !== current.data.as_of)) {
    return <div className="page-panel analysis-message" role="alert">
      <p>The stored history changed. Refresh the chart and patterns together.</p>
      <button type="button" onClick={reloadHistory}>Refresh chart and patterns</button>
    </div>;
  }
  return <PatternExplorer symbol={symbol} horizon={horizon} history={current.data}
    onChangeHorizon={onChangeHorizon || (value => { window.location.hash = patternHash(symbol, value); })}
    onReloadHistory={reloadHistory} />;
}
