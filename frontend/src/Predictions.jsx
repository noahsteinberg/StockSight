import { useState } from 'react';
import StockSearchInput from './StockSearchInput.jsx';
import { PatternResults } from './PatternResults.jsx';
import { patternHash } from './pattern-route.js';

export default function Predictions({ symbol, horizon }) {
  const [draft, setDraft] = useState({ symbol, value: symbol });
  const [error, setError] = useState('');
  const value = draft.symbol === symbol ? draft.value : symbol;
  function open(next) {
    const ticker = next.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.^=-]{0,15}$/.test(ticker)) {
      setError('Enter a ticker or choose a company from the suggestions.');
      return;
    }
    setError('');
    setDraft({ symbol: ticker, value: ticker });
    window.location.hash = patternHash(ticker, horizon);
  }
  return <section className="app-page predictions-page" aria-labelledby="predictions-title">
    <div className="page-heading"><h1 id="predictions-title">Predictions</h1><span className="historical-badge">Historical analysis</span></div>
    <p className="predictions-intro">Explore similar past periods and what followed over 5 or 21 trading sessions. These graphs describe historical outcomes, not a forecast.</p>
    <div className="page-panel prediction-request">
      <div><span className="note-label">SELECTED STOCK</span><h2>{symbol}</h2><a href={`#/analysis?symbol=${encodeURIComponent(symbol)}`}>View {symbol} analysis ↗</a></div>
      <form className="prediction-search" onSubmit={event => { event.preventDefault(); open(value); }} noValidate>
        <label htmlFor="prediction-ticker">Choose a stock</label>
        <div><StockSearchInput id="prediction-ticker" value={value} invalid={error} errorId="prediction-search-error"
          onChange={next => { setDraft({ symbol, value: next }); setError(''); }} onSelect={open}
          onClear={() => setDraft({ symbol, value: '' })} />
          <button type="submit">Open historical analysis</button></div>
        {error && <p id="prediction-search-error" className="validation-error" role="alert">{error}</p>}
      </form>
    </div>
    <PatternResults key={symbol} symbol={symbol} horizon={horizon} />
  </section>;
}
