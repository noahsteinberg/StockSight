import { useEffect, useMemo, useRef, useState } from 'react';

const percent = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(2)}%`;
const axisPercent = value => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(Number(value.toFixed(2)))}%`;
const top = 14;
const left = 54;

function niceTicks(low, high) {
  const raw = (high - low) / 6;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * power).find(value => value >= raw);
  const ticks = [];
  for (let value = Math.ceil(low / step) * step; value <= high + 1e-9; value += step) ticks.push(Number(value.toFixed(6)));
  return ticks;
}

function sessionTicks(horizon) {
  return horizon <= 5 ? Array.from({ length: horizon + 1 }, (_, i) => i) : [0, 5, 10, 15, horizon];
}

// Historical outcome paths of similar past setups. Pointing at the chart picks the
// nearest session and the nearest individual period; the readout shows that period
// beside the median, the middle half and the full range at the same session.
export default function PatternChart({ data, selected, onSelect }) {
  const container = useRef(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, entry.contentRect.width)));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const compact = width < 520;
  const height = compact ? 260 : 320;
  const bottom = height - 40;
  const right = width - 18;
  const horizon = data.horizon_sessions;

  const { x, y, ticks, paths, band, median } = useMemo(() => {
    const values = data.matches.flatMap(match => match.path);
    const low = Math.min(0, ...values), high = Math.max(0, ...values);
    const padding = Math.max((high - low) * .08, .2);
    const ticks = niceTicks(low - padding, high + padding);
    const min = Math.min(ticks[0], low - padding), max = Math.max(ticks.at(-1), high + padding);
    const x = session => left + session / horizon * (right - left);
    const y = value => top + (max - value) / (max - min) * (bottom - top);
    const line = list => list.map((value, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(value).toFixed(1)}`).join('');
    const band = data.points.map(p => `${x(p.session).toFixed(1)},${y(p.upper_quartile).toFixed(1)}`)
      .concat([...data.points].reverse().map(p => `${x(p.session).toFixed(1)},${y(p.lower_quartile).toFixed(1)}`)).join(' ');
    return { x, y, ticks, band, paths: data.matches.map(match => line(match.path)), median: line(data.points.map(p => p.median)) };
  }, [data, horizon, right, bottom]);

  const focus = hover ?? (selected !== null ? { session: horizon, match: selected } : null);
  const highlighted = focus?.match ?? null;

  function pointAt(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - box.left) / box.width * width;
    const py = (event.clientY - box.top) / box.height * height;
    const session = Math.max(0, Math.min(horizon, Math.round((px - left) / (right - left) * horizon)));
    let match = 0, distance = Infinity;
    data.matches.forEach((item, index) => {
      const gap = Math.abs(y(item.path[session]) - py);
      if (gap < distance) { distance = gap; match = index; }
    });
    return { session, match, upper: py < (top + bottom) / 2 };
  }

  function keys(event) {
    const current = hover ?? { session: horizon, match: selected ?? 0 };
    // Up and Down step through periods ordered by their value at the current session.
    const order = data.matches.map((m, i) => i).sort((a, b) => data.matches[b].path[current.session] - data.matches[a].path[current.session]);
    const rank = order.indexOf(current.match);
    const moves = {
      ArrowLeft: () => ({ ...current, session: Math.max(0, current.session - 1) }),
      ArrowRight: () => ({ ...current, session: Math.min(horizon, current.session + 1) }),
      Home: () => ({ ...current, session: 0 }),
      End: () => ({ ...current, session: horizon }),
      ArrowUp: () => ({ ...current, match: order[Math.max(0, rank - 1)] }),
      ArrowDown: () => ({ ...current, match: order[Math.min(order.length - 1, rank + 1)] }),
    };
    if (event.key === 'Escape') { setHover(null); return; }
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(selected === current.match ? null : current.match); return; }
    if (!moves[event.key]) return;
    event.preventDefault();
    setHover(moves[event.key]());
  }

  const point = focus && data.points[focus.session];
  const period = focus && data.matches[focus.match];
  const atSession = focus && data.matches.map(m => m.path[focus.session]);
  const tipLeft = focus ? x(focus.session) / width * 100 : 0;

  return <div className="pattern-chart" ref={container}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" tabIndex="0"
      aria-label={`${data.matched_count} historical paths over ${horizon} stored sessions. Median ending change ${percent(data.summary.median_change_pct)}. Historical comparisons, not a forecast. Use the arrow keys to inspect sessions and periods; Enter highlights a period.`}
      onPointerMove={event => setHover(pointAt(event))} onPointerDown={event => setHover(pointAt(event))}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setHover(null); }}
      onClick={event => { const next = pointAt(event); onSelect(selected === next.match ? null : next.match); }}
      onKeyDown={keys} onBlur={() => setHover(null)}>
      {ticks.map(tick => <g key={tick} className={tick === 0 ? 'pattern-zero' : 'pattern-grid'}>
        <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} />
        <text x={left - 8} y={y(tick) + 4} textAnchor="end">{axisPercent(tick)}</text>
      </g>)}
      {!ticks.includes(0) && <g className="pattern-zero"><line x1={left} x2={right} y1={y(0)} y2={y(0)} /></g>}
      {sessionTicks(horizon).map(session => <text key={session} className="pattern-axis" x={x(session)} y={bottom + 18}
        textAnchor={session === 0 ? 'start' : session === horizon ? 'end' : 'middle'}>{session === 0 ? 'Setup' : session}</text>)}
      <text className="pattern-axis-title" x={(left + right) / 2} y={bottom + 36} textAnchor="middle">Trading sessions after the similar setup</text>
      <polygon points={band} className="pattern-band" />
      {paths.map((d, i) => <path key={data.matches[i].date} d={d}
        className={highlighted !== null && highlighted !== i ? 'pattern-path is-faded' : 'pattern-path'} />)}
      <path d={median} className="pattern-median" />
      {data.matches.map((match, i) => <circle key={match.date} cx={x(horizon)} cy={y(match.change_pct)} r={highlighted === i ? 5 : 3.5}
        className={match.change_pct > 0 ? 'pattern-end is-up' : match.change_pct < 0 ? 'pattern-end is-down' : 'pattern-end'} />)}
      {highlighted !== null && paths[highlighted] && <path d={paths[highlighted]} className="pattern-path is-active" />}
      {focus && <g className="pattern-cursor">
        <line x1={x(focus.session)} x2={x(focus.session)} y1={top} y2={bottom} />
        <circle cx={x(focus.session)} cy={y(point.median)} r="4.5" className="pattern-cursor-median" />
        <circle cx={x(focus.session)} cy={y(period.path[focus.session])} r="5" className="pattern-cursor-period" />
      </g>}
    </svg>
    {focus && <div className={`pattern-tooltip${tipLeft > 55 ? ' is-left' : ''}${focus.upper ? ' is-low' : ''}`} style={{ left: `${tipLeft}%` }} aria-live="polite">
      <strong>{focus.session === 0 ? 'At the setup' : `${focus.session} session${focus.session === 1 ? '' : 's'} later`}</strong>
      <dl>
        <div className="is-period"><dt><i aria-hidden="true" />{period.date} → {period.end_date}</dt>
          <dd>{percent(period.path[focus.session])}{focus.session < horizon && <small> · ended {percent(period.change_pct)}</small>}</dd></div>
        <div className="is-median"><dt><i aria-hidden="true" />Median</dt><dd>{percent(point.median)}</dd></div>
        <div className="is-band"><dt><i aria-hidden="true" />Middle half</dt><dd>{percent(point.lower_quartile)} to {percent(point.upper_quartile)}</dd></div>
        <div><dt>All {data.matched_count} periods</dt><dd>{percent(Math.min(...atSession))} to {percent(Math.max(...atSession))}</dd></div>
      </dl>
    </div>}
  </div>;
}
