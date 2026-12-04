import { useState } from 'react'
import GEO from '../data/masbate-geo.json'

// Real Masbate map drawn from the official municipality boundaries (offline, no API). Towns with more posts are greener.
const K = 300, LNG0 = 122.84, LAT0 = 13.2, COS = Math.cos((12.45 * Math.PI) / 180)
const proj = ([lng, lat]) => [((lng - LNG0) * COS * K).toFixed(1), ((LAT0 - lat) * K).toFixed(1)]
const toPath = (g) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]).map((poly) => poly.map((ring) => 'M' + ring.map((c) => proj(c).join(' ')).join('L') + 'Z').join('')).join('')
export const TOWN_SHAPES = GEO.features.map((f) => ({ name: f.properties.name, d: toPath(f.geometry) }))
const W = Math.ceil((124.11 - LNG0) * COS * K), H = Math.ceil((LAT0 - 11.72) * K)

export default function TownMap({ counts = {}, selected = '', onPick, noun = 'post', hint = 'Tap a town', maxHeight = '56vh' }) {
  const [hover, setHover] = useState('')
  const max = Math.max(1, ...Object.values(counts))
  const shown = hover || selected
  const n = (x) => counts[x] || 0
  return (
    <div className="pb-rail-map">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ maxHeight }} role="img" aria-label="Map of Masbate province">
        {TOWN_SHAPES.map((s) => {
          const c = n(s.name); const on = selected === s.name
          return <path key={s.name} d={s.d} className={`pb-rail-town${on ? ' on' : ''}`} tabIndex={0} role="button" aria-label={`${s.name}, ${c} ${noun}${c === 1 ? '' : 's'}`} aria-pressed={on}
            style={{ fill: c ? `color-mix(in srgb, var(--gh-green) ${15 + (c / max) * 65}%, var(--gh-canvas))` : 'var(--gh-canvas)' }}
            onClick={() => onPick(s.name)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(s.name))}
            onMouseEnter={() => setHover(s.name)} onMouseLeave={() => setHover('')} onFocus={() => setHover(s.name)} onBlur={() => setHover('')} />
        })}
      </svg>
      <div className="pb-rail-tip">{shown ? <><b>{shown}</b> · {n(shown)} {noun}{n(shown) === 1 ? '' : 's'}</> : hint}</div>
    </div>
  )
}
