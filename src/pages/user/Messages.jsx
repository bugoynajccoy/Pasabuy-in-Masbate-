import MobileTabBar from '../../components/MobileTabBar.jsx'
import UnreadBadge from '../../components/UnreadBadge.jsx'
import { Link } from 'react-router-dom'
import { useComposer } from '../../components/PostComposer.jsx'
import MessageList from '../../components/MessageList.jsx'
import ActivityCanvas from '../../components/ActivityCanvas.jsx'

// Real conversation list (live). Layout is the original message.html markup.
export default function Messages() {
  const { openComposer } = useComposer()
  return (
    <>
<nav className="navbar navbar-expand-lg bg-white text-black d-lg-none sticky-top" style={{borderBottom:'2px solid rgba(128, 128, 128, 0.13)'}}>{' '}<div className="container">{' '}<h3 className="fw-bold p-2 navbar-brand text-black">{' '}Messages{' '}<span className="text-warning">.</span>{' '}</h3>{' '}<ul className="navbar-nav"><div className="d-flex flex-row">{' '}<li className="nav-item px-2">{' '}<Link to="/notifications" className="nav-link text-black position-relative" aria-label="Notifications">{' '}<svg className="bi bi-md align-middle">{' '}<use href="/instagram-icons/sprite.svg#bi-bell" />{' '}</svg><UnreadBadge kind="notifications" />{' '}</Link>{' '}</li></div></ul>{' '}</div>{' '}</nav>
<div className="container-fluid p-0">
  <MessageList />
</div>
<ActivityCanvas />
<MobileTabBar homeTo="/" />
    </>
  )
}
