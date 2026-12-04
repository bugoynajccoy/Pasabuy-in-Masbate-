import { useState } from 'react'
import ChartCard from './ChartCard.jsx'

// Dependency-free column chart: rounded bars, gridlines, value labels, hover highlight.
// Same props as before: <BarChart title data={[[label, n], ...]} />
export default function BarChart({ title, subtitle, data, color = 'var(--gh-green)' }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(...data.map((d) => d[1]), 1)
  const total = data.reduce((s, d) => s + d[1], 0)
  return (
    <ChartCard title={title} subtitle={subtitle} badge={`Total ${total}`}>
      <div className="col-chart" onMouseLeave={() => setHover(null)}>
        <div className="col-chart-grid" aria-hidden="true">
          {[1, 0.75, 0.5, 0.25, 0].map((t) => <span key={t}><em>{Math.round(max * t)}</em></span>)}
        </div>
        <div className="col-chart-bars">
          {data.map(([label, n], i) => (
            <div className={`col-bar-wrap${hover !== null && hover !== i ? ' dim' : ''}`} key={label}
              onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${label}: ${n}`}>
              <div className="col-bar-val">{n}</div>
              <div className="col-bar" style={{ height: `calc((100% - 20px) * ${n / max})`, background: color, animationDelay: `${i * 60}ms` }} />
              <div className="col-bar-label">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}
