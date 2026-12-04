import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import jsQR from 'jsqr'
import '../styles/scanner.css'

// Profile QR codes (see ProfileShareCard) encode `<origin>/profile?user=<id>`.
// We only take the id out and navigate inside the app, so a scanned code can never send anyone to another website.
export const profilePathFrom = (text) => {
  try {
    const u = new URL(String(text).trim()); const id = u.searchParams.get('user')
    if (u.pathname.replace(/\/+$/, '') === '/profile' && id && /^[\w-]{1,64}$/.test(id)) return `/profile?user=${encodeURIComponent(id)}`
  } catch { /* not a link */ }
  return ''
}

const Icon = ({ id }) => <svg className="bi bi-md align-middle" aria-hidden="true"><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>

// Full-screen camera scanner with an "upload a QR image" backup. Calls onResult('/profile?user=<id>') once, then the parent closes it.
export default function QrScanner({ onResult, onClose }) {
  const video = useRef(null); const canvas = useRef(null); const fileRef = useRef(null)
  const done = useRef(false); const bad = useRef(''); const result = useRef(onResult); result.current = onResult
  const [msg, setMsg] = useState(''); const [live, setLive] = useState(false)

  const handle = useCallback((text) => {
    if (done.current) return
    const path = profilePathFrom(text)
    if (!path) {
      if (bad.current !== text) { bad.current = text; setMsg("That QR code isn't a Pasabuy profile."); setTimeout(() => { if (bad.current === text) bad.current = '' }, 2500) }
      return
    }
    done.current = true; try { navigator.vibrate?.(40) } catch { /* not supported */ }
    result.current(path)
  }, [])

  useEffect(() => {
    let stopped = false; let raf = 0; let last = 0; let stream = null
    const k = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } } // closes only the scanner, not the search behind it
    window.addEventListener('keydown', k, true)
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setMsg(window.isSecureContext ? 'This browser cannot open the camera. Upload a QR image instead.' : 'The camera only works on a secure (https) page or on localhost. Upload a QR image instead.'); return }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return }
        const v = video.current; v.srcObject = stream; await v.play().catch(() => {}); setLive(true)
        const tick = (ts) => {
          if (stopped || done.current) return // done = a profile was just found; React may not have unmounted us yet
          raf = requestAnimationFrame(tick)
          if (ts - last < 120 || v.readyState < 2 || !v.videoWidth) return // ~8 scans a second is plenty
          last = ts
          const s = Math.min(1, 640 / v.videoWidth); const w = Math.round(v.videoWidth * s); const h = Math.round(v.videoHeight * s)
          const c = canvas.current; if (!c) return
          c.width = w; c.height = h
          const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, w, h)
          const hit = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })
          if (hit?.data) handle(hit.data)
        }
        raf = requestAnimationFrame(tick)
      } catch (e) {
        setMsg(e?.name === 'NotAllowedError' ? 'Camera permission is blocked. Allow it in your browser settings, or upload a QR image instead.' : 'Could not open the camera. You can upload a QR image instead.')
      }
    }
    start()
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); window.removeEventListener('keydown', k, true) }
  }, [handle, onClose])

  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
    setMsg(''); const url = URL.createObjectURL(f)
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
      const s = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)); const w = Math.round(im.naturalWidth * s); const h = Math.round(im.naturalHeight * s)
      const c = canvas.current; if (!c) return
      c.width = w; c.height = h
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h)
      const hit = jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' })
      hit?.data ? handle(hit.data) : setMsg('No QR code found in that image. Try a clearer or closer picture.')
    } catch { setMsg('Could not read that image.') } finally { URL.revokeObjectURL(url) }
  }

  return createPortal(
    <div className="pb-scan" role="dialog" aria-modal="true" aria-label="Scan QR code">
      <div className="pb-scan-head">
        <button type="button" className="pb-scan-x" aria-label="Close" onClick={onClose}><Icon id="bi-x-lg" /></button>
        <strong>Scan QR code</strong>
      </div>
      <div className="pb-scan-stage">
        <video ref={video} playsInline muted />
        {live && <div className="pb-scan-frame" aria-hidden="true"><i className="tl" /><i className="tr" /><i className="bl" /><i className="br" /><span className="pb-scan-line" /></div>}
      </div>
      <div className="pb-scan-foot">
        <p className="pb-scan-msg" role="status">{msg || (live ? "Point the camera at someone's Pasabuy profile QR code." : 'Opening the camera…')}</p>
        <button type="button" className="pb-scan-up" onClick={() => fileRef.current?.click()}><Icon id="bi-image" /> Upload a QR image</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
      </div>
      <canvas ref={canvas} hidden />
    </div>,
    document.body,
  )
}
