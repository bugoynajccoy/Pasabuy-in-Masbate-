import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CommentsSheet from './CommentsSheet.jsx'
import VerifiedBadge from './VerifiedBadge.jsx'
import { OfferForm, detailLines } from './Feed.jsx'
import { engageService, postService } from '../services/index.js'
import { initial, timeAgo, notifyPostsChanged } from '../utils/format.js'

const Icon = ({ id, size = 28 }) => <svg className="bi align-middle" style={{ width: size, height: size }} aria-hidden="true"><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>
const grad = (req) => (req ? 'linear-gradient(160deg,#f9a825,#ef6c00)' : 'linear-gradient(160deg,#1e88e5,#00897b)')
const shadow = { textShadow: '0 1px 6px rgba(0,0,0,.55)' }
const Stars = ({ n }) => <span aria-label={`${n} out of 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i} style={{ opacity: i <= Math.round(n) ? 1 : 0.3 }}>★</span>)}</span>

// ---- Profile grid tiles (TikTok / Instagram profile style) ----
export function ProfileTiles({ items, onOpen, empty }) {
  if (!items.length) return <div className="text-center text-secondary my-5 px-3">{empty}</div>
  return (
    <div className="p-1" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 3 }}>
      {items.map((it, i) => {
        const p = it.post, r = it.review, req = p?.type === 'request'
        return (
          <button key={(p || r).id} type="button" onClick={() => onOpen(i)} className="position-relative border-0 p-0 overflow-hidden text-white text-start" style={{ aspectRatio: '3 / 4', background: p ? grad(req) : 'linear-gradient(160deg,#6d4c41,#3e2723)' }} aria-label={p ? (req ? p.title : `${p.origin} to ${p.destination}`) : `Review ${r.rating}`}>
            {p?.image && <img src={p.image} alt="" className="w-100 h-100 position-absolute top-0 start-0" style={{ objectFit: 'cover' }} loading="lazy" />}
            <div className="position-absolute top-0 start-0 w-100 h-100" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.6), rgba(0,0,0,0) 55%)' }} />
            {p && <span className="position-absolute top-0 start-0 m-1 badge rounded-pill" style={{ background: 'rgba(0,0,0,.45)', fontSize: '.65rem' }}>{p.status === 'active' ? (req ? 'Request' : 'Trip') : p.status === 'closed' ? 'Matched' : p.status === 'expired' ? 'Expired' : 'Done'}</span>}
            <div className="position-absolute bottom-0 start-0 w-100 p-1 small fw-bold" style={{ ...shadow, lineHeight: 1.15 }}>
              {p && <div className="text-truncate">{req ? p.title : `${p.origin} → ${p.destination}`}</div>}
              {p && <div className="fw-normal" style={{ fontSize: '.7rem' }}>{req ? `${p.offerCount} offer${p.offerCount === 1 ? '' : 's'}` : `${p.spaceLeft} space left`}</div>}
              {r && <><div style={{ color: '#ffd54f' }}><Stars n={r.rating} /></div><div className="fw-normal text-truncate" style={{ fontSize: '.7rem' }}>{r.comment || 'No comment'}</div></>}
            </div>
          </button>
        )
      })}
    </div>
  )
}

function RailBtn({ icon, label, onClick, active, to, ariaLabel }) {
  const inner = <><span className="d-flex align-items-center justify-content-center rounded-circle" style={{ width: 48, height: 48, background: 'rgba(0,0,0,.35)', color: active ? '#ff4d6d' : '#fff' }}><Icon id={icon} /></span>{label !== undefined && <span className="small fw-bold mt-1" style={shadow}>{label}</span>}</>
  const cls = 'd-flex flex-column align-items-center text-white text-decoration-none border-0 bg-transparent p-0'
  return to ? <Link to={to} className={cls} aria-label={ariaLabel}>{inner}</Link> : <button type="button" className={cls} onClick={onClick} aria-label={ariaLabel} aria-pressed={active}>{inner}</button>
}

function PostSlide({ post, actor, me, stat, onComment, onOffer, onClose }) {
  const mine = post.userId === actor, req = post.type === 'request', name = post.author?.username || 'unknown'
  const [like, setLike] = useState({ liked: !!stat?.liked, likes: stat?.likes || 0 }); const [pop, setPop] = useState(false); const [msg, setMsg] = useState('')
  useEffect(() => { setLike({ liked: !!stat?.liked, likes: stat?.likes || 0 }) }, [stat?.liked, stat?.likes])
  const toggle = async (only) => {
    if (only === 'like' && like.liked) return
    const prev = like; setLike({ liked: !prev.liked, likes: prev.likes + (prev.liked ? -1 : 1) })
    try { setLike(await engageService.toggleLike(actor, 'post', post.id)) } catch { setLike(prev) }
  }
  const dbl = () => { toggle('like'); setPop(true); setTimeout(() => setPop(false), 700) }
  const share = async () => {
    const text = `${req ? post.title : `${post.origin} to ${post.destination}`} on Pasabuy`
    try { if (navigator.share) { await navigator.share({ title: 'Pasabuy', text, url: window.location.origin }); return } await navigator.clipboard.writeText(`${text} ${window.location.origin}`); setMsg('Copied') } catch (e) { if (e?.name !== 'AbortError') setMsg('Could not share') }
    setTimeout(() => setMsg(''), 2000)
  }
  const profile = mine ? '/profile' : `/profile?user=${post.userId}`
  return (
    <section className="position-relative text-white overflow-hidden" style={{ height: '100dvh', scrollSnapAlign: 'start', scrollSnapStop: 'always', background: grad(req) }} onDoubleClick={dbl}>
      {post.image
        ? <img src={post.image} alt={post.title} className="w-100 h-100 position-absolute top-0 start-0" style={{ objectFit: 'cover' }} />
        : <div className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-center p-5"><span className={`pb-badge ${req ? 'request' : 'trip'} mb-3`}>{req ? 'Item request' : 'Trip'}</span><div className="fw-bold" style={{ fontSize: 'clamp(1.8rem, 8vw, 3rem)', lineHeight: 1.1 }}>{req ? post.title : `${post.origin} → ${post.destination}`}</div></div>}
      <div className="position-absolute bottom-0 start-0 w-100" style={{ height: '55%', background: 'linear-gradient(to top, rgba(0,0,0,.75), rgba(0,0,0,0))', pointerEvents: 'none' }} />
      {pop && <span className="position-absolute top-50 start-50 translate-middle" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.5))', pointerEvents: 'none' }}><Icon id="bi-heart-fill" size={100} /></span>}

      <div className="position-absolute start-0 bottom-0 p-3 pe-5 me-4" style={{ maxWidth: '100%', paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <div className="d-flex align-items-center gap-2 mb-2">
          <Link to={profile} onClick={onClose} className="text-white text-decoration-none fw-bold" style={shadow}>@{name}{post.author?.verified && <VerifiedBadge size={14} />}</Link>
          <small style={shadow}>{timeAgo(post.createdAt)}</small>
        </div>
        <div className="fw-bold" style={{ ...shadow, lineHeight: 1.3 }}>{detailLines(post).map((l) => <div key={l}>{l}</div>)}</div>
        {post.description && <div className="mt-1" style={{ ...shadow, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{post.description}</div>}
        {!mine && req && <button type="button" className="btn btn-warning fw-bold mt-3 rounded-pill px-4" onClick={onOffer}>Offer to deliver</button>}
        {mine && <small className="d-block mt-2 opacity-75" style={shadow}>This is your {req ? 'request' : 'trip'}</small>}
      </div>

      <div className="position-absolute end-0 d-flex flex-column align-items-center gap-3 pe-2" style={{ bottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <Link to={profile} onClick={onClose} aria-label={`View ${name} profile`} className="rounded-circle overflow-hidden bg-primary d-flex align-items-center justify-content-center text-white fw-bold fs-4" style={{ width: 48, height: 48, border: '2px solid #fff' }}>{post.author?.avatar ? <img src={post.author.avatar} alt="" className="w-100 h-100" style={{ objectFit: 'cover' }} /> : initial(name)}</Link>
        <RailBtn icon={like.liked ? 'bi-heart-fill' : 'bi-heart'} label={like.likes} active={like.liked} onClick={() => toggle()} ariaLabel={like.liked ? 'Unlike' : 'Like'} />
        <RailBtn icon="bi-chat" label={stat?.comments || 0} onClick={onComment} ariaLabel="Comments" />
        {!mine && (req ? <RailBtn icon="bi-bag" label="Offer" onClick={onOffer} ariaLabel="Offer to deliver" /> : null)}
        {!mine && <RailBtn icon="bi-send" label="Message" to={`/messages/chat?with=${post.userId}&post=${post.id}`} ariaLabel={`Message ${name}`} />}
        <RailBtn icon="bi-share" label={msg || 'Share'} onClick={share} ariaLabel="Share" />
      </div>
    </section>
  )
}

function ReviewSlide({ review }) {
  const rv = review.reviewer
  return (
    <section className="position-relative text-white d-flex flex-column align-items-center justify-content-center text-center p-4" style={{ height: '100dvh', scrollSnapAlign: 'start', scrollSnapStop: 'always', background: 'linear-gradient(160deg,#6d4c41,#3e2723)' }}>
      <div className="mb-3" style={{ fontSize: '3rem', color: '#ffd54f' }}><Stars n={review.rating} /></div>
      <div className="display-4 fw-bold">{review.rating.toFixed(1)}</div>
      {review.comment && <p className="fs-4 mt-3" style={{ maxWidth: 520, overflowWrap: 'anywhere' }}>“{review.comment}”</p>}
      <div className="d-flex align-items-center gap-2 mt-4">
        <div className="rounded-circle overflow-hidden bg-primary d-flex align-items-center justify-content-center fw-bold" style={{ width: 44, height: 44 }}>{rv?.avatar ? <img src={rv.avatar} alt="" className="w-100 h-100" style={{ objectFit: 'cover' }} /> : initial(rv?.username)}</div>
        <div className="text-start"><div className="fw-bold">@{rv?.username || 'deleted user'}</div>{review.createdAt && <small className="opacity-75">{timeAgo(review.createdAt)}</small>}</div>
      </div>
    </section>
  )
}

// Full-screen vertical swipe viewer. items = [{ post } | { review }]
export default function ProfileViewer({ items, startIndex = 0, actor, me, onClose }) {
  const scroller = useRef(null); const [stats, setStats] = useState({}); const [comments, setComments] = useState(null); const [offer, setOffer] = useState(null); const [done, setDone] = useState(false); const [idx, setIdx] = useState(startIndex)
  const ids = items.filter((i) => i.post).map((i) => i.post.id)
  const loadStats = useCallback(async () => { if (ids.length) try { setStats(await engageService.getStats(ids, actor)) } catch { /* optional */ } }, [ids.join(','), actor]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadStats() }, [loadStats])
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = startIndex * el.clientHeight }, [startIndex])
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    const k = (e) => {
      if (comments || offer) return
      const el = scroller.current
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowDown') { e.preventDefault(); el?.scrollBy({ top: el.clientHeight, behavior: 'smooth' }) }
      else if (e.key === 'ArrowUp') { e.preventDefault(); el?.scrollBy({ top: -el.clientHeight, behavior: 'smooth' }) }
    }
    window.addEventListener('keydown', k); return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose, comments, offer])
  const onScroll = (e) => { const el = e.currentTarget; setIdx(Math.round(el.scrollTop / el.clientHeight)) }
  const go = (d) => { const el = scroller.current; el?.scrollBy({ top: d * el.clientHeight, behavior: 'smooth' }) }
  return (
    <div className="position-fixed top-0 start-0 w-100 bg-black" style={{ height: '100dvh', zIndex: 1900 }} role="dialog" aria-modal="true" aria-label="Posts">
      <div ref={scroller} onScroll={onScroll} className="w-100 h-100" style={{ overflowY: 'scroll', scrollSnapType: 'y mandatory', overscrollBehavior: 'contain' }}>
        {items.map((it) => it.post
          ? <PostSlide key={it.post.id} post={it.post} actor={actor} me={me} stat={stats[it.post.id]} onComment={() => setComments(it.post)} onOffer={() => { setDone(false); setOffer(it.post) }} onClose={onClose} />
          : <ReviewSlide key={it.review.id} review={it.review} />)}
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="position-absolute border-0 d-flex align-items-center justify-content-center rounded-circle text-white" style={{ top: 'max(.75rem, env(safe-area-inset-top))', left: '.75rem', width: 40, height: 40, background: 'rgba(0,0,0,.4)' }}><Icon id="bi-chevron-left" size={22} /></button>
      <div className="position-absolute text-white small fw-bold" style={{ top: 'max(1rem, env(safe-area-inset-top))', right: '1rem', ...shadow }}>{idx + 1} / {items.length}</div>
      <div className="d-none d-md-flex flex-column gap-2 position-absolute top-50 translate-middle-y" style={{ right: '.75rem', marginRight: 70 }}>
        <button type="button" className="btn btn-dark rounded-circle" disabled={idx === 0} onClick={() => go(-1)} aria-label="Previous">↑</button>
        <button type="button" className="btn btn-dark rounded-circle" disabled={idx >= items.length - 1} onClick={() => go(1)} aria-label="Next">↓</button>
      </div>
      {comments && <CommentsSheet post={comments} actor={actor} me={me} onClose={() => { setComments(null); loadStats() }} onChanged={loadStats} />}
      {offer && (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-end align-items-md-center justify-content-center" style={{ zIndex: 2000, background: 'rgba(0,0,0,.5)' }} onMouseDown={(e) => e.target === e.currentTarget && setOffer(null)}>
          <div className="bg-white text-black rounded-top-4 w-100 p-3" style={{ maxWidth: 480 }}>
            <div className="d-flex justify-content-between align-items-center"><h5 className="m-0">Offer to deliver</h5><button type="button" className="btn-close" aria-label="Close" onClick={() => setOffer(null)} /></div>
            {done ? <div className="alert alert-success my-3">Offer sent! The requester has been notified.</div> : <OfferForm post={offer} actor={actor} onDone={(ok) => { if (ok) setDone(true); else setOffer(null) }} />}
          </div>
        </div>
      )}
    </div>
  )
}
