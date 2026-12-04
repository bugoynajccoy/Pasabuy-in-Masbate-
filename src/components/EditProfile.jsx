import { useCallback, useEffect, useRef, useState } from 'react'
import { userService } from '../services/index.js'
import { initial } from '../utils/format.js'
import { CropDialog } from './AvatarPicker.jsx'
import MapPicker from './MapPicker.jsx'
import '../styles/editprofile.css'

const Icon = ({ name, size = 'md' }) => <svg className={`bi bi-${size} align-middle`} aria-hidden="true"><use href={`/instagram-icons/sprite.svg#bi-${name}`} /></svg>

// Instagram-style Edit profile: full page on phones, centered card on desktop.
export default function EditProfile({ user, actor, onClose, onSaved }) {
  const start = useRef({ name: user.name || '', phone: user.phone || '', location: user.location || '', bio: user.bio || '', avatar: user.avatar || '' }).current
  const [f, setF] = useState(start)
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState(false); const [crop, setCrop] = useState(''); const [map, setMap] = useState(false); const [discard, setDiscard] = useState(false)
  const fileRef = useRef(null)
  const dirty = Object.keys(start).some((k) => (f[k] || '').trim() !== (start[k] || '').trim())
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))

  const tryClose = useCallback(() => { if (busy) return; dirty ? setDiscard(true) : onClose() }, [busy, dirty, onClose])
  useEffect(() => {
    const k = (e) => { if (e.key !== 'Escape' || sheet || crop || map || discard) return; tryClose() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [tryClose, sheet, crop, map, discard])
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev } }, [])

  const choose = (e) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
    if (!file.type.startsWith('image/')) return setErr('Please choose an image file.')
    if (file.size > 20 * 1024 * 1024) return setErr('That image is too large. Choose one under 20 MB.')
    setErr(''); setSheet(false); setCrop(URL.createObjectURL(file))
  }
  const closeCrop = () => { URL.revokeObjectURL(crop); setCrop('') }

  const save = async (e) => {
    e?.preventDefault(); if (busy || !dirty) return
    setErr(''); setBusy(true)
    try { await userService.update(actor, actor, { ...f, name: f.name.trim(), phone: f.phone.trim() }); onSaved() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }

  return (
    <div className="ep-backdrop" role="dialog" aria-modal="true" aria-label="Edit profile" onMouseDown={(e) => e.target === e.currentTarget && tryClose()}>
      <form className="ep-card" onSubmit={save} noValidate>
        <header className="ep-head">
          <button type="button" className="ep-icon-btn ep-only-m" aria-label="Back" onClick={tryClose}><Icon name="chevron-left" /></button>
          <span className="ep-only-d" />
          <h2 className="ep-title">Edit profile</h2>
          <button type="submit" className="ep-done ep-only-m" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Done'}</button>
          <button type="button" className="ep-icon-btn ep-only-d" aria-label="Close" onClick={tryClose}><Icon name="x-lg" /></button>
        </header>

        <div className="ep-body">
          <div className="ep-photo">
            <button type="button" className="ep-avatar" onClick={() => setSheet(true)} aria-label="Change profile photo">
              {f.avatar ? <img src={f.avatar} alt="" /> : initial(user.username)}
            </button>
            <button type="button" className="ep-change" onClick={() => setSheet(true)}>Change photo</button>
          </div>

          <div className="ep-form">
            <label className="ep-row"><span className="ep-label">Name</span><input className="ep-input" value={f.name} onChange={set('name')} maxLength={60} placeholder="Name" disabled={!!user.verified} autoComplete="name" /></label>
            {user.verified && <div className="ep-hint"><Icon name="lock" size="sm" /> Locked to the name on your verified ID.</div>}
            <div className="ep-row"><span className="ep-label">Username</span><span className="ep-input" style={{ opacity: .6 }}>@{user.username}</span></div>
            <label className="ep-row"><span className="ep-label">Mobile</span><input className="ep-input" inputMode="tel" placeholder="09XXXXXXXXX" value={f.phone} onChange={set('phone')} autoComplete="tel" /></label>
            <div className="ep-row">
              <span className="ep-label">Location</span>
              <button type="button" className={`ep-value ${f.location ? '' : 'empty'}`} onClick={() => setMap(true)} aria-label={`Location: ${f.location || 'choose on map'}`}>
                <span>{f.location || 'Choose on map'}</span><Icon name="chevron-right" size="sm" />
              </button>
            </div>
            <label className="ep-row"><span className="ep-label">Bio</span><textarea className="ep-input" rows={3} value={f.bio} onChange={set('bio')} maxLength={160} placeholder="Bio" /></label>
            <div className="ep-count">{f.bio.length}/160</div>
          </div>
          <p className="ep-note">Your name, bio and location are visible to other Pasabuy users.</p>
          {err && <div className="ep-error" role="alert">{err}</div>}
          <div style={{ height: '1.5rem' }} />
        </div>

        <footer className="ep-foot"><button type="submit" className="ep-submit" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Submit'}</button></footer>
      </form>

      <input ref={fileRef} type="file" accept="image/*" hidden onChange={choose} />

      {sheet && (
        <div className="ep-sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="ep-sheet" role="dialog" aria-label="Change profile photo">
            <div className="ep-sheet-title">Change profile photo</div>
            <button type="button" className="ep-sheet-btn go" onClick={() => fileRef.current?.click()}>Upload photo</button>
            {f.avatar && <button type="button" className="ep-sheet-btn danger" onClick={() => { setF((p) => ({ ...p, avatar: '' })); setSheet(false) }}>Remove current photo</button>}
            <button type="button" className="ep-sheet-btn" onClick={() => setSheet(false)}>Cancel</button>
          </div>
        </div>
      )}

      {crop && <CropDialog src={crop} onCancel={closeCrop} onDone={(url) => { setF((p) => ({ ...p, avatar: url })); closeCrop() }} onError={setErr} />}
      {map && <MapPicker value={f.location} title="Location" onPick={(v) => setF((p) => ({ ...p, location: v }))} onClose={() => setMap(false)} />}

      {discard && (
        <div className="ep-sheet-bg" onMouseDown={(e) => e.target === e.currentTarget && setDiscard(false)}>
          <div className="ep-sheet" role="alertdialog" aria-label="Discard changes">
            <div className="ep-sheet-title">Discard changes?<small>Your edits won't be saved.</small></div>
            <button type="button" className="ep-sheet-btn danger" onClick={onClose}>Discard</button>
            <button type="button" className="ep-sheet-btn" onClick={() => setDiscard(false)}>Keep editing</button>
          </div>
        </div>
      )}
    </div>
  )
}
