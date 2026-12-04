import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell from '../../components/AuthShell.jsx'
import AvatarPicker from '../../components/AvatarPicker.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { authService } from '../../services/index.js'

const STEPS = ['Contact', 'Profile', 'Password', 'Photo', 'Terms']
const KEY_RULES = [
  'You are 18 or older and the details you give are true.',
  'Pasabuy connects Requesters and Travelers. Deals are between the two of you, and we are not a party to them.',
  'Payments are held and released when delivery is confirmed (or automatically 48 hours after delivery).',
  'No illegal, counterfeit or restricted items, and no harassment or scams.',
  'One account per person. Keep your password private.',
  'We use your contact details, profile and (if you verify) ID to run the service, as the Data Privacy Act of 2012 requires.',
]
const strength = (p) => { let n = 0; if (p.length >= 8) n++; if (/[A-Za-z]/.test(p) && /\d/.test(p)) n++; if (p.length >= 12) n++; if (/[^A-Za-z0-9]/.test(p)) n++; return n }

export default function Register() {
  const { register, session, logout } = useAuth(); const nav = useNavigate()
  const [step, setStep] = useState(0)
  const [method, setMethod] = useState('email'); const [value, setValue] = useState('')
  const [stage, setStage] = useState('enter') // contact step: 'enter' | 'code'
  const [code, setCode] = useState(''); const [token, setToken] = useState(''); const [verified, setVerified] = useState(false)
  const [name, setName] = useState(''); const [username, setUsername] = useState('')
  const [pw, setPw] = useState(''); const [confirm, setConfirm] = useState(''); const [show, setShow] = useState(false)
  const [avatar, setAvatar] = useState(''); const [terms, setTerms] = useState(false)
  const [error, setError] = useState(''); const [info, setInfo] = useState(''); const [demoCode, setDemoCode] = useState('')
  const [busy, setBusy] = useState(false); const [wait, setWait] = useState(0)
  const [smsOk, setSmsOk] = useState(true) // false while the server has no SMS provider set up
  useEffect(() => { authService.deliveryOptions().then((d) => setSmsOk(d?.sms !== false)).catch(() => {}) }, [])

  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t) }, [wait])
  const run = async (fn) => { setError(''); setBusy(true); try { await fn() } catch (e) { setError(e.message || 'Something went wrong. Please try again.') } finally { setBusy(false) } }
  const go = (n) => { setError(''); setStep(n) }
  const v = value.trim()

  const sendCode = (e) => {
    e?.preventDefault()
    if (method === 'email' ? !/^\S+@\S+\.\S+$/.test(v) : !/^(09|\+639)\d{9}$/.test(v.replace(/[\s()-]/g, ''))) return setError(method === 'email' ? 'Enter a valid email address.' : 'Enter a valid PH mobile number (e.g. 09171234567).')
    run(async () => {
      const r = await authService.registerStart(method, v)
      setWait(r.resendAfter || 60); setDemoCode(r.demoCode || ''); setCode(''); setStage('code')
      setInfo(`We sent a 6-digit code ${method === 'email' ? 'to' : 'by text to'} ${v}. It expires in 10 minutes.`)
    })
  }
  const verify = (e) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code.')
    run(async () => { setToken(await authService.registerVerify(method, v, code)); setVerified(true); setInfo(''); setDemoCode(''); go(1) })
  }
  const changeContact = () => { setVerified(false); setToken(''); setStage('enter'); setInfo(''); setDemoCode(''); setError(''); setCode('') }

  const toPassword = (e) => {
    e.preventDefault()
    if (name.trim().length < 2) return setError('Enter your full name.')
    if (!/^[a-z0-9._]{3,20}$/i.test(username.trim())) return setError('Username must be 3-20 letters, numbers, dots or underscores.')
    go(2)
  }
  const toPhoto = (e) => {
    e.preventDefault()
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return setError('Password needs 8+ characters with letters and numbers.')
    if (pw !== confirm) return setError('Passwords do not match.')
    go(3)
  }
  const submit = (e) => {
    e.preventDefault()
    if (!terms) return setError('Please accept the terms to continue.')
    run(async () => {
      let r; try { r = await register({ method, value: v, verifyToken: token, name: name.trim(), username: username.trim(), password: pw, confirm, terms, avatar }) } catch { r = { ok: false, error: 'Something went wrong while creating the account. Please try again.' } }
      if (!r.ok) {
        if (/username/i.test(r.error)) setStep(1); else if (/verify|already registered/i.test(r.error)) { setVerified(false); setStage('enter'); setStep(0) }
        throw new Error(r.error)
      }
      if (session) logout() // otherwise /login bounces straight back to the account that is still signed in
      nav('/login', { state: { registered: true } })
    })
  }

  const back = step > 0 && <button type="button" className="btn btn-link btn-sm text-secondary px-0" aria-label="Back" title="Back" onClick={() => go(step - 1)}><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></button>

  return (
    <AuthShell title="Create your account" wide>
      <div className="reg-steps" aria-hidden="true">{STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}</div>
      <div className="reg-meta">Step {step + 1} of {STEPS.length} · {STEPS[step]}</div>
      {session && <div className="alert alert-warning py-2 small">You are signed in as <b>{session.username}</b>. Creating an account will sign you out so you can log in with the new one.</div>}
      {info && <div className="alert alert-success py-2 small">{info}</div>}
      {demoCode && <div className="alert alert-warning py-2 small">Demo mode (no server, so nothing is sent): your code is <strong>{demoCode}</strong></div>}
      {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}

      {step === 0 && !verified && stage === 'enter' && (
        <form onSubmit={sendCode} noValidate>
          <p className="small text-secondary">Choose one way to sign up. We will send a code to confirm it is yours.</p>
          <div className="reg-seg" role="tablist">
            <button type="button" role="tab" aria-selected={method === 'email'} className={method === 'email' ? 'on' : ''} onClick={() => { setMethod('email'); setValue(''); setError('') }}>Email</button>
            <button type="button" role="tab" aria-selected={method === 'phone'} className={method === 'phone' ? 'on' : ''} onClick={() => { setMethod('phone'); setValue(''); setError('') }}>Phone number</button>
          </div>
          <label className="form-label" htmlFor="contact">{method === 'email' ? 'Email address' : 'Mobile number'}</label>
          <input id="contact" className="form-control mb-1" type={method === 'email' ? 'email' : 'tel'} inputMode={method === 'email' ? 'email' : 'tel'} autoComplete={method === 'email' ? 'email' : 'tel'} placeholder={method === 'email' ? 'you@example.com' : '09171234567'} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
          <div className="form-text mb-3">{method === 'email' ? 'We will email you a 6-digit code.' : 'We will text you a 6-digit code. Message rates may apply.'}</div>
          {method === 'phone' && !smsOk && <div className="alert alert-warning py-2 small" role="status">SMS isn't available yet. Please <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => { setMethod('email'); setValue(''); setError('') }}>use your email</button> instead.</div>}
          <button className="btn btn-dark w-100" disabled={busy || (method === 'phone' && !smsOk)}>{busy ? 'Sending…' : 'Send code'}</button>
        </form>
      )}

      {step === 0 && !verified && stage === 'code' && (
        <form onSubmit={verify} noValidate>
          <label className="form-label" htmlFor="rc">Verification code</label>
          <input id="rc" className="form-control reg-code mb-3" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
          <button className="btn btn-dark w-100" disabled={busy}>{busy ? 'Checking…' : 'Verify'}</button>
          <div className="d-flex justify-content-between small mt-3">
            <button type="button" className="btn btn-link btn-sm p-0" onClick={changeContact}>{method === 'email' ? 'Use a different email' : 'Use a different number'}</button>
            <button type="button" className="btn btn-link btn-sm p-0" disabled={busy || wait > 0} onClick={sendCode}>{wait > 0 ? `Resend in ${wait}s` : 'Resend code'}</button>
          </div>
        </form>
      )}

      {step === 0 && verified && (
        <div>
          <div className="reg-ok"><span aria-hidden="true">✓</span><div className="flex-grow-1"><div className="small text-secondary">{method === 'email' ? 'Email' : 'Number'} verified</div><strong>{v}</strong></div></div>
          <button className="btn btn-dark w-100" onClick={() => go(1)}>Continue</button>
          <div className="text-center mt-2"><button type="button" className="btn btn-link btn-sm" onClick={changeContact}>Change</button></div>
        </div>
      )}

      {step === 1 && (
        <form onSubmit={toPassword} noValidate>
          <div className="mb-3"><label className="form-label" htmlFor="rn">Full name</label><input id="rn" className="form-control" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
          <div className="mb-3"><label className="form-label" htmlFor="ru">Username</label><input id="ru" className="form-control" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} /><div className="form-text">3-20 letters, numbers, dots or underscores.</div></div>
          <button className="btn btn-dark w-100">Continue</button>{back}
        </form>
      )}

      {step === 2 && (
        <form onSubmit={toPhoto} noValidate>
          <div className="mb-3">
            <label className="form-label" htmlFor="rp">Password</label>
            <div className="input-group">
              <input id="rp" type={show ? 'text' : 'password'} className="form-control" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
              <button type="button" className="btn btn-outline-secondary" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
            </div>
            <div className="reg-strength"><i style={{ width: `${strength(pw) * 25}%`, background: ['#cf222e', '#cf222e', '#bf8700', '#1a7f37', '#1a7f37'][strength(pw)] }} /></div>
            <div className="form-text">At least 8 characters, with letters and numbers.</div>
          </div>
          <div className="mb-3"><label className="form-label" htmlFor="rc2">Confirm password</label><input id="rc2" type={show ? 'text' : 'password'} className="form-control" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          <button className="btn btn-dark w-100">Continue</button>{back}
        </form>
      )}

      {step === 3 && (
        <div>
          <AvatarPicker value={avatar} onChange={setAvatar} onError={setError} label="Add a profile photo (optional)" />
          <button className="btn btn-dark w-100" onClick={() => go(4)}>{avatar ? 'Continue' : 'Skip for now'}</button>{back}
        </div>
      )}

      {step === 4 && (
        <form onSubmit={submit} noValidate>
          <p className="small fw-semibold mb-2">The key rules, in short:</p>
          <ul className="reg-terms">{KEY_RULES.map((t) => <li key={t}>{t}</li>)}</ul>
          <p className="small mb-3"><Link to="/terms" target="_blank" rel="noopener">Read the full Terms and Privacy Policy</Link> (opens in a new tab)</p>
          <div className="form-check mb-3">
            <input id="rt" type="checkbox" className="form-check-input" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <label className="form-check-label" htmlFor="rt">I am 18 or older and I agree to the Terms and Privacy Policy</label>
          </div>
          <button className="btn btn-dark w-100" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>{back}
        </form>
      )}

      <p className="text-center small mt-3 mb-0">Already have an account? <Link to="/login">Log in</Link></p>
    </AuthShell>
  )
}
