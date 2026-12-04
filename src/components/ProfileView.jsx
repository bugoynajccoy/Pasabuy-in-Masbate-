import MobileTabBar from './MobileTabBar.jsx'
import { useCallback, useEffect, useState } from 'react'
import UnreadBadge from './UnreadBadge.jsx'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useComposer } from './PostComposer.jsx'
import VerificationPanel from './VerificationPanel.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import useActor from '../hooks/useActor.js'
import { postService, transactionService, reviewService, userService } from '../services/index.js'
import { peso, fmtDate, initial, POSTS_CHANGED } from '../utils/format.js'
import { MASBATE_PLACES } from '../data/masbate.js'
import EditProfile from './EditProfile.jsx'
import VerifiedBadge from './VerifiedBadge.jsx'
import ProfileShareCard from './ProfileShareCard.jsx'
import ProfileViewer, { ProfileTiles } from './ProfileViewer.jsx'

const card = { border: '2px solid rgba(128, 128, 128, 0.13)' }
const memberSince = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '')
const DONE = { approved: 1, paid: 2, in_transit: 3, delivered: 4, completed: 4, disputed: 2 }
const STATUS_LABEL = { pending: 'Awaiting approval', approved: 'Approved', paid: 'Payment held', in_transit: 'In transit', delivered: 'Delivered', disputed: 'Disputed' }
const POST_BADGE = { active: ['success', 'Open'], closed: ['warning', 'Matched'], expired: ['secondary', 'Expired'], completed: ['secondary', 'Done'] }
const STEPS = [
  { label: 'Approved', bar: 'bg-success', text: 'text-dark-emphasis' },
  { label: 'Paid', bar: 'bg-success', text: 'text-dark-emphasis' },
  { label: 'Purchased', bar: 'bg-warning', text: 'text-warning' },
  { label: 'Delivered', bar: 'bg-dark', text: 'text-dark-emphasis' },
]

function Progress({ status }) {
  const n = DONE[status] || 0
  return (
    <div className="row g-1 text-center">
      {STEPS.map((s, i) => (
        <div className="col-3" key={s.label}>
          <div className="progress" style={{ height: '5px' }}><div className={`progress-bar ${s.bar}`} style={{ width: i < n ? '100%' : '0%' }}></div></div>
          <small className={i < n ? s.text : 'text-secondary'}>{s.label}</small>
        </div>
      ))}
    </div>
  )
}

const TabCard = ({ children }) => <div className="card bg-white bg-opacity-25 p-3 m-3 rounded-4" style={card}>{children}</div>
const Empty = ({ text }) => <TabCard><div className="text-dark-emphasis text-center">{text}</div></TabCard>

// Shared real profile. `embedded` = desktop tab inside Home (no mobile top/bottom bars).
// The API already sends each reviewer with the review. Only the offline demo data lacks it, and then the user list is fetched once.
async function withReviewers(reviews) {
  if (reviews.every((x) => 'reviewer' in x)) return reviews
  const users = await userService.getAll()
  return reviews.map((x) => ('reviewer' in x ? x : { ...x, reviewer: users.find((u) => u.id === x.reviewerId) }))
}

export default function ProfileView({ embedded = false }) {
  const { openComposer } = useComposer()
  const { logout } = useAuth(); const nav = useNavigate(); const actor = useActor()
  const [params] = useSearchParams(); const viewId = embedded ? null : params.get('user'); const target = viewId || actor; const own = !viewId || viewId === actor
  const [data, setData] = useState(null); const [tab, setTab] = useState('requests'); const [editing, setEditing] = useState(false); const [showQr, setShowQr] = useState(false); const [shareMsg, setShareMsg] = useState('')
  const [viewer, setViewer] = useState(null); const [me, setMe] = useState(null)
  useEffect(() => { if (actor) userService.getById(actor).then(setMe).catch(() => setMe(null)) }, [actor])

  const load = useCallback(async () => {
    if (!actor || !target) return
    // Everything is requested at the same time (it used to be one step after another, plus the whole user list).
    const [u, p, t, r] = await Promise.allSettled([userService.getById(target), postService.getAll({ userId: target, status: 'all' }), transactionService.getForUser(target), reviewService.getForUser(target)])
    if (u.status === 'rejected') { setData({ missing: true }); return }
    for (const x of [p, t, r]) if (x.status === 'rejected') throw x.reason
    const user = u.value; const posts = p.value; const txs = t.value; const reviews = r.value
    const mine = posts.filter((p) => p.status !== 'removed')
    const active = !own ? null : txs.filter((t) => !['completed', 'cancelled'].includes(t.transactionStatus)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null
    let activeInfo = null
    if (active) {
      const otherId = active.requesterId === actor ? active.travelerId : active.requesterId
      const [other, post] = await Promise.all([userService.getById(otherId).catch(() => undefined), postService.getById(active.postId).catch(() => null)]) // the post may be gone
      activeInfo = { tx: active, other, post }
    }
    setData({
      user, activeInfo,
      requests: mine.filter((p) => p.type === 'request'), trips: mine.filter((p) => p.type === 'trip'),
      deliveries: txs.filter((t) => t.travelerId === target && t.transactionStatus === 'completed').length,
      reviews: await withReviewers(reviews),
    })
  }, [actor, target, own])
  useEffect(() => { setData(null); load() }, [load])
  useEffect(() => { window.addEventListener(POSTS_CHANGED, load); return () => window.removeEventListener(POSTS_CHANGED, load) }, [load])

  const share = async () => {
    const text = `@${data.user.username} on Pasabuy`
    try {
      if (navigator.share) { await navigator.share({ title: 'Pasabuy', text, url: window.location.origin }); return }
      await navigator.clipboard.writeText(`${text} ${window.location.origin}`); setShareMsg('Copied to clipboard')
    } catch (e) { if (e?.name !== 'AbortError') setShareMsg('Could not share right now') }
    setTimeout(() => setShareMsg(''), 2500)
  }
  const doLogout = () => { logout(); nav('/login', { replace: true }) }

  if (!data) return <div className="text-center text-secondary my-5">Loading profile…</div>
  if (data.missing) return <div className="container text-center my-5"><p className="text-secondary">This profile doesn't exist.</p><Link to="/profile" className="btn btn-warning fw-bold px-4" aria-label="Back to my profile" title="Back to my profile"><svg className="bi bi-md align-middle" aria-hidden="true"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></Link></div>
  const { user, activeInfo } = data
  const joined = memberSince(user.createdAt)
  const ai = activeInfo
  const activeTitle = ai?.tx.itemDetails
  const activeWith = ai ? `with ${ai.other?.name || 'another user'}${ai.post ? ` ${ai.post.origin} to ${ai.post.destination}` : ''}` : ''

  return (
    <>
{!embedded && (<nav className="navbar navbar-expand-lg bg-white text-black d-lg-none sticky-top" style={{borderBottom:'2px solid rgba(128, 128, 128, 0.13)'}}>{' '}<div className="container">{' '}<h3 className="fw-bold p-2 navbar-brand text-black">{' '}@{user.username}{' '}<span className="text-warning">.</span>{' '}</h3>{' '}<ul className="navbar-nav"><div className="d-flex flex-row">{' '}{!own && <li className="nav-item px-2"><button type="button" aria-label="Back" onClick={() => nav(-1)} className="nav-link text-black bg-transparent border-0"><svg className="bi bi-md align-middle"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></button></li>}{own && <>{' '}<li className="nav-item px-2">{' '}<button type="button" aria-label="Log out" onClick={doLogout} className="nav-link text-black bg-transparent border-0">{' '}<svg className="bi bi-md align-middle">{' '}<use href="/instagram-icons/sprite.svg#bi-box-arrow-right" />{' '}</svg>{' '}</button>{' '}</li></>}{' '}</div></ul>{' '}</div>{' '}</nav>)}
{!embedded && !own && (<div className="d-none d-lg-flex align-items-center gap-3 container py-2" style={{borderBottom:'2px solid rgba(128, 128, 128, 0.13)'}}><button type="button" aria-label="Back" onClick={() => nav(-1)} className="btn p-0 border-0 bg-transparent"><svg className="bi bi-md align-middle text-secondary"><use href="/instagram-icons/sprite.svg#bi-chevron-left" /></svg></button><span className="fw-bold">@{user.username}</span></div>)}
<div className="container-fluid p-2">
  <div className="d-flex flex-column justify-content-center align-items-center px-2">
    <div className="d-flex rounded-circle bg-primary align-items-center justify-content-center flex-shrink-0 overflow-hidden" style={{width:'80px',height:'80px'}}>
      {user.avatar ? <img src={user.avatar} alt={user.username} className="w-100 h-100" style={{objectFit:'cover'}} /> : <p className="fs-1 text-white fw-bold text-center m-0">{initial(user.username)}</p>}
    </div>
    <h5 className="fw-bold m-0 mt-2">{user.username}{user.verified && <VerifiedBadge size={18} />}</h5>
    {user.verified ? (
      <div className="mb-2" style={{ color: 'var(--gh-blue)' }}><VerifiedBadge size={16} className="me-1" /><small>Verified Traveler & Requester</small></div>
    ) : (
      <div className="text-secondary mb-2"><small>Traveler & Requester</small></div>
    )}
    <div className="row flex-grow-1 mb-2 align-items-center text-center w-100">
      <div className="col-4"><div className="d-flex flex-column align-items-center justify-content-center"><h5 className="m-0 fw-bold">{data.deliveries}</h5><small className="m-0 text-secondary">Deliveries</small></div></div>
      <div className="col-4"><div className="d-flex flex-column align-items-center justify-content-center"><h5 className="m-0 fw-bold">{data.requests.length}</h5><small className="m-0 text-secondary">Requests</small></div></div>
      <div className="col-4"><div className="d-flex flex-column align-items-center justify-content-center"><h5 className="m-0 fw-bold">{user.reviewCount ? user.rating.toFixed(1) : '—'}</h5><small className="m-0 text-secondary">Ratings</small></div></div>
    </div>
    {user.bio ? <p className="m-0">{user.bio}</p> : <p className="m-0 text-secondary">No bio yet</p>}
    <div className="text-muted"><svg className="bi bi-sm align-middle"><use href="/instagram-icons/sprite.svg#bi-geo-alt" /></svg>{' '}<small>{user.location ? `${user.location}. ` : ''}Member since {joined}</small></div>
  </div>
  <div className="row mt-3 g-1 align-items-center justify-content-center">
    <div className="col-7">{own ? <button className="btn fw-bold w-100 custom-button btn-warning" onClick={() => setEditing(true)}>Edit profile</button> : <Link to={`/messages/chat?with=${user.id}`} className="btn fw-bold w-100 custom-button btn-warning">Send a message</Link>}</div>
    <div className="col-2"><button className="btn fw-bold rounded-5 d-flex align-items-center justify-content-center" style={{width:'40px',height:'40px'}} onClick={() => setShowQr(true)} aria-label="Share profile" title="Share profile"><svg className="bi bi-md align-middle text-warning"><use href="/instagram-icons/sprite.svg#bi-share" /></svg></button></div>
    {embedded && own && <div className="col-2"><button className="btn fw-bold rounded-5 d-flex align-items-center justify-content-center" style={{width:'40px',height:'40px'}} onClick={doLogout} aria-label="Log out" title="Log out"><svg className="bi bi-md align-middle text-warning"><use href="/instagram-icons/sprite.svg#bi-box-arrow-right" /></svg></button></div>}
  </div>
  {shareMsg && <div className="text-center"><small className="text-secondary">{shareMsg}</small></div>}
  {showQr && <ProfileShareCard user={user} onClose={() => setShowQr(false)} />}
  {own && <VerificationPanel actor={actor} accountName={user.name} onChange={load} />}
  {ai && (
    <div className="bg-warning bg-opacity-10 p-2 mt-3 rounded-4">
      <div className="d-flex justify-content-between rounded-3"><small className="text-secondary m-0 fw-bold">Active transaction</small><p className="badge rounded-pill text-warning bg-warning bg-opacity-25 align-middle">{STATUS_LABEL[ai.tx.transactionStatus] || ai.tx.transactionStatus}</p></div>
      <div className="d-flex flex-column"><h5 className="text-black m-0">{activeTitle}</h5><p className="text-dark-emphasis">{activeWith}</p><Progress status={ai.tx.transactionStatus} /></div>
    </div>
  )}
  <ul className="nav nav-tabs w-100" style={{'--bs-nav-tabs-link-active-bg':'none','--bs-nav-tabs-link-active-color':'orange','--bs-nav-tabs-link-color':'black'}}><div className="d-flex justify-content-around align-items-center w-100">
    {[['requests', 'Requests'], ['trips', 'Trips'], ['reviews', 'Reviews']].map(([k, label]) => (
      <li className="nav-item fw-bold" key={k}><button className={`nav-link ${tab === k ? 'active' : ''}`} type="button" onClick={() => setTab(k)}>{label}</button></li>
    ))}
  </div></ul>
</div>
<div className="tab-content">
  {tab === 'requests' && <ProfileTiles items={data.requests.map((post) => ({ post }))} empty="No requests yet." onOpen={(i) => setViewer({ items: data.requests.map((post) => ({ post })), i })} />}
  {tab === 'trips' && <ProfileTiles items={data.trips.map((post) => ({ post }))} empty="No trips yet." onOpen={(i) => setViewer({ items: data.trips.map((post) => ({ post })), i })} />}
  {tab === 'reviews' && <ProfileTiles items={data.reviews.map((review) => ({ review }))} empty="No reviews yet." onOpen={(i) => setViewer({ items: data.reviews.map((review) => ({ review })), i })} />}
</div>
{!embedded && (<>
<div className="p-3 offcanvas offcanvas-bottom d-lg-none bg-white rounded-top-4" tabIndex="-1" id="CartCanvas" style={{backdropFilter:'blur(6px)'}}>
  <div className="d-flex flex-column">
    <div className="d-flex justify-content-between"><h5 className="text-black">Active transaction{ai && <>{' '}<span className="badge rounded-pill text-warning bg-warning bg-opacity-25 align-middle">{STATUS_LABEL[ai.tx.transactionStatus] || ai.tx.transactionStatus}</span></>}</h5><button className="btn btn-close" type="button" data-bs-dismiss="offcanvas"></button></div>
    {ai ? (<><h5 className="text-black">{activeTitle}</h5><p className="text-dark-emphasis">{activeWith}</p></>) : <p className="text-dark-emphasis">No active transaction right now.</p>}
  </div>
  {ai && <div className="offcanvas-body"><Progress status={ai.tx.transactionStatus} /></div>}
</div>
<MobileTabBar homeTo="/" />
</>)}
{viewer && <ProfileViewer items={viewer.items} startIndex={viewer.i} actor={actor} me={me} onClose={() => setViewer(null)} />}
{own && editing && <EditProfile user={user} actor={actor} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} />}
    </>
  )
}
