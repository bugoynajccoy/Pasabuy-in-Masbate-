import { Router } from 'express'
import User from '../models/User.js'
import Post from '../models/Post.js'
import Transaction from '../models/Transaction.js'
import { Message, ChatPref, Block, Notification, notify } from '../models/index.js'
import { push } from '../lib/live.js'
import { track } from '../models/Activity.js'
import { fail, h } from '../db.js'
import { requireAuth } from '../middleware.js'
import { oid, ser, userSlim, withUsers, conversationId } from '../lib/helpers.js'

const r = Router(); r.use(requireAuth)
const ACTIVE_PAID = ['paid', 'in_transit', 'delivered']
const otherOf = (conv, uid) => String(conv).split('__').find((x) => x !== String(uid))
const member = (conv, uid) => { const parts = String(conv).split('__'); if (parts.length !== 2 || !parts.includes(String(uid))) fail(403, 'You cannot open this conversation.'); return otherOf(conv, uid) }
const prefOf = async (uid, conv) => (await ChatPref.findOne({ userId: uid, conversationId: conv }).lean()) || { userId: uid, conversationId: conv, muted: false, pinned: false, clearedAt: null }
const isBlocked = (a, b) => Block.exists({ $or: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }).then(Boolean)

r.get('/conversations', h(async (req, res) => {
  const uid = String(req.user._id)
  // Independent database queries run together (each one is a round trip to Atlas), instead of one after another.
  const [mine, prefRows] = await Promise.all([Message.find({ $or: [{ senderId: uid }, { receiverId: uid }] }).sort({ createdAt: 1 }).lean(), ChatPref.find({ userId: uid }).lean()])
  const by = {}
  for (const m of mine) (by[m.conversationId] ||= []).push(m)
  const prefs = new Map(prefRows.map((p) => [p.conversationId, p]))
  const others = [...new Set(Object.keys(by).map((id) => otherOf(id, uid)))]
  const relIds = [...new Set(mine.map((m) => m.relatedId).filter((x) => /^[a-f0-9]{24}$/i.test(x || '')))]
  const [users, txs, postRows] = await Promise.all([
    withUsers(User, others),
    Transaction.find({ transactionStatus: { $ne: 'cancelled' }, $or: [{ requesterId: uid, travelerId: { $in: others } }, { travelerId: uid, requesterId: { $in: others } }] }).sort({ createdAt: -1 }).lean(),
    Post.find({ _id: { $in: relIds } }).lean(),
  ])
  const posts = new Map(postRows.map((p) => [String(p._id), p]))
  const out = []
  for (const [id, all] of Object.entries(by)) {
    const pref = prefs.get(id) || {}; const ms = all.filter((m) => !pref.clearedAt || m.createdAt > pref.clearedAt); if (!ms.length) continue
    const last = ms.at(-1); const otherId = otherOf(id, uid); const o = users.get(otherId)
    const tx = txs.find((t) => [String(t.requesterId), String(t.travelerId)].includes(otherId)) || null
    const relId = [...ms].reverse().find((m) => m.relatedId)?.relatedId; const post = relId ? posts.get(relId) || null : null
    out.push({ id, otherId, otherUsername: o?.username, other: userSlim(o), last: ser(last), tx: tx && ser(tx), post: post && ser(post), pinned: !!pref.pinned, muted: !!pref.muted,
      unread: ms.filter((m) => String(m.receiverId) === uid && !m.read).length })
  }
  out.sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || String(b.last.createdAt).localeCompare(String(a.last.createdAt)))
  res.json(out)
}))

// Opening a thread marks what you received as read.
r.get('/conversations/:conv/messages', h(async (req, res) => {
  const conv = req.params.conv; member(conv, req.user._id)
  // The bell entries for this chat count as read too, otherwise the bell keeps a red count for messages you already read.
  const [, , pref] = await Promise.all([Message.updateMany({ conversationId: conv, receiverId: req.user._id, read: false }, { read: true }), Notification.updateMany({ userId: req.user._id, type: 'message', relatedId: conv, isRead: false }, { isRead: true }), prefOf(req.user._id, conv)])
  const cleared = pref.clearedAt
  res.json((await Message.find({ conversationId: conv, ...(cleared ? { createdAt: { $gt: cleared } } : {}) }).sort({ createdAt: 1 }).lean()).map(ser))
}))

r.post('/messages', h(async (req, res) => {
  const { receiverId, content, relatedId = null, image = '' } = req.body || {}; const text = String(content || '').trim()
  const img = typeof image === 'string' ? image : ''
  if (!text && !img) fail(400, 'Message cannot be empty.')
  if (img && !/^data:image\/(jpeg|png|webp);base64,/.test(img)) fail(400, 'Unsupported image.')
  if (img.length > 1_500_000) fail(400, 'That photo is too large.'); if (text.length > 1000) fail(400, 'Message is too long (1000 characters max).')
  const rid = String(receiverId || ''); if (!/^[a-f0-9]{24}$/i.test(rid) || rid === String(req.user._id) || !(await User.exists({ _id: rid }))) fail(400, 'Choose a valid recipient.')
  if (await isBlocked(req.user._id, rid)) fail(403, 'You can no longer message this user.')
  const conv = conversationId(req.user._id, rid)
  const m = await Message.create({ conversationId: conv, senderId: req.user._id, receiverId: rid, content: text, image: img, relatedId: relatedId ? String(relatedId) : null })
  track('message', req.user._id)
  if (!(await prefOf(rid, conv)).muted) await notify({ userId: rid, type: 'message', message: img ? `${req.user.username} sent you a photo.` : `New message from ${req.user.username}.`, relatedId: conv, link: `/messages/chat?with=${req.user._id}` })
  push(rid, 'message') // also when the chat is muted: the open chat and the Messages badge still update instantly
  res.status(201).json(ser(m))
}))

r.get('/messages/unread-count', h(async (req, res) => res.json({ count: await Message.countDocuments({ receiverId: req.user._id, read: false }) })))

// ---- per-user chat settings
r.get('/conversations/:conv/prefs', h(async (req, res) => {
  const o = member(req.params.conv, req.user._id); const p = await prefOf(req.user._id, req.params.conv)
  res.json({ userId: String(req.user._id), conversationId: req.params.conv, muted: !!p.muted, pinned: !!p.pinned, clearedAt: p.clearedAt || '', blocked: await isBlocked(req.user._id, o), blockedByMe: !!(await Block.exists({ blockerId: req.user._id, blockedId: o })) })
}))
r.put('/conversations/:conv/prefs', h(async (req, res) => {
  member(req.params.conv, req.user._id); const set = {}
  for (const k of ['muted', 'pinned']) if (typeof req.body?.[k] === 'boolean') set[k] = req.body[k]
  await ChatPref.updateOne({ userId: req.user._id, conversationId: req.params.conv }, { $set: set }, { upsert: true }); res.json({ ok: true })
}))
// Hides history for this user only: everything up to the latest existing message.
r.post('/conversations/:conv/clear', h(async (req, res) => {
  member(req.params.conv, req.user._id)
  const last = await Message.findOne({ conversationId: req.params.conv }).sort({ createdAt: -1 }).lean()
  await ChatPref.updateOne({ userId: req.user._id, conversationId: req.params.conv }, { $set: { clearedAt: last?.createdAt || new Date(), pinned: false } }, { upsert: true }); res.json({ ok: true })
}))

r.get('/blocks/:otherId', h(async (req, res) => res.json({ blocked: await isBlocked(req.user._id, oid(req.params.otherId, 'User')) })))
r.post('/blocks', h(async (req, res) => {
  const o = oid(req.body?.otherId, 'User'); if (o === String(req.user._id)) fail(400, 'You cannot block yourself.')
  if (await Block.exists({ blockerId: req.user._id, blockedId: o })) return res.json({ ok: true })
  if (await Transaction.exists({ transactionStatus: { $in: ACTIVE_PAID }, $or: [{ requesterId: req.user._id, travelerId: o }, { requesterId: o, travelerId: req.user._id }] })) fail(409, "You can't block while a payment is held for an active transaction.")
  await Block.create({ blockerId: req.user._id, blockedId: o }); res.status(201).json({ ok: true })
}))
r.delete('/blocks/:otherId', h(async (req, res) => { await Block.deleteOne({ blockerId: req.user._id, blockedId: oid(req.params.otherId, 'User') }); res.json({ ok: true }) }))
export default r
