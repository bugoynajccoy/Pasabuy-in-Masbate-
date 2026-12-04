import { useState } from 'react'
import { Stepper, Money } from './PostComposer.jsx'
import PlacePicker from './PlacePicker.jsx'
import DatePicker, { TimeOfDay } from './DatePicker.jsx'
import { isMasbate } from '../data/masbate.js'
import { fmtDate, peso } from '../utils/format.js'

// "Create transaction form" as 3 short steps instead of one long scroll:
//   1 Item & price  →  2 Pickup & delivery  →  3 Date, notes & review  →  Send for approval
const STEPS = ['Item & price', 'Pickup & delivery', 'Date & review']
const SLOT = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }
const Icon = ({ id }) => <svg className="bi bi-sm align-middle"><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>

export default function TransactionWizard({ post, error, onSubmit }) {
  const req = post?.type === 'request'
  const [step, setStep] = useState(0); const [stepErr, setStepErr] = useState(''); const [busy, setBusy] = useState(false)
  const [v, setV] = useState(() => ({
    item: req ? post.title || '' : '', quantity: 1, price: req && post.budget ? String(post.budget) : '',
    pickupTown: req ? post.origin || '' : '', pickupLandmark: req ? post.originPlace || '' : '',
    deliverTown: req ? post.destination || '' : '', deliverLandmark: req ? post.destinationPlace || '' : '',
    date: '', slot: 'morning', notes: '',
  }))
  const put = (k) => (x) => { setStepErr(''); setV((p) => ({ ...p, [k]: x })) }

  const check = (s) => {
    if (s === 0) {
      if (!v.item.trim()) return 'Tell them what the item is.'
      if (!(Number(v.quantity) >= 1)) return 'Quantity must be at least 1.'
      if (v.price === '' || !(Number(v.price) >= 0)) return 'Enter the price in pesos.'
    }
    if (s === 1) {
      if (!isMasbate(v.pickupTown)) return 'Choose the pickup place on the map.'
      if (!isMasbate(v.deliverTown)) return 'Choose where to deliver on the map.'
    }
    if (s === 2 && !v.date) return 'Choose a delivery date.'
    return ''
  }
  const next = () => { const e = check(step); if (e) return setStepErr(e); setStepErr(''); setStep((s) => Math.min(2, s + 1)) }
  const back = () => { setStepErr(''); setStep((s) => Math.max(0, s - 1)) }
  const submit = async () => {
    for (let s = 0; s < 3; s++) { const e = check(s); if (e) { setStep(s); return setStepErr(e) } }
    setBusy(true); try { await onSubmit(v) } finally { setBusy(false) }
  }
  const place = (t, l) => (t ? `${t}${l ? ` · ${l}` : ''}` : '—')
  const Row = ({ label, children, to }) => (
    <div className="d-flex justify-content-between align-items-start gap-3 py-2" style={{ borderBottom: '1px solid var(--gh-border-muted, var(--gh-border))' }}>
      <div className="min-w-0"><small className="text-secondary d-block">{label}</small><span className="fw-bold" style={{ overflowWrap: 'anywhere' }}>{children}</span></div>
      <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none flex-shrink-0" onClick={() => setStep(to)}>Edit</button>
    </div>
  )

  return (
    <form className="d-flex flex-column h-100" style={{ minHeight: 0 }} onSubmit={(e) => { e.preventDefault(); step < 2 ? next() : submit() }} noValidate>
      {/* progress */}
      <div className="px-1 pb-2 flex-shrink-0" aria-label={`Step ${step + 1} of 3`}>
        <div className="d-flex gap-1 mb-1">{STEPS.map((s, i) => <span key={s} className="flex-fill rounded-pill" style={{ height: 4, background: i <= step ? 'var(--gh-green)' : 'var(--gh-border)', transition: 'background .2s' }} />)}</div>
        <small className="text-secondary"><b style={{ color: 'var(--gh-fg)' }}>Step {step + 1} of 3</b> · {STEPS[step]}</small>
      </div>

      <div className="flex-grow-1 overflow-auto px-1" style={{ minHeight: 0 }}>
        {step === 0 && (
          <>
            <div className="mb-2"><label htmlFor="tfItem" className="form-label pb-label mb-1">Item</label>
              <input id="tfItem" type="text" className="form-control pb-field" placeholder="e.g. Chocolate cake, 8 inch" value={v.item} onChange={(e) => put('item')(e.target.value)} autoComplete="off" /></div>
            <div className="pb-two">
              <Stepper label="Quantity" value={v.quantity} onChange={put('quantity')} />
              <Money label="Price" value={v.price} onChange={put('price')} />
            </div>
            <small className="text-secondary">Price is the total you both agree on for the item. Payment is held safely until you confirm receipt.</small>
          </>
        )}
        {step === 1 && (
          <>
            <PlacePicker label="Pickup place" town={v.pickupTown} place={v.pickupLandmark} onTown={put('pickupTown')} onPlace={put('pickupLandmark')} landmarkHint="Store or landmark, e.g. Goldilocks (optional)" />
            <PlacePicker label="Deliver to" town={v.deliverTown} place={v.deliverLandmark} onTown={put('deliverTown')} onPlace={put('deliverLandmark')} landmarkHint="Landmark (optional)" />
          </>
        )}
        {step === 2 && (
          <>
            <DatePicker label="Delivery date" value={v.date} onChange={put('date')} />
            <TimeOfDay label="Delivery time" value={v.slot} onChange={put('slot')} />
            <div className="mb-3"><label htmlFor="tfNotes" className="form-label pb-label mb-1">Notes (optional)</label>
              <textarea id="tfNotes" className="form-control pb-field" rows="2" maxLength={300} placeholder='e.g. Write "Happy Birthday" on the cake' value={v.notes} onChange={(e) => put('notes')(e.target.value)} /></div>
            <div className="pb-card p-3 mb-2">
              <div className="fw-bold mb-1"><Icon id="bi-shield-check" /> Review</div>
              <Row label="Item" to={0}>{v.item.trim() || '—'} × {v.quantity}</Row>
              <Row label="Price" to={0}>{peso(v.price)}</Row>
              <Row label="Pickup" to={1}>{place(v.pickupTown, v.pickupLandmark)}</Row>
              <Row label="Deliver to" to={1}>{place(v.deliverTown, v.deliverLandmark)}</Row>
              <div className="py-2"><small className="text-secondary d-block">When</small><span className="fw-bold">{v.date ? `${fmtDate(v.date)} · ${SLOT[v.slot]}` : 'Choose a date above'}</span></div>
            </div>
          </>
        )}
      </div>

      <div className="flex-shrink-0 pt-2 px-1">
        {(stepErr || error) && <div className="alert alert-danger py-2 mb-2" role="alert">{stepErr || error}</div>}
        {step === 2 && <small className="text-success fw-bold d-block text-center mb-1">Only verified users can approve this form</small>}
        <div className="d-flex gap-2">
          {step > 0 && <button type="button" className="btn btn-light flex-shrink-0 px-3" aria-label="Back" title="Back" onClick={back} disabled={busy}><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></button>}
          {step < 2
            ? <button type="submit" className="btn btn-primary fw-bold flex-fill py-2">Next</button>
            : <button type="submit" className="btn btn-primary fw-bold flex-fill py-2" disabled={busy}>{busy ? 'Sending…' : 'Send for approval'}</button>}
        </div>
      </div>
    </form>
  )
}
