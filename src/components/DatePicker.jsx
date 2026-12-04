import { useState } from 'react'
import { fmtDate } from '../utils/format.js'
import { SLOTS, slotHours, clockLabel } from '../data/masbate.js'
import '../styles/form.css'

// Easy dates: tap Today / Tomorrow or open a small calendar. Nobody has to type mm/dd/yyyy.
// value / min are 'YYYY-MM-DD' strings (local dates), the same format the API stores.
const pad = (n) => String(n).padStart(2, '0')
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const startOfDay = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t }
const MONTH = (d) => d.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })

function shortcuts(min) {
  const t = startOfDay()
  const all = [['Today', t], ['Tomorrow', addDays(t, 1)]]
  const seen = new Set()
  return all.map(([label, d]) => [label, ymd(d)]).filter(([, v]) => v >= min && !seen.has(v) && seen.add(v))
}

export default function DatePicker({ value, onChange, min, label, clearable = false }) {
  const floor = min || ymd(startOfDay())
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => { const d = value ? new Date(`${value}T00:00:00`) : startOfDay(); d.setDate(1); return d })
  const chips = shortcuts(floor); const isChip = chips.some(([, v]) => v === value)
  const first = view.getDay(); const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const pick = (v) => { onChange(v); setOpen(false) }
  const shift = (n) => setView(new Date(view.getFullYear(), view.getMonth() + n, 1))
  const chip = (active, text, onClick, key) => <button key={key || text} type="button" onClick={onClick} className={`btn btn-sm pb-chip ${active ? 'btn-primary' : 'btn-light'}`}>{text}</button>
  return (
    <div className="mb-2">
      {label && <label className="form-label pb-label mb-1">{label}</label>}
      <div className="d-flex flex-wrap gap-1">
        {chips.map(([text, v]) => chip(value === v, text, () => pick(v)))}
        {chip(!!value && !isChip, value && !isChip ? fmtDate(value) : 'Pick date', () => setOpen((o) => !o), 'pick')}
        {clearable && value && <button type="button" className="btn btn-sm btn-link text-secondary" onClick={() => pick('')}>Clear</button>}
      </div>
      {value && <div className="small text-secondary mt-1">{fmtDate(value)}</div>}
      {open && (
        <div className="pb-card p-2 mt-2 shadow-sm" style={{ maxWidth: 300 }}>
          <div className="d-flex justify-content-between align-items-center mb-1">
            <button type="button" className="btn btn-sm btn-light" onClick={() => shift(-1)} aria-label="Previous month" disabled={ymd(new Date(view.getFullYear(), view.getMonth(), 0)) < floor}>‹</button>
            <b>{MONTH(view)}</b>
            <button type="button" className="btn btn-sm btn-light" onClick={() => shift(1)} aria-label="Next month">›</button>
          </div>
          <div className="d-grid text-center small text-secondary" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i}>{d}</div>)}</div>
          <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
            {cells.map((n, i) => {
              if (!n) return <div key={i} />
              const v = ymd(new Date(view.getFullYear(), view.getMonth(), n)); const off = v < floor; const on = v === value
              return <button key={i} type="button" disabled={off} onClick={() => pick(v)} className={`btn btn-sm p-1 ${on ? 'btn-primary' : 'btn-light'}`} style={{ opacity: off ? 0.3 : 1 }}>{n}</button>
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// Morning / Afternoon / Evening buttons instead of typing a clock time.
export function TimeOfDay({ value, onChange, label = 'Time of day' }) {
  return (
    <div className="mb-2">
      {label && <label className="form-label pb-label mb-1">{label}</label>}
      <div className="d-flex flex-wrap gap-1">
        {Object.entries(SLOTS).map(([k, s]) => (
          <button key={k} type="button" onClick={() => onChange(k)} className={`btn btn-sm pb-chip ${value === k ? 'btn-primary' : 'btn-light'}`}>{s.label}</button>
        ))}
      </div>
      {SLOTS[value] && <div className="small text-secondary mt-1">{SLOTS[value].hint}</div>}
    </div>
  )
}

// Exact hour inside the chosen time of day (optional). Hours already past are disabled when the date is today.
export function ExactTime({ slot, date, value, onChange, label = 'Exact time (optional)' }) {
  const hours = slotHours(slot); const now = new Date(); const isToday = date === ymd(now)
  const past = (h) => isToday && Number(h.slice(0, 2)) <= now.getHours()
  return (
    <div className="mb-2">
      <label className="form-label pb-label mb-1">{label}</label>
      <div className="d-flex flex-wrap gap-1">
        <button type="button" onClick={() => onChange('')} className={`btn btn-sm pb-chip ${!value ? 'btn-primary' : 'btn-light'}`}>Any time</button>
        {hours.map((h) => <button key={h} type="button" disabled={past(h)} onClick={() => onChange(h)} className={`btn btn-sm pb-chip ${value === h ? 'btn-primary' : 'btn-light'}`} style={{ opacity: past(h) ? 0.4 : 1 }}>{clockLabel(h)}</button>)}
      </div>
    </div>
  )
}
