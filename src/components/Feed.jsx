import VerifiedBadge from './VerifiedBadge.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { postService, offerService, messageService, engageService, userService, noteService, NOTE_MAX, NOTE_DURATIONS } from '../services/index.js'
import useLive from '../hooks/useLive.js'
import useImageTint from '../hooks/useImageTint.js'
import CommentsSheet from './CommentsSheet.jsx'
import useActor from '../hooks/useActor.js'
import { useComposer } from './PostComposer.jsx'
import { useSearch } from './SearchSheet.jsx'
import { peso, initial, fmtDate, timeAgo, POSTS_CHANGED, notifyPostsChanged } from '../utils/format.js'
import { SLOTS, placeLabel, clockLabel } from '../data/masbate.js'

// Feed width: phones use one column; wide screens fill the space with a grid of post cards (2-3 per row) instead of a narrow centered column.
const COL = 1180
const border = { borderBottom: '2px solid rgba(128, 128, 128, 0.13)' }
const Icon = ({ id, cls = 'bi-sm' }) => <svg className={`bi ${cls} align-middle`}><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>
const Avatar = ({ user, fill }) => <div className="bg-primary text-light fw-bold fs-4 rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden" style={fill ? { width: '100%', height: '100%' } : { width: 45, height: 45 }}>{user?.avatar ? <img src={user.avatar} alt="" loading="lazy" decoding="async" className="w-100 h-100" style={{ objectFit: 'cover' }} /> : initial(user?.username)}</div>

export function OfferForm({ post, actor, onDone }) {
  const [price, setPrice] = useState(''); const [message, setMessage] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const send = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await offerService.create(actor, { postId: post.id, proposedPrice: price, message }); if (message.trim()) { try { await messageService.send(actor, post.userId, message, post.id) } catch { /* offer already sent */ } } notifyPostsChanged(); onDone(true) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={send} className="rounded-3 p-2 mt-2 bg-light" noValidate>
      <label className="form-label mb-1 fw-semibold">Your service fee (₱)</label>
      <input className="form-control mb-2" type="number" min="0" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus />
      <label className="form-label mb-1 fw-semibold">Message (optional)</label>
      <textarea className="form-control mb-2" rows={2} maxLength={300} placeholder="When are you going? Where can you pick it up?" value={message} onChange={(e) => setMessage(e.target.value)} />
      {err && <div className="alert alert-danger py-1 mb-2">{err}</div>}
      <div className="d-flex gap-2"><button type="button" className="btn btn-outline-secondary" onClick={() => onDone(false)}>Cancel</button><button className="btn btn-warning fw-bold flex-grow-1" disabled={busy}>{busy ? 'Sending…' : 'Send offer'}</button></div>
    </form>
  )
}

// Details shown in bold under the photo, built from the post's fields so they are always correct and searchable.
export function detailLines(p) {
  if (p.type === 'request') return [
    `Needs: ${p.title}${p.quantity > 1 ? ` ×${p.quantity}` : ''}`,
    `Route: ${placeLabel(p.origin, p.originPlace)} → ${placeLabel(p.destination, p.destinationPlace)}`,
    `Needed by: ${fmtDate(p.neededDate)}${p.neededClock ? `, ${clockLabel(p.neededClock)}` : p.neededTime ? `, ${SLOTS[p.neededTime]?.label}` : ''} · Budget: ${peso(p.budget)}`,
  ]
  return [
    `Trip: ${placeLabel(p.origin, p.originPlace)} → ${placeLabel(p.destination, p.destinationPlace)}`,
    `Leaves: ${fmtDate(p.travelDate)}${p.travelClock ? `, ${clockLabel(p.travelClock)}` : p.travelTime ? `, ${SLOTS[p.travelTime]?.label}` : ''}`,
    `Fee: from ${peso(p.serviceFee)} · Space left: ${p.spaceLeft} item${p.spaceLeft === 1 ? '' : 's'}`,
  ]
}

// Photo posts show the photo. Posts without one still get a full-size visual so the feed looks like a feed.
function PostMedia({ post, onDoubleClick, pop }) {
  const req = post.type === 'request'
  return (
    <div className="pb-post-media position-relative w-100 overflow-hidden" onDoubleClick={onDoubleClick} style={{ aspectRatio: '1 / 1', background: req ? 'linear-gradient(135deg,#f9a825,#ef6c00)' : 'linear-gradient(135deg,#1e88e5,#00897b)' }}>
      {post.image
        ? <img src={post.image} alt={post.title} loading="lazy" decoding="async" className="w-100 h-100" style={{ objectFit: 'cover' }} />
        : <div className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-white text-center p-4">
            <span className={`pb-badge ${req ? 'request' : 'trip'} mb-3`}>{req ? 'Item request' : 'Trip'}</span>
            <div className="fw-bold" style={{ fontSize: 'clamp(1.4rem, 6vw, 2.2rem)', lineHeight: 1.15 }}>{req ? post.title : `${post.origin} → ${post.destination}`}</div>
            {req && <div className="mt-2 opacity-75">to {post.destination}</div>}
          </div>}
      {pop && <span className="position-absolute top-50 start-50 translate-middle text-white" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.5))', pointerEvents: 'none' }}><svg className="bi align-middle" style={{ width: 90, height: 90 }}><use href="/instagram-icons/sprite.svg#bi-heart-fill" /></svg></span>}
    </div>
  )
}

// Shows a details line with only its labels (Needs:, Route:, Budget:...) in bold and the values in normal weight.
function DetailLine({ text }) {
  return text.split(' · ').map((part, i) => {
    const k = part.indexOf(': ')
    return <span key={i}>{i > 0 && ' · '}{k > 0 ? <><b>{part.slice(0, k + 1)}</b>{part.slice(k + 1)}</> : part}</span>
  })
}

function PostCard({ post, actor, me, stat, onRemoved }) {
  const mine = post.userId === actor
  const [offering, setOffering] = useState(false); const [sent, setSent] = useState(false); const [err, setErr] = useState('')
  const req = post.type === 'request'
  // The tint is only worked out once the card has been near the screen, so photos off-screen are never downloaded twice.
  const cardRef = useRef(null); const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = cardRef.current; if (!el || seen) return undefined
    if (!('IntersectionObserver' in window)) { setSeen(true); return undefined }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '200px' })
    io.observe(el); return () => io.disconnect()
  }, [seen])
  const tint = useImageTint(post.image, req ? 'rgba(239, 108, 0, 0.3)' : 'rgba(30, 136, 229, 0.3)', seen) // photo's average color; posts without a photo use their gradient color
  const [like, setLike] = useState({ liked: !!stat?.liked, likes: stat?.likes || 0 }); const [showComments, setShowComments] = useState(false); const [pop, setPop] = useState(false)
  useEffect(() => { setLike({ liked: !!stat?.liked, likes: stat?.likes || 0 }) }, [stat?.liked, stat?.likes])
  const toggleLike = async (only = null) => { // only === 'like' never un-likes (double-tap)
    if (only === 'like' && like.liked) return
    const prev = like; setLike({ liked: !prev.liked, likes: prev.likes + (prev.liked ? -1 : 1) }); setErr('')
    try { const r = await engageService.toggleLike(actor, 'post', post.id); setLike(r) } catch (x) { setLike(prev); setErr(x.message) }
  }
  const doubleTap = () => { toggleLike('like'); setPop(true); setTimeout(() => setPop(false), 700) }
  const [menu, setMenu] = useState(false); const [confirming, setConfirming] = useState(false); const [deleting, setDeleting] = useState(false); const menuRef = useRef(null)
  useEffect(() => { // close the ... menu on outside click / Escape; Escape also closes the confirm box
    if (!menu && !confirming) return
    const down = (e) => { if (menu && menuRef.current && !menuRef.current.contains(e.target)) setMenu(false) }
    const key = (e) => { if (e.key === 'Escape') { setMenu(false); if (!deleting) setConfirming(false) } }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [menu, confirming, deleting])
  const remove = async () => {
    setDeleting(true)
    try { await postService.remove(post.id, actor); notifyPostsChanged(); onRemoved?.() } catch (x) { setErr(x.message); setConfirming(false) } finally { setDeleting(false) }
  }
  const profile = mine ? '/profile' : `/profile?user=${post.userId}`
  const name = post.author?.username || 'unknown'
  return (
    <article ref={cardRef} className="pb-post align-self-start w-100" style={{ '--pb-tint': tint }}>
      {confirming && (
        <div className="pb-confirm-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !deleting) setConfirming(false) }}>
          <div className="pb-confirm" role="alertdialog" aria-modal="true" aria-labelledby={`del-${post.id}`}>
            <b id={`del-${post.id}`} className="d-block fs-5">Delete this post?</b>
            <p className="text-secondary mt-1 mb-3">This can't be undone.</p>
            <div className="d-flex gap-2 justify-content-end">
              <button type="button" className="btn btn-light fw-bold" disabled={deleting} onClick={() => setConfirming(false)}>Cancel</button>
              <button type="button" className="btn btn-danger fw-bold" disabled={deleting} onClick={remove}>{deleting ? 'Deleting…' : 'Delete'}</button>
            </div>
          </div>
        </div>
      )}
      <div className="d-flex align-items-center gap-2 px-0 py-2">
        <Link to={profile} aria-label={`View ${name} profile`} className="text-decoration-none flex-shrink-0"><Avatar user={post.author} /></Link>
        <div className="d-flex flex-column flex-grow-1" style={{ lineHeight: 1.2, minWidth: 0 }}>
          <Link to={profile} className="text-black text-decoration-none fw-bold">{name}{post.author?.verified && <VerifiedBadge />}</Link>
          <small className="text-secondary text-truncate">{req ? `Needs delivery to ${post.destination}` : `${post.origin} → ${post.destination}`}</small>
        </div>
        <small className="text-secondary">{timeAgo(post.createdAt)}</small>
        {mine && <div className="position-relative flex-shrink-0" ref={menuRef}>
          <button type="button" className="pb-dots" aria-label="Post options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon id="bi-three-dots" cls="bi-md" /></button>
          {menu && <div className="pb-menu" role="menu"><button type="button" role="menuitem" className="pb-menu-item danger" onClick={() => { setMenu(false); setConfirming(true) }}><Icon id="bi-trash" /> Delete post</button></div>}
        </div>}
      </div>

      <PostMedia post={post} onDoubleClick={doubleTap} pop={pop} />

      <div className="d-flex align-items-center gap-3 mt-2 px-0">
        <button type="button" className={`btn p-0 border-0 ${like.liked ? 'text-danger' : 'text-black'}`} aria-pressed={like.liked} aria-label={like.liked ? 'Unlike' : 'Like'} onClick={() => toggleLike()}><Icon id={like.liked ? 'bi-heart-fill' : 'bi-heart'} cls="bi-md" /></button>
        <button type="button" className="btn p-0 border-0 text-black" aria-label="Comments" onClick={() => setShowComments(true)}><Icon id="bi-chat" cls="bi-md" /></button>
        {!mine && <Link to={`/messages/chat?with=${post.userId}&post=${post.id}`} className="text-black" aria-label={`Message ${name}`}><Icon id="bi-send" cls="bi-md" /></Link>}
        {req && <small className="ms-auto text-secondary">{post.offerCount} offer{post.offerCount === 1 ? '' : 's'}</small>}
      </div>
      {like.likes > 0 && <div className="text-black px-0 mt-1">{like.likes} like{like.likes === 1 ? '' : 's'}</div>}

      <div className="px-0 mt-1 text-black">
        <div>{detailLines(post).map((l) => <div key={l}><DetailLine text={l} /></div>)}</div>
        {post.description && <div className="mt-1"><span className="fw-bold">{name}</span> {post.description}</div>}
      </div>
      <div className="px-0 mb-1">
        <button type="button" className="btn btn-link p-0 text-secondary text-decoration-none" onClick={() => setShowComments(true)}>{stat?.comments > 0 ? (stat.comments === 1 ? 'View 1 comment' : `View all ${stat.comments} comments`) : 'Add a comment…'}</button>
      </div>
      {showComments && <CommentsSheet post={post} actor={actor} me={me} onClose={() => setShowComments(false)} />}

      <div className="px-0 pb-3">
        {err && <div className="alert alert-danger py-1 mb-2">{err}</div>}
        {sent && <div className="alert alert-success py-1 mb-2">Offer sent! The requester has been notified.</div>}
        {!mine && req && !offering && !sent && <button className="btn btn-warning fw-bold w-100" onClick={() => setOffering(true)}>Offer to deliver</button>}
        {!mine && req && offering && <OfferForm post={post} actor={actor} onDone={(ok) => { setOffering(false); if (ok) setSent(true) }} />}
        {!mine && !req && <Link to={`/messages/chat?with=${post.userId}&post=${post.id}`} className="btn btn-primary fw-bold w-100">Send a message</Link>}
        {mine && <small className="text-secondary">This is your {req ? 'request' : 'trip'}.</small>}
        <small className="d-flex align-items-center gap-1 text-success mt-2"><Icon id="bi-shield-check" /> Payments are held safely until delivery is confirmed.</small>
      </div>
    </article>
  )
}

// Facebook-style "what's on your mind" bar at the top of the feed.
function CreateBar({ me, onOpen }) {
  return (
    <div className="mx-auto mb-3 px-2" style={{ maxWidth: COL }}>
      <div className="d-flex align-items-center gap-2 p-2 rounded-4" style={{ background: 'rgba(128,128,128,.08)' }}>
        <Avatar user={me} />
        <button type="button" className="btn text-start text-secondary flex-grow-1 rounded-pill bg-white border" onClick={() => onOpen('request')}>What do you need?</button>
        <button type="button" title="Request an item" aria-label="Request an item" className="btn bg-white border rounded-circle p-0 d-flex align-items-center justify-content-center flex-shrink-0 text-warning" style={{ width: 40, height: 40 }} onClick={() => onOpen('request')}><Icon id="bi-bag" cls="bi-md" /></button>
        <button type="button" title="Post a trip" aria-label="Post a trip" className="btn bg-white border rounded-circle p-0 d-flex align-items-center justify-content-center flex-shrink-0 text-success" style={{ width: 40, height: 40 }} onClick={() => onOpen('trip')}><Icon id="bi-geo-alt" cls="bi-md" /></button>
      </div>
    </div>
  )
}

// Messenger-style notes: a short status bubble that overlaps the top of a profile picture, visible for 1 to 24 hours (the author picks).
// Every item has the same layout (fixed bubble zone, picture, name, time left), so all pictures sit on one straight line.
const timeLeft = (iso, nowMs) => { const ms = Date.parse(iso) - nowMs; if (!(ms > 0)) return ''; const m = Math.ceil(ms / 60000); return m < 60 ? `${m}m left` : `${Math.floor(m / 60)}h left` }
function NoteItem({ text, dim, user, name, left, plus, as: Tag = 'button', ...rest }) {
  return (
    <Tag {...rest} className="text-decoration-none text-center flex-shrink-0 p-0 border-0 bg-transparent d-flex flex-column align-items-center" style={{ width: 76 }}>
      <div className="d-flex align-items-end justify-content-center w-100" style={{ height: 58, position: 'relative', zIndex: 2, marginBottom: -12 }}>
        <div className={`px-2 py-1 rounded-4 border bg-white small ${dim ? 'text-secondary' : 'text-black'}`} style={{ maxWidth: 80, lineHeight: 1.15, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', wordBreak: 'break-word', boxShadow: '0 1px 3px rgba(0,0,0,.18)' }}>{text}</div>
      </div>
      <div className="position-relative" style={{ width: 56, height: 56 }}>
        <div className="w-100 h-100 rounded-circle overflow-hidden"><Avatar user={user} fill /></div>
        {plus && <span className="position-absolute bottom-0 end-0 bg-primary text-white rounded-circle d-flex align-items-center justify-content-center fw-bold border border-2 border-white" style={{ width: 20, height: 20, fontSize: 14, lineHeight: 1 }}>+</span>}
      </div>
      <div className="small text-black text-truncate w-100 mt-1" style={{ lineHeight: 1.15 }}>{name}</div>
      <div className="text-secondary w-100 text-truncate" style={{ fontSize: '.7rem', lineHeight: 1.1, minHeight: '.8rem' }}>{left || '\u00a0'}</div>
    </Tag>
  )
}

function NotesStrip({ actor, me }) {
  const [notes, setNotes] = useState([]); const [editing, setEditing] = useState(false); const [nowMs, setNowMs] = useState(() => Date.now())
  const load = useCallback(async () => { try { setNotes(await noteService.getAll(actor)) } catch { /* the strip is optional: stay quiet */ } }, [actor])
  useEffect(() => { load() }, [load]); useLive(load, { poll: 30000 })
  useEffect(() => { const t = setInterval(() => setNowMs(Date.now()), 30000); return () => clearInterval(t) }, []) // keeps "Xh left" fresh and drops expired notes
  const alive = notes.filter((n) => Date.parse(n.expiresAt) > nowMs)
  const mine = alive.find((n) => n.mine); const others = alive.filter((n) => !n.mine)
  return (
    <div className="mx-auto mb-3 px-2" style={{ maxWidth: COL }}>
      <div className="d-flex gap-3 overflow-auto pt-1 pb-1">
        <NoteItem text={mine ? mine.text : 'Add a note'} dim={!mine} user={me} name="Your note" left={mine ? timeLeft(mine.expiresAt, nowMs) : ''} plus={!mine} onClick={() => setEditing(true)} aria-label={mine ? 'Edit your note' : 'Add a note'} />
        {others.map((n) => <NoteItem key={n.id} as={Link} to={`/messages/chat?with=${n.userId}`} text={n.text} user={n.author} name={n.author?.username} left={timeLeft(n.expiresAt, nowMs)} aria-label={`Reply to ${n.author?.username}'s note`} />)}
      </div>
      {editing && <NoteEditor note={mine} actor={actor} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load() }} />}
    </div>
  )
}

function NoteEditor({ note, actor, onClose, onSaved }) {
  const [text, setText] = useState(note?.text || ''); const [hours, setHours] = useState(24); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const run = async (fn) => { setErr(''); setBusy(true); try { await fn(); onSaved() } catch (e) { setErr(e.message) } finally { setBusy(false) } }
  // Centered in the *visible* area, so the phone keyboard never covers the Share button.
  const [vv, setVv] = useState(() => ({ h: window.visualViewport?.height, t: window.visualViewport?.offsetTop || 0 }))
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setVv({ h: v.height, t: v.offsetTop }); v.addEventListener('resize', f); v.addEventListener('scroll', f); f(); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f) } }, [])
  return (
    <div className="position-fixed start-0 w-100 d-flex align-items-center justify-content-center p-3" style={{ top: vv.t, height: vv.h || '100%', zIndex: 2000, background: 'rgba(1,4,9,.6)' }} onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true">
      <div className="rounded-4 w-100 p-3 overflow-auto" style={{ maxWidth: 420, maxHeight: '100%', background: 'var(--gh-canvas)', color: 'var(--gh-fg)', border: '1px solid var(--gh-border)', boxShadow: 'var(--gh-shadow-lg)' }}>
        <div className="d-flex justify-content-between align-items-center mb-2"><h5 className="m-0">{note ? 'Your note' : 'New note'}</h5><button type="button" className="btn-close" aria-label="Close" onClick={onClose} /></div>
        <textarea className="form-control" rows={3} maxLength={NOTE_MAX} autoFocus placeholder="Share a thought, e.g. “Going to Cebu on Friday”" value={text} onChange={(e) => setText(e.target.value)} />
        <div className="d-flex justify-content-end small text-secondary mt-1 mb-2"><span>{text.length}/{NOTE_MAX}</span></div>
        <div className="mb-3">
          <div className="small fw-bold mb-1">Disappears after</div>
          <div className="d-flex gap-2" role="radiogroup" aria-label="How long the note stays">
            {NOTE_DURATIONS.map((h) => <button key={h} type="button" role="radio" aria-checked={hours === h} onClick={() => setHours(h)} className={`btn btn-sm flex-fill rounded-pill ${hours === h ? 'btn-primary' : 'btn-outline-secondary'}`}>{h} hour{h === 1 ? '' : 's'}</button>)}
          </div>
        </div>
        {err && <div className="alert alert-danger py-1">{err}</div>}
        <div className="d-flex gap-2">
          {note && <button type="button" className="btn btn-outline-danger" disabled={busy} onClick={() => run(() => noteService.remove(actor))}>Delete</button>}
          <button type="button" className="btn btn-primary fw-bold flex-grow-1" disabled={busy || !text.trim()} onClick={() => run(() => noteService.save(actor, text, hours))}>{busy ? 'Sharing…' : 'Share'}</button>
        </div>
      </div>
    </div>
  )
}

export default function Feed() {
  const actor = useActor(); const { openComposer } = useComposer(); const { query: q, setQuery } = useSearch()
  const [posts, setPosts] = useState(null); const [stats, setStats] = useState({}); const [me, setMe] = useState(null); const [type, setType] = useState(''); const [error, setError] = useState('')
  const load = useCallback(async () => {
    try { const list = await postService.getAll({ type, q }); setPosts(list); setStats(await engageService.getStats(list.map((p) => p.id), actor)); setError('') } catch (e) { setError(e.message) }
  }, [type, q, actor])
  useEffect(() => { load() }, [load]); useLive(load, { poll: 0 }) // new likes/comments from anyone show up without a reload
  useEffect(() => { if (actor) userService.getById(actor).then(setMe).catch(() => setMe(null)) }, [actor])
  useEffect(() => { window.addEventListener(POSTS_CHANGED, load); window.addEventListener('storage', load); return () => { window.removeEventListener(POSTS_CHANGED, load); window.removeEventListener('storage', load) } }, [load])

  // Only the first 10 cards are built; more are added as the bottom of the list nears the screen (keeps the page light).
  const PAGE = 10
  const [shown, setShown] = useState(PAGE); const moreRef = useRef(null)
  useEffect(() => { setShown(PAGE) }, [type, q])
  const hasMore = !!posts && shown < posts.length
  useEffect(() => {
    const el = moreRef.current; if (!el || !hasMore) return undefined
    if (!('IntersectionObserver' in window)) { setShown(posts.length); return undefined }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setShown((n) => n + PAGE) }, { rootMargin: '600px' })
    io.observe(el); return () => io.disconnect()
  }, [hasMore, shown, posts])

  const chip = (v, label) => <button key={label} type="button" onClick={() => setType(v)} className={`pb-filter${type === v ? ' on' : ''}`} aria-pressed={type === v}>{label}</button>
  return (
    <>
      {!q && <CreateBar me={me} onOpen={openComposer} />}
      {!q && <NotesStrip actor={actor} me={me} />}
      <div className="mx-auto px-2 pb-2 mb-3" style={{ maxWidth: COL, borderBottom: '1px solid rgba(128,128,128,.2)' }}>
        <div className="d-flex gap-2 flex-wrap">{chip('', 'All')}{chip('request', 'Requests')}{chip('trip', 'Trips')}</div>
      </div>
      {q && (
        <div className="container-fluid py-2 d-flex justify-content-between align-items-center" style={border}>
          <span className="text-secondary">Results for <b className="text-black">“{q}”</b>{posts ? ` · ${posts.length}` : ''}</span>
          <button className="btn btn-sm btn-outline-dark rounded-4" onClick={() => setQuery('')}>Clear search</button>
        </div>
      )}
      {error && <div className="alert alert-danger m-3">{error}</div>}
      {posts === null && !error && <p className="text-center text-secondary my-5">Loading feed…</p>}
      {posts?.length === 0 && (
        <div className="text-center my-5 px-3">
          <h5 className="fw-bold">{q || type ? 'No posts match your search' : 'Nothing here yet'}</h5>
          <p className="text-secondary">{q || type ? 'Try a different search or filter.' : 'Be the first to post a request or a trip.'}</p>
          <button className="btn btn-warning fw-bold" onClick={() => openComposer()}>Create a post</button>
        </div>
      )}
      {posts?.length > 0 && (
        <>
          <div className="mx-auto px-2 pb-4" style={{ maxWidth: COL, display: 'grid', gap: '1.25rem', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))' }}>
            {posts.slice(0, shown).map((p) => <PostCard key={p.id} post={p} actor={actor} me={me} stat={stats[p.id]} />)}
          </div>
          {hasMore && <div ref={moreRef} style={{ height: 1 }} />}
        </>
      )}
    </>
  )
}
