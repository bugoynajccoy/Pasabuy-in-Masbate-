import { useEffect, useState } from 'react'
import useLive from './useLive.js'
import { USE_API } from '../services/config.js'
import { api } from '../services/http.js'

const KEY = (id) => `pb_seen_${id}`
// Heartbeat: marks the logged-in user as "active now" while a tab is open. API mode stores it on the server (users.lastSeenAt).
export function useHeartbeat(userId) {
  useEffect(() => {
    if (!userId) return undefined
    const beat = () => {
      if (USE_API) { api('/presence', { method: 'POST', silent: true }).catch(() => {}); return }
      try { localStorage.setItem(KEY(userId), String(Date.now())) } catch { /* ignore */ }
    }
    beat(); const iv = setInterval(beat, 15000); window.addEventListener('focus', beat)
    return () => { clearInterval(iv); window.removeEventListener('focus', beat) }
  }, [userId])
}
const read = (id) => { try { return Number(localStorage.getItem(KEY(id))) || 0 } catch { return 0 } }
export function usePresence(otherId) {
  const [seen, setSeen] = useState(() => (USE_API ? 0 : read(otherId)))
  const refresh = () => { if (USE_API) { if (otherId) api(`/users/${otherId}/presence`).then((d) => setSeen(d.lastSeen || 0)).catch(() => {}) } else setSeen(read(otherId)) }
  useEffect(() => { setSeen(USE_API ? 0 : read(otherId)); refresh() }, [otherId]) // eslint-disable-line react-hooks/exhaustive-deps
  useLive(refresh, { poll: 15000 })
  const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 15000); return () => clearInterval(i) }, [])
  if (!seen) return 'Offline'
  const mins = Math.floor((Date.now() - seen) / 60000)
  if (Date.now() - seen < 40000) return 'Active now'
  if (mins < 60) return `Active ${Math.max(mins, 1)}m ago`
  if (mins < 1440) return `Active ${Math.floor(mins / 60)}h ago`
  return 'Offline'
}
