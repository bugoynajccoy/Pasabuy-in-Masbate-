import { useCallback, useEffect, useRef, useState } from 'react'
import useLive from '../hooks/useLive.js'
import { verificationService, ID_TYPES } from '../services/index.js'
import { readImage, timeAgo } from '../utils/format.js'

const Icon = ({ id, size = 22, cls = '' }) => <svg className={`bi align-middle ${cls}`} style={{ width: size, height: size }} aria-hidden="true"><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>
const MAX_DATA_URL = 650_000 // service limit is 700,000 characters
const ID_ICON = { 'PhilSys National ID': 'bi-person-badge', "Driver's License": 'bi-credit-card-2-front', Passport: 'bi-person-badge', UMID: 'bi-credit-card-2-front', 'Postal ID': 'bi-credit-card-2-front', 'PRC ID': 'bi-person-badge', "Voter's ID": 'bi-person-badge', 'Other government-issued ID': 'bi-credit-card' }
const STEP_TITLES = ['Your ID', 'Photo of your ID', 'Take a selfie', 'Review & submit']

// Live camera with a guide frame. Falls back to uploading a photo when the camera is blocked or not available (e.g. non-HTTPS).
function CameraStep({ facing, guide, title, tips, value, onChange, setErr }) {
  const videoRef = useRef(null); const streamRef = useRef(null); const fileRef = useRef(null)
  const [state, setState] = useState(value ? 'done' : 'starting') // starting | live | blocked | done
  const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null }
  const start = useCallback(async () => {
    stop(); setErr('')
    if (!navigator.mediaDevices?.getUserMedia) { setState('blocked'); return }
    setState('starting')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false })
      streamRef.current = s; setState('live')
    } catch { setState('blocked') }
  }, [facing, setErr])
  useEffect(() => { if (!value) start(); return stop }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state === 'live' && videoRef.current && streamRef.current) { videoRef.current.srcObject = streamRef.current; videoRef.current.play().catch(() => {}) } }, [state])
  const snap = () => {
    const v = videoRef.current; if (!v || !v.videoWidth) return
    const scale = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight)); const c = document.createElement('canvas')
    c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
    let q = 0.85, url = c.toDataURL('image/jpeg', q); while (url.length > MAX_DATA_URL && q > 0.4) { q -= 0.1; url = c.toDataURL('image/jpeg', q) }
    if (url.length > MAX_DATA_URL) { setErr('That photo is too large. Try again with a bit more light.'); return }
    stop(); onChange(url); setState('done')
  }
  const upload = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
    try { setErr(''); stop(); onChange(await readImage(file, 1000, { maxChars: 650_000 })); setState('done') } catch (x) { setErr(x.message); if (!value) setState('blocked') }
  }
  const retake = () => { onChange(''); start() }
  const mirror = facing === 'user'
  return (
    <div>
      <h4 className="fw-bold mb-1">{title}</h4>
      <p className="text-secondary mb-3">{tips}</p>
      <div className="position-relative rounded-4 overflow-hidden bg-black d-flex align-items-center justify-content-center" style={{ aspectRatio: '3 / 4', maxHeight: '52dvh', width: '100%', margin: '0 auto' }}>
        {state === 'done' && value && <img src={value} alt={title} className="w-100 h-100" style={{ objectFit: 'cover' }} />}
        {state === 'live' && <video ref={videoRef} playsInline muted className="w-100 h-100" style={{ objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : 'none' }} />}
        {state === 'live' && <div className="position-absolute top-50 start-50 translate-middle" style={{ ...guide, border: '3px solid #fff', boxShadow: '0 0 0 100vmax rgba(0,0,0,.5)', pointerEvents: 'none' }} />}
        {state === 'starting' && <span className="text-white-50">Starting camera…</span>}
        {state === 'blocked' && <div className="text-white text-center p-4"><Icon id="bi-camera" size={36} /><div className="fw-bold mt-2">Camera isn't available</div><small className="opacity-75">Allow camera access in your browser, or upload a photo instead.</small></div>}
        {state === 'done' && <span className="position-absolute top-0 end-0 m-2 badge rounded-pill text-bg-success"><Icon id="bi-check" size={14} /> Photo added</span>}
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
      <div className="d-flex align-items-center justify-content-center gap-4 mt-3">
        <button type="button" className="btn btn-outline-secondary rounded-pill" onClick={() => fileRef.current?.click()}><Icon id="bi-image" size={18} /> Upload</button>
        {state === 'live' && <button type="button" onClick={snap} aria-label="Take photo" className="rounded-circle bg-white p-0" style={{ width: 68, height: 68, border: '5px solid var(--gh-fg)', boxShadow: '0 0 0 3px #fff inset' }} />}
        {state === 'done' && <button type="button" className="btn btn-outline-secondary rounded-pill" onClick={retake}><Icon id="bi-arrow-repeat" size={18} /> Retake</button>}
        {(state === 'blocked') && <button type="button" className="btn btn-outline-secondary rounded-pill" onClick={start}>Try camera</button>}
      </div>
    </div>
  )
}

function VerificationForm({ actor, accountName, onClose, onDone }) {
  const [f, setF] = useState({ idType: '', nameOnId: accountName || '', idImage: '', selfieImage: '', consent: false })
  const [step, setStep] = useState(0); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false)
  const set = (k, v) => { setErr(''); setF((p) => ({ ...p, [k]: v })) }
  const dirty = Boolean(f.idType || f.idImage || f.selfieImage)
  const close = useCallback(() => { if (busy) return; if (sent) return onDone(); if (dirty && !window.confirm('Leave verification? Your progress will be lost.')) return; onClose() }, [busy, sent, dirty, onClose, onDone])
  const back = () => { setErr(''); step === 0 ? close() : setStep(step - 1) }
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); window.addEventListener('keydown', k); const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev } }, [close])

  const check = () => {
    if (step === 0) { if (!f.idType) return 'Choose the ID you will use.'; if (f.nameOnId.trim().length < 2) return 'Enter your full name exactly as it appears on the ID.' }
    if (step === 1 && !f.idImage) return 'Take or upload a photo of the front of your ID.'
    if (step === 2 && !f.selfieImage) return 'Take or upload a selfie holding your ID.'
    if (step === 3 && !f.consent) return 'Please agree to the identity check to continue.'
    return ''
  }
  const next = async () => {
    const m = check(); if (m) { setErr(m); return }
    setErr(''); if (step < 3) { setStep(step + 1); return }
    setBusy(true)
    try { await verificationService.submit(actor, { ...f, nameOnId: f.nameOnId.trim() }); setSent(true) } catch (x) { setErr(x.message || 'Could not send your request. Please try again.') } finally { setBusy(false) }
  }

  const shell = { zIndex: 2000, background: 'var(--gh-canvas)', color: 'var(--gh-fg)' }
  if (sent) return (
    <div className="position-fixed top-0 start-0 w-100 d-flex flex-column align-items-center justify-content-center text-center p-4" style={{ ...shell, height: '100dvh' }} role="dialog" aria-modal="true" aria-label="Verification submitted">
      <div className="rounded-circle bg-success bg-opacity-10 text-success d-flex align-items-center justify-content-center mb-3" style={{ width: 96, height: 96 }}><Icon id="bi-check-circle-fill" size={56} /></div>
      <h3 className="fw-bold">Submitted!</h3>
      <p className="text-secondary" style={{ maxWidth: 360 }}>An admin is checking your {f.idType}. You'll get a notification once it's done. Your photos are erased as soon as a decision is made.</p>
      <button type="button" className="btn btn-dark fw-bold rounded-pill px-5 mt-2" onClick={onDone}>Done</button>
    </div>
  )

  const row = (label, value, to) => <div className="d-flex justify-content-between align-items-center py-2 border-bottom"><div><small className="text-secondary d-block">{label}</small><span className="fw-bold">{value}</span></div><button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={() => setStep(to)}>Edit</button></div>
  return (
    <div className="position-fixed top-0 start-0 w-100 d-flex flex-column" style={{ ...shell, height: '100dvh' }} role="dialog" aria-modal="true" aria-label="Verify your identity">
      <div className="px-3 pt-2" style={{ paddingTop: 'max(.5rem, env(safe-area-inset-top))' }}>
        <div className="d-flex align-items-center justify-content-between" style={{ maxWidth: 520, margin: '0 auto' }}>
          <button type="button" className="btn p-2 border-0" onClick={back} aria-label={step === 0 ? 'Close' : 'Back'} disabled={busy}><Icon id={step === 0 ? 'bi-x-lg' : 'bi-chevron-left'} size={22} /></button>
          <small className="text-secondary fw-bold">Step {step + 1} of 4</small><span style={{ width: 40 }} />
        </div>
        <div className="d-flex gap-1 mt-1" style={{ maxWidth: 520, margin: '0 auto' }} role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step + 1} aria-label={STEP_TITLES[step]}>
          {[0, 1, 2, 3].map((i) => <div key={i} className="flex-fill rounded-pill" style={{ height: 4, background: i <= step ? 'var(--gh-fg)' : 'rgba(128,128,128,.25)', transition: 'background .25s' }} />)}
        </div>
      </div>

      <div className="flex-grow-1 overflow-auto px-3 py-3">
        <div style={{ maxWidth: 520, margin: '0 auto' }}>
          {step === 0 && (<>
            <h4 className="fw-bold mb-1">Which ID will you use?</h4>
            <p className="text-secondary mb-3">Pick a government-issued ID. You'll photograph the front in the next step.</p>
            <div className="d-flex flex-column gap-2 mb-4" role="radiogroup" aria-label="ID type">
              {ID_TYPES.map((t) => { const on = f.idType === t; return (
                <button key={t} type="button" role="radio" aria-checked={on} onClick={() => set('idType', t)} className="d-flex align-items-center gap-3 text-start rounded-4 p-3" style={{ border: `2px solid ${on ? 'var(--gh-fg)' : 'var(--gh-border)'}`, background: on ? 'var(--gh-canvas)' : 'var(--gh-subtle)', color: 'var(--gh-fg)' }}>
                  <Icon id={ID_ICON[t] || 'bi-credit-card'} size={24} cls="text-secondary" /><span className="flex-grow-1 fw-semibold">{t}</span>
                  <span className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 22, height: 22, border: `2px solid ${on ? 'var(--gh-fg)' : 'rgba(128,128,128,.4)'}`, background: on ? 'var(--gh-fg)' : 'transparent', color: 'var(--gh-canvas)' }}>{on && <Icon id="bi-check" size={16} />}</span>
                </button>) })}
            </div>
            <label className="form-label fw-bold mb-1" htmlFor="vf-name">Full name on the ID</label>
            <input id="vf-name" className="form-control form-control-lg" value={f.nameOnId} onChange={(e) => set('nameOnId', e.target.value)} maxLength={100} autoComplete="name" placeholder="As printed on your ID" />
            <small className="text-secondary d-flex align-items-center gap-1 mt-3"><Icon id="bi-lock" size={14} /> Only Pasabuy admins see your photos, and they're erased once a decision is made.</small>
          </>)}
          {step === 1 && <CameraStep key="id" facing="environment" title="Photo of your ID" tips="Place the front of your ID inside the frame. Keep it flat, well lit, with every word readable." value={f.idImage} onChange={(v) => set('idImage', v)} setErr={setErr} guide={{ width: '88%', aspectRatio: '1.586', borderRadius: 14 }} />}
          {step === 2 && <CameraStep key="selfie" facing="user" title="Take a selfie" tips="Hold the same ID next to your face. Both your face and the ID must be clearly visible." value={f.selfieImage} onChange={(v) => set('selfieImage', v)} setErr={setErr} guide={{ width: '78%', aspectRatio: '3 / 4', borderRadius: '50%' }} />}
          {step === 3 && (<>
            <h4 className="fw-bold mb-1">Review &amp; submit</h4>
            <p className="text-secondary mb-3">Make sure everything is clear and readable.</p>
            {row('ID type', f.idType, 0)}{row('Name on ID', f.nameOnId.trim(), 0)}
            <div className="row g-2 my-3">
              <div className="col-6"><small className="text-secondary d-block mb-1">ID photo <button type="button" className="btn btn-sm btn-link p-0 ms-1 text-decoration-none" onClick={() => setStep(1)}>Edit</button></small><img src={f.idImage} alt="ID" className="w-100 rounded-3" style={{ aspectRatio: '1.2', objectFit: 'cover' }} /></div>
              <div className="col-6"><small className="text-secondary d-block mb-1">Selfie <button type="button" className="btn btn-sm btn-link p-0 ms-1 text-decoration-none" onClick={() => setStep(2)}>Edit</button></small><img src={f.selfieImage} alt="Selfie" className="w-100 rounded-3" style={{ aspectRatio: '1.2', objectFit: 'cover' }} /></div>
            </div>
            <div className="form-check">
              <input id="vf-consent" type="checkbox" className="form-check-input" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} />
              <label className="form-check-label small" htmlFor="vf-consent">I agree that Pasabuy admins may review these photos to confirm who I am. They are my own ID and photo.</label>
            </div>
          </>)}
          {err && <div className="alert alert-danger py-2 mt-3 mb-0" role="alert">{err}</div>}
        </div>
      </div>

      <div className="px-3 pt-2" style={{ background: 'var(--gh-canvas)', borderTop: '1px solid var(--gh-border)', paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))' }}>
        <div style={{ maxWidth: 520, margin: '0 auto' }}>
          <button type="button" className="btn btn-dark btn-lg fw-bold w-100 rounded-pill" onClick={next} disabled={busy}>{busy ? 'Submitting…' : step === 3 ? 'Submit for review' : 'Continue'}</button>
        </div>
      </div>
    </div>
  )
}

// Shown on the user's OWN profile. Hidden once they are verified (the badge says it all).
export default function VerificationPanel({ actor, accountName, onChange }) {
  const [info, setInfo] = useState(null); const [open, setOpen] = useState(false); const prev = useRef(null)
  const refresh = useCallback(async () => {
    if (!actor) return
    try { const r = await verificationService.getMine(actor); setInfo(r); if (prev.current && prev.current !== r.status) onChange?.(); prev.current = r.status } catch { setInfo(null) }
  }, [actor, onChange])
  useEffect(() => { refresh() }, [refresh])
  useLive(refresh) // picks up the admin's decision without a reload
  if (!info || info.status === 'verified') return null
  const { status, request } = info
  return (
    <>
      <div className="p-3 mt-3 rounded-4" style={{ background: 'var(--gh-subtle)', border: '1px solid var(--gh-border)' }} role="region" aria-label="Account verification">
        {status === 'pending' ? (
          <div className="d-flex justify-content-between align-items-start gap-2">
            <div><small className="text-secondary fw-bold d-block">Verification</small><span className="text-dark-emphasis">We are checking your {request?.idType || 'ID'}. You will get a notification when it is done.</span>{request?.createdAt && <small className="d-block text-secondary">Submitted {timeAgo(request.createdAt)}</small>}</div>
            <span className="badge rounded-pill border text-secondary flex-shrink-0" style={{ background: 'var(--gh-canvas)' }}>Under review</span>
          </div>
        ) : (
          <div className="d-flex justify-content-between align-items-center gap-2">
            <div>
              <small className="text-secondary fw-bold d-block">{status === 'rejected' ? 'Verification not approved' : 'Get verified'}</small>
              {status === 'rejected'
                ? <span className="text-danger">{request?.reason || 'Your ID could not be verified.'}</span>
                : <span className="text-dark-emphasis">Verified users get a badge and can approve transaction forms.</span>}
            </div>
            <button type="button" className="btn btn-dark fw-bold flex-shrink-0" onClick={() => setOpen(true)}>{status === 'rejected' ? 'Try again' : 'Verify'}</button>
          </div>
        )}
      </div>
      {open && <VerificationForm actor={actor} accountName={accountName} onClose={() => setOpen(false)} onDone={() => { setOpen(false); refresh() }} />}
    </>
  )
}
