import { useEffect, useRef, useState } from 'react'

const VIEW = 260 // size of the round crop window (px)
const OUT = 512 // saved picture size (px)
const MAX_CHARS = 350_000 // the server accepts profile pictures up to ~400k characters

// Round profile picture with a camera button. Choosing a photo opens a crop window: drag to move, slide to zoom.
export default function AvatarPicker({ value, onChange, onError, label = 'Add photo' }) {
  const input = useRef(null); const [src, setSrc] = useState('')
  const choose = (e) => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
    if (!file.type.startsWith('image/')) return onError?.('Please choose an image file.')
    if (file.size > 20 * 1024 * 1024) return onError?.('That image is too large. Choose one under 20 MB.')
    onError?.(''); setSrc(URL.createObjectURL(file))
  }
  const close = () => { URL.revokeObjectURL(src); setSrc('') }
  return (
    <div className="avatar-picker">
      <div className="avatar-ring">
        <button type="button" className="avatar-circle" onClick={() => input.current?.click()} aria-label={value ? 'Change profile photo' : 'Add profile photo'}>
          {value ? <img src={value} alt="Your profile photo" /> : (
            <svg viewBox="0 0 24 24" width="56" height="56" fill="currentColor" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.2 0-7.5 2.2-7.5 5v1h15v-1c0-2.8-3.3-5-7.5-5Z" /></svg>
          )}
        </button>
        <button type="button" className="avatar-cam" onClick={() => input.current?.click()} aria-label="Choose a photo">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
      </div>
      <div className="small text-secondary mt-2">{value ? <button type="button" className="btn btn-link btn-sm p-0" onClick={() => onChange('')}>Remove photo</button> : label}</div>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />
      {src && <CropDialog src={src} onCancel={close} onDone={(url) => { onChange(url); close() }} onError={onError} />}
    </div>
  )
}

export function CropDialog({ src, onCancel, onDone, onError }) {
  const [img, setImg] = useState(null); const [zoom, setZoom] = useState(1); const [off, setOff] = useState({ x: 0, y: 0 })
  const drag = useRef(null)
  useEffect(() => {
    const i = new Image(); i.onload = () => setImg(i); i.onerror = () => { onError?.('That file is not a valid image.'); onCancel() }; i.src = src
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e) => e.key === 'Escape' && onCancel(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onCancel])

  const base = img ? Math.max(VIEW / img.naturalWidth, VIEW / img.naturalHeight) : 1 // smallest scale that still covers the window
  const scale = base * zoom
  const clamp = (o, z = zoom) => {
    if (!img) return o; const s = base * z
    const mx = Math.max(0, (img.naturalWidth * s - VIEW) / 2); const my = Math.max(0, (img.naturalHeight * s - VIEW) / 2)
    return { x: Math.min(mx, Math.max(-mx, o.x)), y: Math.min(my, Math.max(-my, o.y)) }
  }
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX - off.x, y: e.clientY - off.y } }
  const move = (e) => { if (drag.current) setOff(clamp({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })) }
  const up = () => { drag.current = null }
  const setZ = (z) => { const v = Math.min(3, Math.max(1, z)); setZoom(v); setOff((o) => clamp(o, v)) }

  const W = img ? img.naturalWidth * scale : 0; const H = img ? img.naturalHeight * scale : 0
  const x0 = VIEW / 2 - W / 2 + off.x; const y0 = VIEW / 2 - H / 2 + off.y

  const save = () => {
    const c = document.createElement('canvas'); c.width = c.height = OUT
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, OUT, OUT); g.imageSmoothingQuality = 'high'
    g.drawImage(img, -x0 / scale, -y0 / scale, VIEW / scale, VIEW / scale, 0, 0, OUT, OUT)
    let url = ''; for (let q = 0.9; q >= 0.5; q -= 0.1) { url = c.toDataURL('image/jpeg', q); if (url.length <= MAX_CHARS) break }
    if (url.length > MAX_CHARS) return onError?.('That photo is too detailed. Try a different one.')
    onDone(url)
  }

  return (
    <div className="avatar-overlay" role="dialog" aria-modal="true" aria-label="Adjust your photo" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="avatar-dialog">
        <h6 className="fw-bold mb-1">Adjust your photo</h6>
        <p className="small text-secondary mb-3">Drag to move, use the slider to zoom.</p>
        <div className="avatar-crop" style={{ width: VIEW, height: VIEW }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {img && <img src={src} alt="" draggable={false} style={{ left: x0, top: y0, width: W, height: H }} />}
        </div>
        <div className="d-flex align-items-center gap-2 mt-3" style={{ width: VIEW }}>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setZ(zoom - 0.25)} aria-label="Zoom out">−</button>
          <input type="range" className="form-range flex-grow-1" min="1" max="3" step="0.01" value={zoom} onChange={(e) => setZ(Number(e.target.value))} aria-label="Zoom" />
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setZ(zoom + 0.25)} aria-label="Zoom in">+</button>
        </div>
        <div className="d-flex gap-2 mt-3" style={{ width: VIEW }}>
          <button type="button" className="btn btn-outline-secondary flex-fill" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-dark flex-fill" onClick={save} disabled={!img}>Use photo</button>
        </div>
      </div>
    </div>
  )
}
