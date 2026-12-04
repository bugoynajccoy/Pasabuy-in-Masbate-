import { useId, useState } from 'react'
import ChartCard from './ChartCard.jsx'

// Dependency-free smooth area/line chart (SVG) with hover tooltip.
const W = 520, H = 220, P = { t: 16, r: 16, b: 28, l: 36 }

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1)))
  return Math.ceil(v / p / 2) * 2 * p || 1
}

// Monotone-ish smoothing via Catmull-Rom -> Bezier
function smooth(pts) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d
}

export default function AreaChart({ title, subtitle, data, color = 'var(--gh-blue)' }) {
  const gid = useId().replace(/:/g, '')
  const [hover, setHover] = useState(null)
  const max = niceMax(Math.max(...data.map((d) => d[1]), 1))
  const iw = W - P.l - P.r, ih = H - P.t - P.b
  const x = (i) => P.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw)
  const y = (v) => P.t + ih - (v / max) * ih
  const pts = data.map((d, i) => [x(i), y(d[1])])
  const line = smooth(pts)
  const area = `${line} L${x(data.length - 1)},${P.t + ih} L${x(0)},${P.t + ih} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t))
  const first = data[0]?.[1] ?? 0, last = data[data.length - 1]?.[1] ?? 0
  const delta = first ? Math.round(((last - first) / first) * 100) : null

  return (
    <ChartCard title={title} subtitle={subtitle} badge={delta !== null ? `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%` : null}>
      <div className="chart-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="chart-tick">{t}</text>
            </g>
          ))}
          <path d={area} fill={`url(#${gid})`} className="chart-area" />
          <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" className="chart-line" />
          {hover !== null && <line x1={pts[hover][0]} x2={pts[hover][0]} y1={P.t} y2={P.t + ih} className="chart-cursor" />}
          {data.map((d, i) => (
            <g key={d[0]}>
              <text x={pts[i][0]} y={H - 8} textAnchor="middle" className="chart-tick">{d[0]}</text>
              <circle cx={pts[i][0]} cy={pts[i][1]} r={hover === i ? 6 : 4} fill="var(--gh-canvas)" stroke={color} strokeWidth="2.5" className="chart-dot" />
              <rect x={pts[i][0] - iw / data.length / 2} y={P.t} width={iw / data.length} height={ih} fill="transparent"
                onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onTouchStart={() => setHover(i)} />
            </g>
          ))}
        </svg>
        {hover !== null && (
          <div className="chart-tip" style={{ left: `${(pts[hover][0] / W) * 100}%`, top: `${(pts[hover][1] / H) * 100}%` }}>
            <div className="small text-secondary">{data[hover][0]}</div>
            <strong>{data[hover][1]}</strong>
          </div>
        )}
      </div>
    </ChartCard>
  )
}
