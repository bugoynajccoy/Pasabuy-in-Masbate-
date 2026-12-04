import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import useActor from '../hooks/useActor.js'
import { postService, userService } from '../services/index.js'
import { POSTS_CHANGED } from '../utils/format.js'
import { useSearch } from './SearchSheet.jsx'
import { Avatar } from './MessageList.jsx'
import TownMap, { TOWN_SHAPES } from './TownMap.jsx'

// Right column of the desktop home (like Instagram's side panel): who you are + a real map of Masbate.
// The map is drawn from the official municipality boundaries (works offline). Towns with more active posts are greener;
// tap a town to filter the feed to it, tap again to clear.

export default function HomeRail() {
  const actor = useActor(); const { query, setQuery } = useSearch()
  const [me, setMe] = useState(null); const [posts, setPosts] = useState([])
  const load = useCallback(() => { postService.getAll({}).then(setPosts).catch(() => {}) }, [])
  useEffect(() => { load(); window.addEventListener(POSTS_CHANGED, load); window.addEventListener('storage', load); return () => { window.removeEventListener(POSTS_CHANGED, load); window.removeEventListener('storage', load) } }, [load])
  useEffect(() => { if (actor) userService.getById(actor).then(setMe).catch(() => setMe(null)) }, [actor])

  const counts = useMemo(() => {
    const c = {}
    posts.forEach((p) => new Set([p.origin, p.destination]).forEach((n) => { if (n) c[n] = (c[n] || 0) + 1 }))
    return c
  }, [posts])
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const pick = (n) => setQuery(query === n ? '' : n)

  return (
    <div className="pb-rail">
      {me && (
        <Link to="/profile" className="pb-rail-me text-decoration-none">
          <Avatar user={me} size={48} />
          <div className="min-w-0"><div className="fw-bold text-truncate">{me.username}</div><small className="text-secondary">{me.name || 'Your profile'}</small></div>
        </Link>
      )}
      <div className="d-flex justify-content-between align-items-center mt-3 mb-2">
        <span className="fw-bold text-secondary">Around Masbate</span>
        {query && TOWN_SHAPES.some((s) => s.name === query) && <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setQuery('')}>Clear filter</button>}
      </div>
      <TownMap counts={counts} selected={TOWN_SHAPES.some((x) => x.name === query) ? query : ''} onPick={pick} hint="Tap a town to filter the feed" />
      {top.length > 0 && (
        <div className="mt-3">
          <div className="fw-bold text-secondary mb-2">Busiest towns</div>
          {top.map(([n, c]) => (
            <button key={n} type="button" onClick={() => pick(n)} className={`pb-rail-row ${query === n ? 'on' : ''}`}>
              <span className="text-truncate">{n}</span><span className="pb-badge-count">{c}</span>
            </button>
          ))}
        </div>
      )}
      <p className="text-secondary mt-4 mb-0" style={{ fontSize: 11 }}>Boundaries: PSA, NAMRIA via OCHA COD-AB (CC BY-IGO) · © Pasabuy</p>
    </div>
  )
}
