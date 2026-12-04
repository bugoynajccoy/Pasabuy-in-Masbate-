import { Router } from 'express'
import { requireAuth } from '../middleware.js'
import { subscribe } from '../lib/live.js'

const r = Router()
// One long-lived connection per open tab. Uses the same httpOnly login cookie as every other route.
r.get('/live', requireAuth, (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  res.flushHeaders?.(); res.write('retry: 3000\n\n'); res.flush?.()
  const off = subscribe(req.user._id, res)
  const beat = setInterval(() => { try { res.write(': ping\n\n'); res.flush?.() } catch { /* closed */ } }, 25000) // keeps proxies from closing an idle connection
  req.on('close', () => { clearInterval(beat); off() })
})
export default r
