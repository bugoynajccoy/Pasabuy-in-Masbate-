import { Router } from 'express'
import User from '../models/User.js'
import { Note, Block, NOTE_MAX, NOTE_HOURS } from '../models/index.js'
import { fail, h } from '../db.js'
import { requireAuth } from '../middleware.js'
import { userSlim, withUsers } from '../lib/helpers.js'

const r = Router(); r.use(requireAuth)

// Everyone's live notes, mine first, then newest. People who blocked me (or whom I blocked) are left out.
r.get('/notes', h(async (req, res) => {
  const me = req.user._id
  const blocks = await Block.find({ $or: [{ blockerId: me }, { blockedId: me }] }).lean()
  const hidden = new Set(blocks.map((b) => String(b.blockerId) === String(me) ? String(b.blockedId) : String(b.blockerId)))
  const rows = (await Note.find({ expiresAt: { $gt: new Date() } }).sort({ updatedAt: -1 }).limit(60).lean()).filter((n) => !hidden.has(String(n.userId)))
  const users = await withUsers(User, rows.map((n) => n.userId))
  const out = rows.filter((n) => users.get(String(n.userId))?.accountStatus === 'active')
    .map((n) => ({ id: String(n._id), userId: String(n.userId), text: n.text, createdAt: n.updatedAt, expiresAt: n.expiresAt, author: userSlim(users.get(String(n.userId))), mine: String(n.userId) === String(me) }))
  res.json(out.sort((a, b) => Number(b.mine) - Number(a.mine)))
}))

r.put('/notes', h(async (req, res) => {
  const text = String(req.body?.text ?? '').trim().replace(/\s+/g, ' ')
  if (!text) fail(400, 'Write something first.'); if (text.length > NOTE_MAX) fail(400, `Notes can be up to ${NOTE_MAX} characters.`)
  const hours = req.body?.hours == null ? NOTE_HOURS : Number(req.body.hours); if (![1, 6, 12, 24].includes(hours)) fail(400, 'Choose how long the note stays: 1, 6, 12 or 24 hours.')
  const n = await Note.findOneAndUpdate({ userId: req.user._id }, { text, expiresAt: new Date(Date.now() + hours * 36e5) }, { upsert: true, new: true, setDefaultsOnInsert: true })
  res.json({ id: String(n._id), userId: String(n.userId), text: n.text, createdAt: n.updatedAt, expiresAt: n.expiresAt, author: userSlim(req.user), mine: true })
}))
r.delete('/notes/me', h(async (req, res) => { await Note.deleteOne({ userId: req.user._id }); res.json({ ok: true }) }))
export default r
