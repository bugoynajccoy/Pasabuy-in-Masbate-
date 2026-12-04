import { Link, useLocation, useSearchParams } from 'react-router-dom'
import UnreadBadge from './UnreadBadge.jsx'
import { useComposer } from './PostComposer.jsx'
import { useSearch } from './SearchSheet.jsx'

// Bottom bar for phones. The active tab keeps an outline icon but gets a thicker stroke, a bold label, gold color and a faint gold background (like the sidebar).
// Search is "active" while its sheet is open, Post while the composer is open.
const Icon = ({ id, on, cls = 'bi-md' }) => <svg className={`bi ${cls}${on ? ' bi-bold' : ''} align-middle`}><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>
const link = (on) => `nav-link ${on ? 'pb-tab-on' : 'text-secondary'} d-flex flex-column justify-content-center align-items-center`

export default function MobileTabBar({ homeTo = '/' }) {
  const { pathname } = useLocation(); const [params] = useSearchParams()
  const { openComposer, isOpen: composing } = useComposer(); const { isOpen: searching } = useSearch()
  const sheet = searching || composing
  const home = !sheet && (pathname === '/' || pathname === '/mobile')
  const messages = !sheet && pathname.startsWith('/messages')
  const profile = !sheet && pathname === '/profile' && !params.get('user')
  const label = (t, on) => <span><small className={on ? 'fw-bold' : ''}>{t}</small></span>
  return (
    <nav className="navbar navbar-expand-lg sticky-bottom d-lg-none py-0" style={{ background: 'var(--gh-canvas)', borderTop: '2px solid var(--gh-border)' }} aria-label="Main">
      <div className="container"><ul className="navbar-nav w-100"><div className="d-flex justify-content-around align-items-center">
        <li className="nav-item"><Link to={homeTo} className={link(home)} aria-current={home ? 'page' : undefined}><Icon id="bi-house-door" on={home} />{label('Home', home)}</Link></li>
        <li className="nav-item"><a href="#search" className={link(searching)} data-bs-target="#SearchCanvas" data-bs-toggle="offcanvas" aria-pressed={searching}><Icon id="bi-search" on={searching} />{label('Search', searching)}</a></li>
        <li className="nav-item d-flex align-items-center justify-content-center bg-warning-subtle rounded-4" style={{ width: 50, height: 50 }}>
          <button type="button" onClick={() => openComposer()} aria-label="New post" aria-pressed={composing} className="nav-link text-warning d-flex flex-column justify-content-center align-items-center"><Icon id="bi-plus-square" on={composing} cls="bi-lg" /></button>
        </li>
        <li className="nav-item"><Link to="/messages" className={`${link(messages)} position-relative`} aria-label="Messages" aria-current={messages ? 'page' : undefined}><Icon id="bi-chat" on={messages} /><UnreadBadge kind="messages" />{label('Messages', messages)}</Link></li>
        <li className="nav-item"><Link to="/profile" className={link(profile)} aria-current={profile ? 'page' : undefined}><Icon id="bi-person-circle" on={profile} />{label('Profile', profile)}</Link></li>
      </div></ul></div>
    </nav>
  )
}
