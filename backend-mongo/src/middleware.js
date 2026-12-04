import jwt from 'jsonwebtoken'
import User from './models/User.js'
import { fail } from './db.js'

export const sign = (u) => jwt.sign({ id: String(u._id) }, process.env.JWT_SECRET, { expiresIn: '7d' })
export const cookieOpts = (remember) => ({ httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', ...(remember ? { maxAge: 7 * 864e5 } : {}) })

// Re-checked against the database on every request, so suspension and role changes apply immediately.
export const requireAuth = async (req, _res, next) => {
  try {
    let id; try { id = jwt.verify(req.cookies?.token, process.env.JWT_SECRET).id } catch { fail(401, 'Please log in.') }
    const u = await User.findById(id).select('-passwordHash').lean()
    if (!u) fail(401, 'Please log in.')
    if (u.accountStatus === 'suspended') fail(403, 'Your account is suspended.')
    req.user = u; next()
  } catch (e) { next(e) }
}

export const requireAdmin = (req, _res, next) => (req.user?.role === 'admin' ? next() : next(Object.assign(new Error('Administrator access required.'), { status: 403 })))

// Tiny in-memory limiter for login attempts (per IP + identifier). Use a shared store (Redis) if you run several API instances.
const attempts = new Map()
export const loginLimiter = (req, _res, next) => {
  const key = `${req.ip}|${String(req.body?.identifier || '').toLowerCase()}`; const now = Date.now(); const rec = attempts.get(key)
  if (rec && now - rec.first < 15 * 60_000 && rec.n >= 10) return next(Object.assign(new Error('Too many attempts. Try again in a few minutes.'), { status: 429 }))
  if (!rec || now - rec.first >= 15 * 60_000) attempts.set(key, { n: 1, first: now }); else rec.n++
  req.loginKey = key; next()
}
export const loginSucceeded = (req) => attempts.delete(req.loginKey)
setInterval(() => { const cut = Date.now() - 15 * 60_000; for (const [k, v] of attempts) if (v.first < cut) attempts.delete(k) }, 5 * 60_000).unref()

// Generic limiter. Default key: IP + the email / number in the body. Pass keyOf(req) to count differently (e.g. by IP only).
export const rateLimit = (max, windowMs, keyOf = (req) => `${req.ip}|${String(req.body?.contact || req.body?.value || '').trim().toLowerCase()}`) => {
  const hits = new Map()
  setInterval(() => { const cut = Date.now() - windowMs; for (const [k, v] of hits) if (v.first < cut) hits.delete(k) }, 5 * 60_000).unref()
  return (req, _res, next) => {
    const key = keyOf(req); const t = Date.now(); const rec = hits.get(key)
    if (!rec || t - rec.first >= windowMs) { hits.set(key, { n: 1, first: t }); return next() }
    if (++rec.n > max) return next(Object.assign(new Error('Too many attempts. Try again in a few minutes.'), { status: 429 }))
    next()
  }
}

export const errorHandler = (err, _req, res, _next) => {
  if (err.code === 11000) {
    const k = Object.keys(err.keyPattern || {})[0]
    return res.status(409).json({ error: k === 'email' ? 'Email is already registered.' : k === 'username' ? 'Username is already taken.' : 'This already exists.' })
  }
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large.' })
  if (err.name === 'ValidationError') return res.status(400).json({ error: Object.values(err.errors || {})[0]?.message || 'Invalid data.' })
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid data.' })
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error.', code: err.status === 401 ? 'UNAUTHORIZED' : err.status === 403 ? 'FORBIDDEN' : err.status === 404 ? 'NOT_FOUND' : err.status === 409 ? 'CONFLICT' : undefined })
}
