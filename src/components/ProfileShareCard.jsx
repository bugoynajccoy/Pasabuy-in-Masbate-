import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import qrcode from 'qrcode-generator'
import { initial } from '../utils/format.js'

// TikTok-style profile card: avatar, QR code and @username at the bottom. Clean GitHub-themed (follows light / dark).
// Actions: Save image (PNG) and Copy link.
const css = (n, f) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || f
const makeQr = (url) => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q }

export default function ProfileShareCard({ user, onClose }) {
  const url = `${window.location.origin}/profile?user=${user.id}`
  const qr = useMemo(() => makeQr(url), [url])
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const timer = useRef(null)
  const n = qr.getModuleCount()
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => { window.removeEventListener('keydown', k); clearTimeout(timer.current) } }, [onClose])
  const flash = (t) => { setMsg(t); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(''), 2200) }

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); flash('Link copied') }
    catch { const t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); flash('Link copied') } catch { flash('Could not copy') } t.remove() }
  }

  const save = async () => {
    setBusy(true)
    try {
      const W = 720, H = 960, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')
      const bg = css('--gh-canvas', '#ffffff'), fg = css('--gh-fg', '#1f2328'), muted = css('--gh-muted', '#656d76'), border = css('--gh-border', '#d0d7de'), green = css('--gh-green', '#1f883d')
      g.fillStyle = bg; g.fillRect(0, 0, W, H)
      g.strokeStyle = border; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4)
      // avatar
      const cx = W / 2, ay = 150, ar = 70
      g.save(); g.beginPath(); g.arc(cx, ay, ar, 0, Math.PI * 2); g.clip()
      let drew = false
      if (user.avatar) { try { const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = user.avatar }); const s = Math.max(ar * 2 / im.width, ar * 2 / im.height); g.drawImage(im, cx - im.width * s / 2, ay - im.height * s / 2, im.width * s, im.height * s); drew = true } catch {} }
      if (!drew) { g.fillStyle = green; g.fillRect(cx - ar, ay - ar, ar * 2, ar * 2); g.fillStyle = '#fff'; g.font = '700 72px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initial(user.username), cx, ay + 4) }
      g.restore()
      if (user.name) { g.fillStyle = fg; g.font = '700 38px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(user.name, cx, 275) }
      // QR tile (always dark-on-white so it scans in dark mode too)
      const tile = 440, tx = (W - tile) / 2, ty = 310
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect ? g.roundRect(tx, ty, tile, tile, 24) : g.rect(tx, ty, tile, tile); g.fill()
      g.strokeStyle = border; g.lineWidth = 2; g.stroke()
      const pad = 28, cell = (tile - pad * 2) / n; g.fillStyle = '#000'
      for (let r = 0; r < n; r++) for (let q = 0; q < n; q++) if (qr.isDark(r, q)) g.fillRect(tx + pad + q * cell, ty + pad + r * cell, Math.ceil(cell), Math.ceil(cell))
      // username at the bottom
      g.fillStyle = fg; g.font = '700 54px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('@' + user.username, cx, 830)
      g.fillStyle = muted; g.font = '500 28px system-ui, sans-serif'; g.fillText('Scan to view on Pasabuy', cx, 880)
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'))
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `pasabuy-${user.username}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      flash('Image saved')
    } catch { flash('Could not save image') }
    setBusy(false)
  }

  return createPortal(
    <div className="position-fixed start-0 top-0 w-100 h-100 d-flex align-items-center justify-content-center p-3" style={{ zIndex: 3000, background: 'rgba(1,4,9,.6)' }} role="dialog" aria-modal="true" aria-label="Share profile" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="rounded-4 w-100 overflow-auto" style={{ maxWidth: 380, maxHeight: '100%', background: 'var(--gh-canvas)', color: 'var(--gh-fg)', border: '1px solid var(--gh-border)', boxShadow: 'var(--gh-shadow-lg)' }}>
        <div className="d-flex justify-content-between align-items-center px-3 pt-3"><h5 className="m-0 fw-bold">Share profile</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>
        <div className="text-center px-4 pt-3 pb-3">
          <div className="mx-auto rounded-circle overflow-hidden d-flex align-items-center justify-content-center" style={{ width: 72, height: 72, background: 'var(--gh-green)' }}>
            {user.avatar ? <img src={user.avatar} alt="" className="w-100 h-100" style={{ objectFit: 'cover' }} /> : <span className="fs-2 text-white fw-bold">{initial(user.username)}</span>}
          </div>
          {user.name && <div className="fw-bold mt-2">{user.name}</div>}
          <div className="mx-auto mt-3 p-3 rounded-4" style={{ background: '#fff', border: '1px solid var(--gh-border)', width: 'min(100%, 260px)' }}>
            <svg viewBox={`0 0 ${n} ${n}`} className="w-100 d-block" shapeRendering="crispEdges" role="img" aria-label={`QR code for @${user.username}`}>
              <rect width={n} height={n} fill="#fff" />
              {Array.from({ length: n * n }, (_, i) => { const r = Math.floor(i / n), c = i % n; return qr.isDark(r, c) ? <rect key={i} x={c} y={r} width="1.02" height="1.02" fill="#000" /> : null })}
            </svg>
          </div>
          <div className="fw-bold fs-4 mt-3 text-truncate">@{user.username}</div>
          <small className="text-secondary">Scan to view on Pasabuy</small>
        </div>
        <div className="d-flex gap-2 px-3 pb-3">
          <button type="button" className="btn btn-primary fw-bold flex-fill" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save image'}</button>
          <button type="button" className="btn btn-light fw-bold flex-fill" onClick={copy}>Copy link</button>
        </div>
        <div className="text-center pb-3" style={{ minHeight: 28 }} aria-live="polite"><small className="text-secondary">{msg}</small></div>
      </div>
    </div>, document.body)
}
