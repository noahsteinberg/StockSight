// One stock suggestion, shared by Recommendations and Explore's research ideas so both
// lists read the same way: rank, stock, one headline number, then actions.
function metricDisplay(method, value) {
  if (method === 'momentum') {
    return {
      text: `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}%`,
      arrow: value > 0 ? '▲' : value < 0 ? '▼' : '',
      tone: value > 0 ? 'is-up' : value < 0 ? 'is-down' : 'is-flat',
      caption: 'Price change, last 20 sessions',
    };
  }
  return { text: `${value.toFixed(2)}%`, arrow: '', tone: 'is-calm', caption: 'Typical daily swing, last 20 sessions' };
}

export default function IdeaCard({ symbol, name, sector, rank, rankLabel, leader, tag, method, value, actions, linkLabel, className = '', children }) {
  const metric = metricDisplay(method, value);
  const href = `#/analysis?symbol=${encodeURIComponent(symbol)}`;
  return <li className={`idea-card${leader ? ' is-leading' : ''}${className ? ` ${className}` : ''}`}>
    <div className="idea-card-top">
      <span className="idea-card-rank" title={rankLabel}><span className="sr-only">{rankLabel}</span><span aria-hidden="true">#{rank}</span></span>
      {leader && <span className="idea-card-badge">Top pick</span>}
      {tag && <span className="idea-card-tag">{tag}</span>}
      {actions && <span className="idea-card-actions">{actions}</span>}
    </div>
    <a className="idea-card-symbol" href={href} aria-label={linkLabel}>{symbol}</a>
    <p className="idea-card-name" title={name}>{name}</p>
    <span className="idea-card-sector">{sector || 'Sector not reviewed'}</span>
    <div className={`idea-card-metric ${metric.tone}`}>
      <strong>{metric.arrow && <span aria-hidden="true">{metric.arrow} </span>}{metric.text}</strong>
      <span>{metric.caption}</span>
    </div>
    {children && <div className="idea-card-footer">{children}</div>}
  </li>;
}
