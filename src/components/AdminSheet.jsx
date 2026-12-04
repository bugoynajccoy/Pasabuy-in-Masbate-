import { useEffect } from 'react'
import '../styles/adminui.css'

// Side panel on desktop, full screen on phones. Escape or a tap outside closes it (unless a reason dialog is open on top).
export default function AdminSheet({ title, sub, lead, onClose, children, footer }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape' && !document.querySelector('.ad-dialog-bg')) onClose() }
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  return (
    <div className="ad-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="ad-panel" role="dialog" aria-modal="true" aria-label={title}>
        <header className="ad-panel-head">
          {lead}
          <div className="ad-main"><div className="ad-t">{title}</div>{sub && <div className="ad-s">{sub}</div>}</div>
          <button type="button" className="btn btn-close" aria-label="Close" onClick={onClose} />
        </header>
        <div className="ad-panel-body">{children}</div>
        {footer && <footer className="ad-panel-foot">{footer}</footer>}
      </aside>
    </div>
  )
}
