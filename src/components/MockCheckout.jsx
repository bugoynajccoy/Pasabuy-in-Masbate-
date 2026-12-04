import { useEffect, useRef, useState } from 'react'
import { peso } from '../utils/format.js'

// SIMULATED wallet checkout (GCash / Maya look-alike). Nothing here is real:
//  - any mobile number, any 6-digit code and any 4-digit PIN are accepted;
//  - whatever is typed lives only in this component's state and is thrown away when it closes. It is never sent anywhere.
// The only thing that reaches the server is the final "pay" call, which records a simulated payment hold.
const BRANDS = {
  GCash: { head: 'linear-gradient(180deg,#0a7dff,#0061e0)', btn: '#007cff', btnText: '#fff', pin: 'MPIN', login: 'Log in to GCash', field: 'Mobile number', prefix: '+63', ph: '9XX XXX XXXX' },
  Maya: { head: 'linear-gradient(180deg,#121614,#1d2621)', btn: '#00d26a', btnText: '#04210f', pin: 'PIN', login: 'Log in to Maya', field: 'Mobile number', prefix: '+63', ph: '9XX XXX XXXX' },
  'Bank transfer': { head: 'linear-gradient(180deg,#0d3b8c,#082a66)', btn: '#0d3b8c', btnText: '#fff', pin: 'PIN', login: 'Log in to online banking', field: 'Account number', prefix: '', ph: 'Account number' },
}
const digits = (s) => String(s).replace(/\D/g, '')
const STEP_ORDER = ['mobile', 'otp', 'pin', 'review']

export default function MockCheckout({ method, amount, item, traveler, onPay, onClose }) {
  const b = BRANDS[method] || BRANDS.GCash
  const [step, setStep] = useState('mobile') // mobile | otp | pin | review | processing | success | failed
  const [mobile, setMobile] = useState(''); const [otp, setOtp] = useState(''); const [pin, setPin] = useState('')
  const [receipt, setReceipt] = useState(null); const [error, setError] = useState(''); const [left, setLeft] = useState(30)
  const paidAt = useRef(new Date())
  const busy = step === 'processing'

  useEffect(() => { // resend countdown on the OTP screen
    if (step !== 'otp') return undefined; setLeft(30)
    const iv = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(iv)
  }, [step])
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !busy && step !== 'success') onClose(false) }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [busy, step, onClose])

  const pay = async () => {
    setStep('processing'); setError('')
    const wait = new Promise((r) => setTimeout(r, 1600)) // looks like a real round trip
    try { const [p] = await Promise.all([onPay(method), wait]); setReceipt(p); setStep('success') }
    catch (e) { await wait; setError(e.message || 'Payment could not be completed.'); setStep('failed') }
  }
  const pressPin = (d) => {
    if (step !== 'pin') return
    setPin((cur) => { if (cur.length >= 4) return cur; const next = cur + d; if (next.length === 4) setTimeout(() => setStep('review'), 250); return next })
  }
  useEffect(() => { // physical keyboard works on the PIN screen too
    if (step !== 'pin') return undefined
    const k = (e) => { if (/^\d$/.test(e.key)) pressPin(e.key); else if (e.key === 'Backspace') setPin((c) => c.slice(0, -1)) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [step]) // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => { const i = STEP_ORDER.indexOf(step); if (i <= 0) onClose(false); else { setPin(''); setStep(STEP_ORDER[i - 1]) } }
  const btn = { background: b.btn, color: b.btnText, border: 0 }
  const masked = mobile ? `•••• ••• ${digits(mobile).slice(-3).padStart(3, '•')}` : 'your number'

  const Card = ({ children }) => <div className="bg-white rounded-4 p-3 mb-3" style={{ boxShadow: '0 1px 4px rgba(0,0,0,.08)' }}>{children}</div>
  const Row = ({ k, v, strong }) => <div className="d-flex justify-content-between gap-3 py-1"><span className="text-secondary">{k}</span><span className={`text-end ${strong ? 'fw-bold fs-5' : 'fw-semibold'}`}>{v}</span></div>
  const Primary = ({ children, ...p }) => <button type="button" className="btn w-100 fw-bold py-2 rounded-pill" style={btn} {...p}>{children}</button>
  const body = {
    mobile: (
      <>
        <h5 className="fw-bold mb-1">{b.login}</h5>
        <p className="text-secondary">Enter your {b.field.toLowerCase()} to continue.</p>
        <label className="form-label small mb-1" htmlFor="mc-mobile">{b.field}</label>
        <div className="input-group mb-3">{b.prefix && <span className="input-group-text">{b.prefix}</span>}
          <input id="mc-mobile" className="form-control form-control-lg" inputMode="numeric" autoFocus placeholder={b.ph} maxLength={16} value={mobile} onChange={(e) => setMobile(digits(e.target.value))} /></div>
        <Primary disabled={!mobile} onClick={() => setStep('otp')}>Next</Primary>
      </>
    ),
    otp: (
      <>
        <h5 className="fw-bold mb-1">Enter the 6-digit code</h5>
        <p className="text-secondary">We sent a code to {masked}. <b>Demo: type any 6 digits.</b></p>
        <input aria-label="6-digit code" className="form-control form-control-lg text-center mb-2" style={{ letterSpacing: '.6em', fontSize: '1.6rem' }} inputMode="numeric" autoFocus maxLength={6} placeholder="••••••" value={otp} onChange={(e) => setOtp(digits(e.target.value))} />
        <div className="text-center small text-secondary mb-3">{left > 0 ? `Resend code in 0:${String(left).padStart(2, '0')}` : <button type="button" className="btn btn-link p-0" onClick={() => setLeft(30)}>Resend code</button>}</div>
        <Primary disabled={otp.length < 6} onClick={() => { setPin(''); setStep('pin') }}>Confirm</Primary>
      </>
    ),
    pin: (
      <div className="text-center">
        <h5 className="fw-bold mb-1">Enter your {b.pin}</h5>
        <p className="text-secondary">4 digits. <b>Demo: any 4 digits work.</b></p>
        <div className="d-flex justify-content-center gap-3 my-3" aria-label={`${pin.length} of 4 digits entered`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className="rounded-circle" style={{ width: 16, height: 16, border: `2px solid ${b.btn}`, background: i < pin.length ? b.btn : 'transparent' }} />)}
        </div>
        <div className="d-grid mx-auto" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, maxWidth: 300 }}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => k === '' ? <span key={i} /> : (
            <button key={i} type="button" className="btn btn-light py-3 fs-4 rounded-4" aria-label={k === '⌫' ? 'Delete' : k} onClick={() => (k === '⌫' ? setPin((c) => c.slice(0, -1)) : pressPin(k))}>{k}</button>
          ))}
        </div>
      </div>
    ),
    review: (
      <>
        <h5 className="fw-bold mb-3">Review payment</h5>
        <Card>
          <Row k="Pay with" v={`${method} (${masked})`} />
          <Row k="Pay to" v="Pasabuy (held until delivery)" />
          <Row k="Item" v={item} />
        </Card>
        <Card>
          <Row k="Amount" v={peso(amount)} />
          <Row k="Service fee" v={peso(0)} />
          <hr className="my-2" />
          <Row k="Total" v={peso(amount)} strong />
        </Card>
        <p className="small text-secondary">By tapping Pay you agree the amount is held and only released after delivery is confirmed.</p>
        <Primary onClick={pay}>Pay {peso(amount)}</Primary>
      </>
    ),
    processing: (
      <div className="text-center py-5">
        <div className="spinner-border mb-3" style={{ color: b.btn, width: '3rem', height: '3rem' }} role="status" />
        <h5 className="fw-bold">Processing payment…</h5><p className="text-secondary">Please do not close this screen.</p>
      </div>
    ),
    success: (
      <div className="text-center">
        <div className="mx-auto my-3 rounded-circle d-flex align-items-center justify-content-center text-white" style={{ width: 72, height: 72, background: '#1faa59', fontSize: 40 }} aria-hidden="true">✓</div>
        <h4 className="fw-bold mb-0">Payment held</h4><div className="display-6 fw-bold my-1">{peso(amount)}</div>
        <p className="text-secondary small">Pasabuy holds it safely until you confirm receipt, or {48} hours after delivery. The traveler is paid only then.</p>
        <div className="bg-white rounded-4 p-3 text-start small mb-3" style={{ boxShadow: '0 1px 4px rgba(0,0,0,.08)' }}>
          {[['Paid via', method], ['Item', item], ['Traveler', traveler], ['Reference', receipt?.reference || '—'], ['Date', paidAt.current.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })]].map(([k, v]) => (
            <div key={k} className="d-flex justify-content-between gap-3 py-1"><span className="text-secondary">{k}</span><span className="fw-semibold text-end">{v}</span></div>))}
        </div>
        <Primary onClick={() => onClose(true)}>Done</Primary>
      </div>
    ),
    failed: (
      <div className="text-center py-4">
        <div className="mx-auto mb-3 rounded-circle d-flex align-items-center justify-content-center text-white bg-danger" style={{ width: 64, height: 64, fontSize: 34 }} aria-hidden="true">!</div>
        <h5 className="fw-bold">Payment failed</h5><p className="text-secondary">{error}</p>
        <Primary onClick={() => { setPin(''); setStep('pin') }}>Try again</Primary>
        <button type="button" className="btn btn-link mt-2" onClick={() => onClose(false)}>Close</button>
      </div>
    ),
  }[step]

  return (
    <div className="mc-root position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-center" data-bs-theme="light" style={{ zIndex: 2100, background: 'rgba(0,0,0,.6)' }} role="dialog" aria-modal="true" aria-label={`${method} payment (simulation)`}>
      <div className="bg-white d-flex flex-column w-100 h-100" style={{ background: '#fff', color: '#1c1e21', maxWidth: 440, maxHeight: 860, margin: 'auto', borderRadius: 'min(24px, 2vw)', overflow: 'hidden' }}>
        <div className="d-flex align-items-center gap-2 px-3 py-3 text-white" style={{ background: b.head, paddingTop: 'max(1rem, env(safe-area-inset-top))' }}>
          {step !== 'success' && step !== 'processing' && <button type="button" className="btn btn-sm text-white p-0 fs-4 lh-1" aria-label="Back" title="Back" onClick={back}><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></button>}
          <b className="fs-5 flex-grow-1">{method}</b>
          {step !== 'success' && !busy && <button type="button" className="btn btn-sm text-white p-0 fs-4 lh-1" aria-label="Cancel payment" onClick={() => onClose(false)}>×</button>}
        </div>
        <div className="px-3 py-1 small fw-semibold text-center" style={{ background: '#fff3cd', color: '#664d03' }}>SIMULATION. Not a real {method} screen. Never type your real PIN or OTP here.</div>
        {step !== 'success' && step !== 'failed' && (
          <div className="px-3 pt-3" style={{ background: '#f3f5f9' }}><div className="rounded-4 p-3 d-flex justify-content-between align-items-center bg-white" style={{ boxShadow: '0 1px 4px rgba(0,0,0,.08)' }}>
            <div><div className="small text-secondary">Pay to</div><div className="fw-bold">Pasabuy (held until delivery)</div></div>
            <div className="fw-bold fs-5">{peso(amount)}</div></div></div>
        )}
        <div className="p-3 flex-grow-1 overflow-auto" style={{ background: '#f3f5f9' }}>{step === 'review' || step === 'success' || step === 'failed' || step === 'processing' ? body : <Card>{body}</Card>}</div>
      </div>
    </div>
  )
}
