import { useCallback, useEffect, useState } from 'react'
import { reviewService } from '../services/index.js'

// After a transaction is completed, both people can rate each other once: 1-5 stars and an optional comment.
// The rating appears on the other person's profile.
const LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
const CHIPS = ['On time', 'Friendly', 'Careful with item']
const StarIcon = () => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 2.5l2.95 6.1 6.7.9-4.9 4.65 1.2 6.65L12 17.6l-5.95 3.2 1.2-6.65-4.9-4.65 6.7-.9L12 2.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
const Stars = ({ value }) => <div className="pb-rate-row" role="img" aria-label={`${value} out of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={`pb-star static${n <= value ? ' on' : ''}`}><StarIcon /></span>)}</div>

export default function RatePanel({ t, actor, other }) {
  const [mine, setMine] = useState(undefined) // undefined = loading, null = not rated yet, object = my review
  const [stars, setStars] = useState(0); const [hover, setHover] = useState(0); const [comment, setComment] = useState('')
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const name = other?.username ? `@${other.username}` : 'them'
  const load = useCallback(async () => {
    try { const rs = await reviewService.getForUser(other.id); setMine(rs.find((r) => r.transactionId === t.id && r.reviewerId === actor) || null) } catch { setMine(null) }
  }, [other?.id, t.id, actor])
  useEffect(() => { load() }, [load])

  const submit = async () => {
    if (!stars) { setErr('Tap a star to rate.'); return }
    setErr(''); setBusy(true)
    try { await reviewService.create(actor, { transactionId: t.id, rating: stars, comment }); await load() } catch (e) { setErr(e.message); if (e.code === 'CONFLICT') load() } finally { setBusy(false) }
  }
  if (mine === undefined) return null
  if (mine) return (
    <div className="pb-rate my-2">
      <div className="pb-rate-title">You rated {name}</div>
      <Stars value={mine.rating} />
      {mine.comment && <p className="pb-rate-comment">“{mine.comment}”</p>}
      <small className="text-secondary">Thanks! Your rating shows on their profile.</small>
    </div>
  )
  const shown = hover || stars
  const toggleChip = (c) => setComment((v) => {
    const has = v.includes(c)
    const next = has ? v.replace(c, '').replace(/\s{2,}/g, ' ').trim() : `${v.trim()} ${c}`.trim()
    return next.slice(0, 300)
  })
  return (
    <div className="pb-rate my-2">
      <div className="pb-rate-title">How was {name}?</div>
      <div className="pb-rate-row" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} className={`pb-star${n <= shown ? ' on' : ''}${n === stars ? ' pop' : ''}`} aria-label={`${n} star${n > 1 ? 's' : ''}`} onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(0)} onClick={() => { setStars(n); setErr('') }}><StarIcon /></button>
        ))}
        {shown > 0 && <span className="pb-rate-word">{LABELS[shown]}</span>}
      </div>
      <div className="pb-chips" aria-label="Quick feedback">
        {CHIPS.map((c) => <button key={c} type="button" className={`pb-chip${comment.includes(c) ? ' on' : ''}`} aria-pressed={comment.includes(c)} onClick={() => toggleChip(c)}>{c}</button>)}
      </div>
      <textarea className="pb-rate-text" rows={2} maxLength={300} placeholder="Add a comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      {err && <div className="alert alert-danger py-1 mb-2">{err}</div>}
      <button type="button" className="btn btn-warning fw-bold w-100" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Submit rating'}</button>
    </div>
  )
}
