import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell from '../../components/AuthShell.jsx'
import { authService } from '../../services/index.js'

// Three steps: 1) enter email or mobile number -> a 6-digit code is emailed / texted  2) enter the code  3) choose a new password.
export default function ForgotPassword() {
  const nav = useNavigate()
  const [step, setStep] = useState('email') // 'email' | 'code' | 'password'
  const [contact, setContact] = useState(''); const [code, setCode] = useState('')
  const [pw, setPw] = useState(''); const [confirm, setConfirm] = useState(''); const [token, setToken] = useState('')
  const [error, setError] = useState(''); const [info, setInfo] = useState(''); const [demoCode, setDemoCode] = useState('')
  const [busy, setBusy] = useState(false); const [wait, setWait] = useState(0)
  const [smsOk, setSmsOk] = useState(true) // false while the server has no SMS provider set up
  useEffect(() => { authService.deliveryOptions().then((d) => setSmsOk(d?.sms !== false)).catch(() => {}) }, [])
  const noSms = !smsOk && /^[+\d\s()-]{4,}$/.test(contact.trim()) // the box holds a phone number

  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t) }, [wait])

  const run = async (fn) => { setError(''); setBusy(true); try { await fn() } catch (err) { setError(err.message || 'Something went wrong. Please try again.') } finally { setBusy(false) } }

  const sendCode = (e) => {
    e?.preventDefault()
    const c = contact.trim()
    if (c.includes('@') ? !/^\S+@\S+\.\S+$/.test(c) : !/^(09|\+639)\d{9}$/.test(c.replace(/[\s()-]/g, ''))) return setError('Enter a valid email address or mobile number.')
    run(async () => {
      const r = await authService.forgotPassword(contact.trim())
      setWait(r.resendAfter || 60); setDemoCode(r.demoCode || ''); setCode('')
      setInfo(`If ${contact.trim()} belongs to an account, we sent it a 6-digit code. It expires in 10 minutes.`); setStep('code')
    })
  }
  const verify = (e) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError('Enter the 6-digit code we sent you.')
    run(async () => { setToken(await authService.verifyResetCode(contact.trim(), code)); setInfo(''); setStep('password') })
  }
  const reset = (e) => {
    e.preventDefault()
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return setError('Password needs 8+ characters with letters and numbers.')
    if (pw !== confirm) return setError('Passwords do not match.')
    run(async () => { await authService.resetPassword(contact.trim(), token, pw, confirm); nav('/login', { state: { reset: true }, replace: true }) })
  }

  return (
    <AuthShell title="Reset your password">
      {info && <div className="alert alert-success py-2">{info}</div>}
      {demoCode && step === 'code' && <div className="alert alert-warning py-2">Demo mode (no server, so nothing is sent): your code is <strong>{demoCode}</strong></div>}
      {error && <div className="alert alert-danger py-2">{error}</div>}

      {step === 'email' && (
        <form onSubmit={sendCode} noValidate>
          <label className="form-label" htmlFor="fp">Email or mobile number</label>
          <input id="fp" autoComplete="username" className="form-control mb-3" placeholder="you@example.com or 09171234567" value={contact} onChange={(e) => setContact(e.target.value)} />
          {noSms && <div className="alert alert-warning py-2 small" role="status">SMS isn't available yet. Please use your email address instead.</div>}
          <button className="btn btn-dark w-100" disabled={busy || noSms}>{busy ? 'Sending…' : 'Send verification code'}</button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={verify} noValidate>
          <label className="form-label" htmlFor="fpc">Verification code</label>
          <input id="fpc" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" className="form-control mb-3 text-center fs-4" style={{ letterSpacing: '0.4em' }}
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
          <button className="btn btn-dark w-100" disabled={busy}>{busy ? 'Checking…' : 'Verify code'}</button>
          <div className="d-flex justify-content-between small mt-3">
            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => { setStep('email'); setError(''); setInfo(''); setDemoCode('') }}>Use a different email or number</button>
            <button type="button" className="btn btn-link btn-sm p-0" disabled={busy || wait > 0} onClick={sendCode}>{wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}</button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={reset} noValidate>
          <div className="mb-3">
            <label className="form-label" htmlFor="np">New password</label>
            <input id="np" type="password" autoComplete="new-password" className="form-control" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            <div className="form-text">At least 8 characters, with letters and numbers.</div>
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="cp">Confirm new password</label>
            <input id="cp" type="password" autoComplete="new-password" className="form-control" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <button className="btn btn-dark w-100" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
      )}
      <p className="text-center small mt-3 mb-0"><Link to="/login" className="text-secondary" aria-label="Back to log in" title="Back to log in"><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></Link></p>
    </AuthShell>
  )
}
