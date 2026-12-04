import { lazy, Suspense, useState } from 'react'
import '../styles/scanbutton.css'

// Small QR-scan icon for the inside of a search bar. The scanner (and its jsQR decoder) loads only when someone taps it.
const QrScanner = lazy(() => import('./QrScanner.jsx'))

export default function ScanButton({ onResult, className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`pb-scan-btn ${className}`} aria-label="Scan a profile QR code" title="Scan QR code" onClick={(e) => { e.stopPropagation(); setOpen(true) }}>
        <svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-qr-code-scan" /></svg>
      </button>
      {open && <Suspense fallback={null}><QrScanner onClose={() => setOpen(false)} onResult={(path) => { setOpen(false); onResult(path) }} /></Suspense>}
    </>
  )
}
