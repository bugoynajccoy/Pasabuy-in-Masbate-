import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { userService } from '../services/index.js'
import { Avatar } from './MessageList.jsx'
import VerifiedBadge from './VerifiedBadge.jsx'
import ScanButton from './ScanButton.jsx'

// Messenger-style full-screen search for Messages:
//  before typing → row of recent chat profiles + recent searches (people you opened, or text you searched)
//  while typing  → your conversations that match, then people from the whole app (open or start a chat)
const MAX_RECENT = 10
const Icon = ({ id, cls = 'bi-md' }) => <svg className={`bi ${cls} align-middle`}><use href={`/instagram-icons/sprite.svg#${id}`} /></svg>
const slim = (u) => ({ type: 'user', id: u.id, username: u.username, name: u.name || '', avatar: u.avatar || '', verified: !!u.verified })

export default function MessageSearch({ actor, items, onClose }) {
  const nav = useNavigate(); const input = useRef(null)
  const key = `pb_msg_recent_${actor}`
  const [q, setQ] = useState(''); const [people, setPeople] = useState([]); const [busy, setBusy] = useState(false)
  const [recent, setRecent] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] } })
  const [box, setBox] = useState(() => ({ h: window.visualViewport?.height, t: window.visualViewport?.offsetTop || 0 }))
  const s = q.trim().toLowerCase()

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o } }, [onClose])
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setBox({ h: v.height, t: v.offsetTop }); v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f) } }, [])

  const save = (list) => { setRecent(list); try { localStorage.setItem(key, JSON.stringify(list)) } catch { /* ignore */ } }
  const same = (a, b) => a.type === b.type && (a.type === 'user' ? a.id === b.id : a.q.toLowerCase() === b.q.toLowerCase())
  const remember = (entry) => save([entry, ...recent.filter((r) => !same(r, entry))].slice(0, MAX_RECENT))
  const openChat = (u) => { remember(slim(u)); onClose(); nav(`/messages/chat?with=${u.id}`) }

  // recent chat profiles = people you've talked to, newest first
  const profiles = useMemo(() => (items || []).filter((c) => c.other).sort((a, b) => String(b.last?.createdAt).localeCompare(String(a.last?.createdAt))).slice(0, 12), [items])

  // your conversations that match (name or message text)
  const convs = useMemo(() => (!s ? [] : (items || []).filter((c) => c.other && ((c.otherUsername || '').toLowerCase().includes(s) || (c.last?.content || '').toLowerCase().includes(s)))), [items, s])

  // people from the whole app (debounced)
  useEffect(() => {
    if (!s) { setPeople([]); setBusy(false); return }
    setBusy(true); let live = true
    const t = setTimeout(() => { userService.search(actor, s, 10).then((r) => { if (live) { setPeople(r); setBusy(false) } }).catch(() => { if (live) { setPeople([]); setBusy(false) } }) }, 200)
    return () => { live = false; clearTimeout(t) }
  }, [s, actor])
  const known = new Set(convs.map((c) => c.otherId))
  const morePeople = people.filter((p) => !known.has(p.id))

  const sheet = { top: box.t, height: box.h || '100%', zIndex: 3500, background: 'var(--gh-canvas)', color: 'var(--gh-fg)' }
  const rowCls = 'd-flex align-items-center gap-3 w-100 px-3 py-2 border-0 bg-transparent text-start'
  const name = (u) => <span className="fw-bold text-truncate">{u.username}{u.verified && <VerifiedBadge size={14} />}</span>

  return createPortal(
    <div className="position-fixed start-0 w-100 d-flex flex-column" style={sheet} role="dialog" aria-modal="true" aria-label="Search messages">
      <div className="d-flex align-items-center gap-2 p-2 flex-shrink-0" style={{ paddingTop: 'max(.5rem, env(safe-area-inset-top, 0px))', borderBottom: '1px solid var(--gh-border)' }}>
        <button type="button" className="btn border-0 d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 40, height: 40 }} aria-label="Back" onClick={onClose}><Icon id="bi-chevron-left" /></button>
        <div className="position-relative flex-grow-1">
          <input ref={input} type="search" enterKeyHint="search" placeholder="Search messages and people" aria-label="Search messages and people" className="form-control rounded-5 pe-5" value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) remember({ type: 'text', q: q.trim() }) }} />
          {!q && <ScanButton className="position-absolute top-50 end-0 translate-middle-y me-1" onResult={(path) => { onClose(); nav(path) }} />}
          {q && <button type="button" className="btn border-0 position-absolute top-50 end-0 translate-middle-y me-1 d-flex align-items-center justify-content-center" style={{ width: 32, height: 32 }} aria-label="Clear" onClick={() => { setQ(''); input.current?.focus() }}><Icon id="bi-x" /></button>}
        </div>
      </div>

      <div className="flex-grow-1 overflow-auto" style={{ minHeight: 0, overscrollBehavior: 'contain' }}>
        {!s ? (
          <>
            {profiles.length > 0 && (
              <section className="pt-3" aria-label="Recent chats">
                <h6 className="fw-bold px-3 mb-2">Recent chats</h6>
                <div className="d-flex gap-3 px-3 pb-3 overflow-auto">
                  {profiles.map((c) => (
                    <button key={c.id} type="button" className="border-0 bg-transparent p-0 text-center flex-shrink-0" style={{ width: 68 }} onClick={() => openChat(c.other)}>
                      <div className="position-relative d-inline-block"><Avatar user={c.other} size={60} />{c.unread > 0 && <span className="position-absolute rounded-circle border border-2" style={{ width: 14, height: 14, right: 0, bottom: 2, background: 'var(--gh-blue)', borderColor: 'var(--gh-canvas)' }} aria-label="Unread" />}</div>
                      <div className="small text-truncate mt-1">{c.otherUsername}</div>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section aria-label="Recent searches">
              <div className="d-flex justify-content-between align-items-center px-3 pt-2 pb-1"><h6 className="fw-bold m-0">Recent searches</h6>{recent.length > 0 && <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => save([])}>Clear all</button>}</div>
              {recent.length === 0 && <p className="text-secondary px-3 py-3 m-0">No recent searches. Find a friend, traveler or requester by name.</p>}
              {recent.map((r) => (
                <div key={r.type === 'user' ? 'u' + r.id : 't' + r.q} className="d-flex align-items-center">
                  {r.type === 'user'
                    ? <button type="button" className={rowCls} onClick={() => openChat(r)}><Avatar user={r} size={44} /><span className="d-flex flex-column min-w-0">{name(r)}{r.name && <small className="text-secondary text-truncate">{r.name}</small>}</span></button>
                    : <button type="button" className={rowCls} onClick={() => { setQ(r.q); input.current?.focus() }}><span className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: 44, height: 44, background: 'var(--gh-btn-bg)', border: '1px solid var(--gh-border)' }}><Icon id="bi-clock-history" /></span><span className="text-truncate">{r.q}</span></button>}
                  <button type="button" className="btn border-0 flex-shrink-0 me-2" aria-label="Remove" onClick={() => save(recent.filter((x) => !same(x, r)))}><Icon id="bi-x" /></button>
                </div>
              ))}
            </section>
          </>
        ) : (
          <>
            {convs.length > 0 && (
              <section className="pt-2" aria-label="Your chats">
                <h6 className="fw-bold px-3 pt-2 mb-1">Chats</h6>
                {convs.map((c) => (
                  <button key={c.id} type="button" className={rowCls} onClick={() => openChat(c.other)}>
                    <Avatar user={c.other} size={48} />
                    <span className="d-flex flex-column min-w-0">{name(c.other)}<small className="text-secondary text-truncate">{c.last?.content || (c.last?.image ? '📷 Photo' : '')}</small></span>
                  </button>
                ))}
              </section>
            )}
            {morePeople.length > 0 && (
              <section className="pt-2" aria-label="People">
                <h6 className="fw-bold px-3 pt-2 mb-1">People</h6>
                {morePeople.map((u) => (
                  <button key={u.id} type="button" className={rowCls} onClick={() => openChat(u)}>
                    <Avatar user={u} size={48} />
                    <span className="d-flex flex-column min-w-0">{name(u)}<small className="text-secondary text-truncate">{u.name}{u.location ? ` · ${u.location}` : ''}</small></span>
                  </button>
                ))}
              </section>
            )}
            {busy && !convs.length && !morePeople.length && <p className="text-center text-secondary my-5">Searching…</p>}
            {!busy && !convs.length && !morePeople.length && <p className="text-center text-secondary my-5 px-4">No results for “{q.trim()}”.</p>}
          </>
        )}
      </div>
    </div>, document.body)
}
