import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

// Messenger-style photo pieces for the chat: a preview sheet (with optional caption) before sending, and a full-screen viewer.
const Icon = ({ id, cls = 'bi-md' }) => <svg className={`bi ${cls} align-middle`}><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>

// Visible-area box so the phone keyboard never covers the Send button.
function useVisibleBox() {
  const [b, setB] = useState(() => ({ h: window.visualViewport?.height, t: window.visualViewport?.offsetTop || 0 }))
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setB({ h: v.height, t: v.offsetTop }); v.addEventListener('resize', f); v.addEventListener('scroll', f); f(); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f) } }, [])
  return b
}

export function PhotoPreview({ src, busy, error, onSend, onCancel }) {
  const [caption, setCaption] = useState(''); const box = useVisibleBox()
  useEffect(() => { const k = (e) => e.key === 'Escape' && !busy && onCancel(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onCancel, busy])
  return createPortal(
    <div className="position-fixed start-0 w-100 d-flex align-items-center justify-content-center p-3" style={{ top: box.t, height: box.h || '100%', zIndex: 3000, background: 'rgba(1,4,9,.75)' }} role="dialog" aria-modal="true" aria-label="Send photo">
      <div className="rounded-4 w-100 d-flex flex-column overflow-hidden" style={{ maxWidth: 440, maxHeight: '100%', background: 'var(--gh-canvas)', color: 'var(--gh-fg)', border: '1px solid var(--gh-border)', boxShadow: 'var(--gh-shadow-lg)' }}>
        <div className="d-flex justify-content-between align-items-center px-3 pt-3 pb-2"><h5 className="m-0 fw-bold">Send photo</h5><button type="button" className="btn-close" aria-label="Cancel" onClick={onCancel} disabled={busy} /></div>
        <div className="px-3 d-flex justify-content-center" style={{ minHeight: 0, flex: '1 1 auto', overflow: 'hidden' }}>
          <img src={src} alt="Selected photo" className="rounded-3" style={{ maxWidth: '100%', maxHeight: '48vh', objectFit: 'contain', background: 'var(--gh-inset)' }} />
        </div>
        <div className="p-3">
          <input type="text" className="form-control rounded-5 mb-2" placeholder="Add a caption (optional)" maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !busy && (e.preventDefault(), onSend(caption))} disabled={busy} />
          {error && <div className="alert alert-danger py-1 mb-2">{error}</div>}
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-light fw-bold flex-fill" onClick={onCancel} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn-primary fw-bold flex-fill" onClick={() => onSend(caption)} disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
          </div>
        </div>
      </div>
    </div>, document.body)
}

export function PhotoViewer({ src, name = 'photo', onClose }) {
  const [zoom, setZoom] = useState(false)
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o } }, [onClose])
  return createPortal(
    <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center" style={{ zIndex: 4000, background: '#000' }} role="dialog" aria-modal="true" aria-label="Photo" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="position-absolute top-0 start-0 w-100 d-flex justify-content-between align-items-center p-2" style={{ zIndex: 2, paddingTop: 'max(.5rem, env(safe-area-inset-top, 0px))', background: 'linear-gradient(rgba(0,0,0,.6), transparent)' }}>
        <button type="button" className="btn text-white border-0" aria-label="Close" onClick={onClose}><Icon id="bi-x-lg" /></button>
        <a className="btn text-white border-0" href={src} download={`${name}.jpg`} aria-label="Save photo"><Icon id="bi-download" /></a>
      </div>
      <div className="w-100 h-100 d-flex" style={{ overflow: zoom ? 'auto' : 'hidden' }} onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img src={src} alt="Photo" onClick={() => setZoom((z) => !z)} draggable={false}
          style={zoom ? { margin: 'auto', width: '220%', maxWidth: 'none', cursor: 'zoom-out' } : { margin: 'auto', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', cursor: 'zoom-in' }} />
      </div>
    </div>, document.body)
}

// Image inside a message bubble. Tap to open full-screen.
export const ChatImage = ({ src, onOpen }) => (
  <button type="button" onClick={() => onOpen(src)} aria-label="Open photo" className="p-0 border-0 bg-transparent d-block">
    <img src={src} alt="Sent photo" className="rounded-3 d-block" style={{ maxWidth: 'min(240px, 60vw)', maxHeight: 320, objectFit: 'cover', cursor: 'zoom-in' }} />
  </button>
)
