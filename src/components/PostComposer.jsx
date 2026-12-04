import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { postService } from '../services/index.js'
import useActor from '../hooks/useActor.js'
import { useAuth } from '../context/AuthContext.jsx'
import DatePicker, { TimeOfDay, ExactTime, ymd } from './DatePicker.jsx'
import { slotHours } from '../data/masbate.js'
import PlacePicker from './PlacePicker.jsx'
import '../styles/form.css'
import { readImage, notifyPostsChanged } from '../utils/format.js'

const ComposerContext = createContext({ openComposer: () => {}, isOpen: false })
export const useComposer = () => useContext(ComposerContext)

const EMPTY = { title: '', description: '', origin: '', originPlace: '', destination: '', destinationPlace: '', budget: '', quantity: 1, neededDate: '', neededTime: 'morning', neededClock: '', serviceFee: '', spaceLeft: 1, travelDate: '', travelTime: 'morning', travelClock: '', image: '' }
const today = () => ymd(new Date())

export function Stepper({ value, onChange, label, plain = false }) {
  const n = Number(value) || 1
  // plain = same field look as the sign-up form (regular label, white bordered input, outline buttons)
  if (plain) return (
    <div className="mb-2"><label className="form-label mb-1">{label}</label>
      <div className="input-group">
        <button type="button" className="btn btn-outline-secondary px-2" onClick={() => onChange(Math.max(1, n - 1))} aria-label="Less">−</button>
        <input className="form-control pb-plain text-center" inputMode="numeric" aria-label={label} value={n} onChange={(e) => onChange(Math.max(1, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1))} />
        <button type="button" className="btn btn-outline-secondary px-2" onClick={() => onChange(n + 1)} aria-label="More">+</button>
      </div>
    </div>
  )
  return (
    <div className="mb-2"><label className="form-label pb-label mb-1">{label}</label>
      <div className="input-group pb-group">
        <button type="button" className="btn px-2" onClick={() => onChange(Math.max(1, n - 1))} aria-label="Less">−</button>
        <input className="form-control pb-qty" inputMode="numeric" aria-label={label} value={n} onChange={(e) => onChange(Math.max(1, parseInt(e.target.value.replace(/\D/g, ''), 10) || 1))} />
        <button type="button" className="btn px-2" onClick={() => onChange(n + 1)} aria-label="More">+</button>
      </div>
    </div>
  )
}
export const Money = ({ label, value, onChange, plain = false }) => plain ? (
  <div className="mb-2"><label className="form-label mb-1">{label}</label>
    <div className="input-group"><span className="input-group-text fw-bold">₱</span><input className="form-control pb-plain" inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} /></div>
  </div>
) : (
  <div className="mb-2"><label className="form-label pb-label mb-1">{label}</label>
    <div className="input-group pb-group"><span className="input-group-text fw-bold">₱</span><input className="form-control" inputMode="decimal" placeholder="0" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, ''))} /></div>
  </div>
)

// Step-by-step composer: 1 What -> 2 Route (+ price and quantity at the bottom) -> 3 When, then Post. Masbate-only places, quick date and time-of-day buttons, optional exact hour.
const STEPS = ['What', 'Route', 'When']
function Composer({ onClose, startType }) {
  const actor = useActor(); const { session } = useAuth()
  const [kind, setKind] = useState(startType) // request | trip
  const [f, setF] = useState(EMPTY); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [step, setStep] = useState(0)
  const fileRef = useRef(null)
  const put = (k) => (v) => { setError(''); setF((p) => ({ ...p, [k]: v })) }
  const on = (k) => (e) => put(k)(e.target.value)
  const req = kind === 'request'
  const kt = req ? 'neededTime' : 'travelTime'; const kc = req ? 'neededClock' : 'travelClock'; const kd = req ? 'neededDate' : 'travelDate'; const kp = req ? 'budget' : 'serviceFee'
  const setSlot = (v) => setF((p) => ({ ...p, [kt]: v, [kc]: slotHours(v).includes(p[kc]) ? p[kc] : '' }))

  const dirty = Boolean(f.title || f.description || f.image || f.origin || f.destination || f.budget || f.serviceFee)
  const close = useCallback(() => { if (busy) return; if (!done && dirty && !window.confirm('Discard this post?')) return; onClose() }, [busy, done, dirty, onClose])
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [close])

  const pickImage = async (e) => {
    const file = e.target.files?.[0]; if (!file) return
    try { setError(''); put('image')(await readImage(file)) } catch (err) { setError(err.message) }
  }
  const check = () => {
    if (step === 0 && req && !f.title.trim()) return 'Tell us what item you need.'
    if (step === 1) {
      if (!f.origin) return req ? 'Choose where to buy it from.' : 'Choose where you are leaving from.'
      if (!f.destination) return req ? 'Choose where to deliver it.' : 'Choose where you are going.'
      if (f[kp] === '' || Number.isNaN(Number(f[kp]))) return req ? 'Enter your budget (0 if not sure).' : 'Enter your service fee (0 if free).'
    }
    if (step === 2 && !f[kd]) return req ? 'Pick the date you need it by.' : 'Pick the date you are leaving.'
    return ''
  }
  const submit = async () => {
    setError(''); setBusy(true)
    try {
      await postService.create(actor, { ...f, type: kind, title: req ? f.title : `${f.origin} to ${f.destination}` })
      notifyPostsChanged(); setDone(true)
    } catch (err) { setError(err.message || 'Could not post. Please try again.') } finally { setBusy(false) }
  }
  const next = () => { const m = check(); if (m) { setError(m); return } setError(''); step < 2 ? setStep(step + 1) : submit() }
  const back = () => { setError(''); step === 0 ? close() : setStep(step - 1) }
  const seg = (k, text) => <button type="button" role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setError('') }} className={kind === k ? 'on' : ''}>{text}</button>

  return (
    <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-end align-items-md-center justify-content-center" style={{ zIndex: 2000, background: 'rgba(1,4,9,.6)' }} onMouseDown={(e) => e.target === e.currentTarget && close()} role="dialog" aria-modal="true">
      <div className="pb-sheet pb-green w-100 d-flex flex-column" style={{ maxWidth: 520, maxHeight: '94vh' }}>
        {done ? (<>
          <div className="d-flex justify-content-end p-3 pb-0"><button type="button" className="btn btn-close" aria-label="Close" onClick={onClose} /></div>
          <div className="p-4 pt-1 text-center">
            <h4 className="mb-1">{req ? 'Request posted' : 'Trip posted'}</h4>
            <p className="text-secondary mb-3">It is live on the home feed.</p>
            <button className="btn btn-dark w-100 mb-2" onClick={onClose}>See it in the feed</button>
            <button className="btn btn-outline-secondary w-100" onClick={() => { setF(EMPTY); setStep(0); setDone(false) }}>Post another</button>
          </div>
        </>) : (<>
          <div className="px-3 pt-2 pb-2" style={{ borderBottom: '1px solid var(--gh-border)' }}>
            <div className="d-flex justify-content-between align-items-center">
              <button type="button" className="btn p-2 border-0" aria-label={step === 0 ? 'Close' : 'Back'} onClick={back} disabled={busy}><svg className="bi bi-md align-middle"><use href={`/instagram-icons/sprite.svg#${step === 0 ? 'bi-x-lg' : 'bi-chevron-left'}`} /></svg></button>
              <div className="text-center"><b>{req ? 'Request an item' : 'Post a trip'}</b><small className="d-block text-secondary" style={{ lineHeight: 1 }}>Step {step + 1} of 3 · {STEPS[step]}</small></div>
              <span style={{ width: 40 }} />
            </div>
            <div className="d-flex gap-1 mt-2" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}>{STEPS.map((s, i) => <div key={s} className="flex-fill rounded-pill" style={{ height: 4, background: i <= step ? 'var(--gh-fg)' : 'var(--gh-border)', transition: 'background .25s' }} />)}</div>
          </div>

          <div className="overflow-auto p-3 flex-grow-1">
            {step === 0 && (<>
              <div className="reg-seg" role="tablist" aria-label="Post type">{seg('request', 'I need an item')}{seg('trip', "I'm traveling")}</div>
              <div className="d-flex align-items-center gap-2 mb-2">
                <div className="bg-primary text-light fw-bold rounded-circle d-flex align-items-center justify-content-center" style={{ width: 38, height: 38 }}>{(session?.username || '?')[0].toUpperCase()}</div>
                <b>{session?.username}</b>
              </div>
              {req && <div className="mb-3"><label className="form-label" htmlFor="pc-title">What item do you need?</label><input id="pc-title" className="form-control pb-plain" placeholder="Item name" value={f.title} onChange={on('title')} maxLength={80} autoFocus /></div>}
              <div className="mb-3"><label className="form-label" htmlFor="pc-desc">Details (optional)</label>
                <textarea id="pc-desc" className="form-control pb-plain" rows={3} style={{ resize: 'none' }} maxLength={500}
                  placeholder={req ? 'Brand, size, store' : 'Where are you going? What can you carry?'} value={f.description} onChange={on('description')} autoFocus={!req} /></div>
              {f.image && <div className="position-relative mb-2"><img src={f.image} alt="preview" className="w-100 rounded-3" style={{ maxHeight: 220, objectFit: 'cover' }} /><button type="button" className="btn btn-sm btn-dark position-absolute top-0 end-0 m-2 rounded-circle" aria-label="Remove photo" onClick={() => put('image')('')}>×</button></div>}
              <button type="button" className="btn btn-light btn-sm" onClick={() => fileRef.current?.click()}>{f.image ? 'Change photo' : 'Add photo (optional)'}</button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={pickImage} />
            </>)}

            {step === 1 && (<>
              <PlacePicker label={req ? 'Buy it from' : 'From'} town={f.origin} place={f.originPlace} onTown={put('origin')} onPlace={put('originPlace')} landmarkHint={req ? 'Store or landmark (optional)' : 'Landmark (optional)'} />
              <PlacePicker label={req ? 'Deliver to' : 'To'} town={f.destination} place={f.destinationPlace} onTown={put('destination')} onPlace={put('destinationPlace')} landmarkHint="Landmark (optional)" />
              <div className="pb-pq mt-3">
                <div>{req ? <Money plain label="Budget" value={f.budget} onChange={put('budget')} /> : <Money plain label="Service fee" value={f.serviceFee} onChange={put('serviceFee')} />}</div>
                <div>{req ? <Stepper plain label="Quantity" value={f.quantity} onChange={put('quantity')} /> : <Stepper plain label="Space left" value={f.spaceLeft} onChange={put('spaceLeft')} />}</div>
              </div>
            </>)}

            {step === 2 && (<>
              <DatePicker label={req ? 'Needed by' : 'Leaving on'} value={f[kd]} onChange={put(kd)} />
              <TimeOfDay label={req ? 'Time of day' : 'Leaving at'} value={f[kt]} onChange={setSlot} />
              <ExactTime slot={f[kt]} date={f[kd]} value={f[kc]} onChange={put(kc)} label={req ? 'Exact time (optional)' : 'Exact leaving time (optional)'} />
            </>)}

            {error && <div className="alert alert-danger py-2 mt-3 mb-0" role="alert">{error}</div>}
          </div>

          <div className="p-3 pt-2" style={{ borderTop: '1px solid var(--gh-border)' }}>
            <button className="btn btn-dark w-100 fw-bold py-2" type="button" onClick={next} disabled={busy}>{busy ? 'Posting…' : step < 2 ? 'Continue' : req ? 'Post request' : 'Post trip'}</button>
          </div>
        </>)}
      </div>
    </div>
  )
}

export function ComposerProvider({ children }) {
  const [open, setOpen] = useState(null) // null | 'request' | 'trip'
  // openComposer() or openComposer('trip'). Some callers pass a click event; that opens the default (request).
  const openComposer = useCallback((t) => setOpen(t === 'trip' ? 'trip' : 'request'), [])
  const close = useCallback(() => setOpen(null), [])
  // Any leftover Bootstrap trigger for #post (other pages' navbars) opens the composer instead.
  useEffect(() => {
    const h = (e) => {
      const t = e.target.closest?.('[data-bs-target="#post"],a[href="#post"]'); if (!t) return
      e.preventDefault(); e.stopPropagation(); setOpen('request')
    }
    document.addEventListener('click', h, true); return () => document.removeEventListener('click', h, true)
  }, [])
  return <ComposerContext.Provider value={{ openComposer, isOpen: !!open }}>{children}{open && <Composer key={open} startType={open} onClose={close} />}</ComposerContext.Provider>
}
