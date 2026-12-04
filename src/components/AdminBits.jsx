import { initial } from '../utils/format.js'
import '../styles/adminui.css'
import '../styles/scanbutton.css'

// Small shared pieces for the three admin tabs.
export const Icon = ({ name }) => <svg className="bi bi-md align-middle" aria-hidden="true"><use href={`/instagram-icons/sprite.svg#bi-${name}`} /></svg>
export const Avatar = ({ user, size = 38 }) => (
  <span className="ad-av" style={{ width: size, height: size }} aria-hidden="true">{user?.avatar ? <img src={user.avatar} alt="" /> : initial(user?.username || user?.name)}</span>
)
// Same search box as the user's search sheet: pill input, thin grey border, round grey icon button on the right.
export const SearchBox = ({ value, onChange, placeholder, label }) => (
  <div className="ad-search position-relative mb-3">
    <input type="search" className="form-control rounded-5 pe-5" placeholder={placeholder} value={value} onChange={onChange} aria-label={label || placeholder} style={{ border: '2px solid rgba(128,128,128,.13)' }} />
    <span className="pb-scan-btn ad-search-ic position-absolute top-50 end-0 translate-middle-y me-1" aria-hidden="true"><Icon name="search" /></span>
  </div>
)
// Empty / loading message with the same soft yellow round emoji look as the user's emoji button.
export const Empty = ({ emoji, children }) => (
  <div className="ad-empty">{emoji && <span className="ad-emoji" aria-hidden="true">{emoji}</span>}<div>{children}</div></div>
)
export const when = (v, withTime = false) => (v ? new Date(v).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) }) : '')

const TONES = {
  completed: 'success', disputed: 'danger', cancelled: 'secondary', approved: 'success', rejected: 'danger', verified: 'success', suspended: 'danger',
  held: 'warning', pending_release: 'primary', released: 'success', refunded: 'secondary', open: 'warning', resolved: 'success', dismissed: 'secondary', pending: 'warning',
}
const LABELS = { pending_release: 'Pending release', in_transit: 'In transit' }
export const Pill = ({ s, label }) => {
  const tone = TONES[s] || 'warning'
  return <span className={`badge rounded-pill bg-${tone} bg-opacity-25 text-${tone}`}>{label || LABELS[s] || (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '')}</span>
}
