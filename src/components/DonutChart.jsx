import { useState } from 'react'
import ChartCard from './ChartCard.jsx'

// Dependency-free donut chart. data = [[label, n, color?], ...]
const PALETTE = ['var(--gh-attention-fg)', 'var(--gh-blue)', 'var(--gh-green)', 'var(--gh-danger)', '#8250df', '#bf3989']
const R = 70, C = 2 * Math.PI * R

export default function DonutChart({ title, subtitle, data, centerLabel = 'Total' }) {
  const [hover, setHover] = useState(null)
  const total = data.reduce((s, d) => s + d[1], 0)
  let offset = 0
  const segs = data.map((d, i) => {
    const len = total ? (d[1] / total) * C : 0
    const seg = { label: d[0], n: d[1], color: d[2] || PALETTE[i % PALETTE.length], len, offset }
    offset += len
    return seg
  })
  const active = hover !== null ? segs[hover] : null
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="donut-layout">
        <svg viewBox="0 0 180 180" className="donut-svg" role="img" aria-label={title}>
          <circle cx="90" cy="90" r={R} fill="none" stroke="var(--gh-inset)" strokeWidth="18" />
          {total > 0 && segs.map((s, i) => s.len > 0 && (
            <circle key={s.label} cx="90" cy="90" r={R} fill="none" stroke={s.color} strokeWidth={hover === i ? 22 : 18}
              strokeDasharray={`${Math.max(s.len - 3, 0.1)} ${C - Math.max(s.len - 3, 0.1)}`} strokeDashoffset={-s.offset}
              strokeLinecap="round" transform="rotate(-90 90 90)" className="donut-seg"
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
          ))}
          <text x="90" y="88" textAnchor="middle" className="donut-num">{active ? active.n : total}</text>
          <text x="90" y="108" textAnchor="middle" className="chart-tick">{active ? active.label : centerLabel}</text>
        </svg>
        <ul className="donut-legend">
          {segs.map((s, i) => (
            <li key={s.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={hover === i ? 'active' : ''}>
              <span className="dot" style={{ background: s.color }} />
              <span className="flex-grow-1 text-capitalize">{s.label}</span>
              <strong>{s.n}</strong>
              <span className="text-secondary small ms-2">{total ? Math.round((s.n / total) * 100) : 0}%</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  )
}
