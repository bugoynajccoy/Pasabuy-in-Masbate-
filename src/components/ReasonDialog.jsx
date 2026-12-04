import { useEffect, useRef, useState } from 'react'
import '../styles/adminui.css'

// Every sensitive admin action asks for a written reason first (the server also refuses without one) and the reason goes into the activity log.
export default function ReasonDialog({ title, hint, label = 'Reason', confirm = 'Confirm', danger = false, min = 3, input = 'textarea', initial = '', onConfirm, onClose }) {
  const [text, setText] = useState(initial); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const ref = useRef(null)
  const ok = text.trim().length >= min
  useEffect(() => {
    ref.current?.focus()
    const k = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); if (!busy) onClose() } }
    window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true)
  }, [busy, onClose])
  const submit = async (e) => {
    e.preventDefault(); if (!ok || busy) return
    setBusy(true); setErr('')
    try { await onConfirm(text.trim()) } catch (x) { setErr(x.message); setBusy(false) } // on success the parent closes this dialog
  }
  const Field = input === 'input' ? 'input' : 'textarea'
  return (
    <div className="ad-dialog-bg" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="ad-dialog" role="dialog" aria-modal="true" aria-label={title} onSubmit={submit}>
        <div className="fw-bold">{title}</div>
        {hint && <div className="ad-note mt-1">{hint}</div>}
        <label className="ad-note mt-2" htmlFor="ad-reason">{label}{min > 0 ? '' : ' (optional)'}</label>
        <Field id="ad-reason" ref={ref} {...(input === 'input' ? { type: 'text', maxLength: 100 } : { rows: 3, maxLength: 300 })} value={text} onChange={(e) => setText(e.target.value)} />
        {err && <div className="ad-error py-1 mb-2">{err}</div>}
        <div className="d-flex gap-2">
          <button type="button" className="ad-btn grow" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className={`ad-btn grow ${danger ? 'danger' : 'primary'}`} disabled={!ok || busy}>{busy ? 'Saving…' : confirm}</button>
        </div>
      </form>
    </div>
  )
}
