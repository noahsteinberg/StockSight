import { useState } from 'react';
import StockSearchInput from './StockSearchInput.jsx';
import { PatternResults } from './PatternResults.jsx';
import { patternHash } from './pattern-route.js';

const tickerPattern = /^[A-Z][A-Z0-9.^=-]{0,15}$/;

export default function Predictions({ symbol, horizon }) {
  const [draft, setDraft] = useState({ symbol, value: symbol });
  const [error, setError] = useState('');
  const value = draft.symbol === symbol ? draft.value : symbol;
  const ticker = value.trim().toUpperCase();
  const canOpen = tickerPattern.test(ticker) && ticker !== symbol;
  function open(next) {
    const ticker = next.trim().toUpperCase();
    if (!tickerPattern.test(ticker)) {
      setError('Enter a ticker or choose a company from the suggestions.');
      return;
    }
    if (ticker === symbol) return;
    setError('');
    setDraft({ symbol: ticker, value: ticker });
    window.location.hash = patternHash(ticker, horizon);
  }
  return <section className="app-page predictions-page" aria-labelledby="predictions-title">
    <div className="page-heading prediction-heading"><h1 id="predictions-title">Historical patterns for {symbol}</h1>
      <a href={`#/analysis?symbol=${encodeURIComponent(symbol)}`}>View {symbol} analysis ↗</a></div>
    <form className="prediction-search" onSubmit={event => { event.preventDefault(); if (canOpen) open(value); }} noValidate>
      <label htmlFor="prediction-ticker">Choose a stock</label>
      <div><StockSearchInput id="prediction-ticker" value={value} invalid={error} errorId="prediction-search-error"
        onChange={next => { setDraft({ symbol, value: next }); setError(''); }} onSelect={open}
        onClear={() => setDraft({ symbol, value: '' })} />
        <button type="submit" disabled={!canOpen}>View patterns</button></div>
      {error && <p id="prediction-search-error" className="validation-error" role="alert">{error}</p>}
    </form>
    <PatternResults key={symbol} symbol={symbol} horizon={horizon} />
  </section>;
}
