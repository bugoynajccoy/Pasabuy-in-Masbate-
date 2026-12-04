import { Router } from 'express'
import { isMasbate } from '../lib/masbate.js'
import User from '../models/User.js'
import { Review } from '../models/index.js'
import Transaction from '../models/Transaction.js'
import { fail, h } from '../db.js'
import { requireAuth } from '../middleware.js'
import { oid, userPublic, escapeRe, isDataImage, clampStr, ser, mongoose } from '../lib/helpers.js'

const r = Router(); r.use(requireAuth)
const ratingOf = async (id) => { const [x] = await Review.aggregate([{ $match: { reviewedUserId: new mongoose.Types.ObjectId(id) } }, { $group: { _id: null, n: { $sum: 1 }, avg: { $avg: '$rating' } } }]); return { count: x?.n || 0, average: x ? Math.round(x.avg * 10) / 10 : 0 } }

// Everyone (used for names/avatars in lists). Public fields only; admins also get email/phone.
r.get('/users/all', h(async (req, res) => res.json((await User.find().select('-passwordHash').sort({ createdAt: -1 }).limit(2000).lean()).map((u) => userPublic(u, req.user)))))

// People anyone can find and message: active, non-admin accounts other than the caller.
r.get('/users', h(async (req, res) => {
  const q = String(req.query.q || '').trim(); const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 8, 1), 50)
  const f = { role: 'user', accountStatus: 'active', _id: { $ne: req.user._id } }
  if (q) { const re = new RegExp(escapeRe(q), 'i'); f.$or = [{ username: re }, { name: re }] }
  const rows = await User.find(f).select('name username verified avatar location bio createdAt').collation({ locale: 'en', strength: 2 }).sort(q ? { username: 1 } : { createdAt: -1 }).limit(limit).lean()
  res.json(rows.map((u) => ({ id: String(u._id), name: u.name, username: u.username, verified: !!u.verified, avatar: u.avatar || '', location: u.location || '', bio: u.bio || '' })))
}))

r.put('/users/me', h(async (req, res) => {
  const b = req.body || {}; const locked = !!req.user.verified // a verified name is locked to the name on the ID
  const name = locked ? req.user.name : clampStr(b.name, 100); if (!name) fail(400, 'Name is required.')
  if (b.phone && !/^(09|\+639)\d{9}$/.test(b.phone)) fail(400, 'Enter a valid PH mobile number.')
  if (b.avatar && !isDataImage(b.avatar, 400_000)) fail(400, 'That profile picture is too large. Choose a smaller one.')
  const u = await User.findById(req.user._id)
  if (b.location && !isMasbate(b.location)) fail(400, 'Choose a municipality inside Masbate province.')
  Object.assign(u, { name, phone: b.phone ?? u.phone, bio: clampStr(b.bio ?? u.bio, 500), location: clampStr(b.location ?? u.location, 100), avatar: b.avatar ?? u.avatar })
  await u.save(); res.json(userPublic(u, req.user))
}))

r.post('/presence', h(async (req, res) => { await User.updateOne({ _id: req.user._id }, { lastSeenAt: new Date() }); res.json({ ok: true }) }))
r.get('/users/:id/presence', h(async (req, res) => { const u = await User.findById(oid(req.params.id, 'User')).select('lastSeenAt').lean(); res.json({ lastSeen: u?.lastSeenAt ? +u.lastSeenAt : 0 }) }))

r.get('/users/:id', h(async (req, res) => {
  const id = oid(req.params.id, 'User')
  const [u, { average, count }] = await Promise.all([User.findById(id).lean(), ratingOf(String(id))]) // independent, so run together
  if (!u) fail(404, 'User not found.')
  res.json({ ...userPublic(u, req.user), rating: average, reviewCount: count })
}))

// Own and admin: everything. Anyone else: only completed deliveries (enough for the "deliveries" counter), no details.
r.get('/users/:id/transactions', h(async (req, res) => {
  const id = oid(req.params.id, 'User'); const full = String(req.user._id) === id || req.user.role === 'admin'
  const rows = await Transaction.find({ $or: [{ requesterId: id }, { travelerId: id }], ...(full ? {} : { transactionStatus: 'completed' }) }).sort({ createdAt: -1 }).limit(300).lean()
  res.json(rows.map((t) => (full ? ser(t) : { id: String(t._id), requesterId: String(t.requesterId), travelerId: String(t.travelerId), transactionStatus: t.transactionStatus, createdAt: t.createdAt })))
}))
export default r
