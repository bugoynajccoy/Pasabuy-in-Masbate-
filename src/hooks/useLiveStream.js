import { useEffect } from 'react'
import { API_BASE, USE_API } from '../services/config.js'

// Real-time push (Server-Sent Events). The API pings this tab the moment a message or notification arrives,
// and we fire 'pb:data' so every open screen (badges, chat, lists) refreshes right away. The slow polls stay as a safety net.
export default function useLiveStream(userId) {
  useEffect(() => {
    if (!USE_API || !userId || typeof EventSource === 'undefined') return undefined
    const ping = () => window.dispatchEvent(new CustomEvent('pb:data', { detail: 'live' }))
    const es = new EventSource(`${API_BASE}/live`, { withCredentials: true })
    es.addEventListener('message', ping); es.addEventListener('notification', ping)
    let dropped = false
    es.onerror = () => { dropped = true } // EventSource reconnects by itself
    es.onopen = () => { if (dropped) { dropped = false; ping() } } // catch up on anything missed while offline
    return () => es.close()
  }, [userId])
}
