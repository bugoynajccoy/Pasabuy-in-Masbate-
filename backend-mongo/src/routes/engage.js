import { Router } from 'express'
import User from '../models/User.js'
import Post from '../models/Post.js'
import Transaction from '../models/Transaction.js'
import { Reaction, Comment, Notification, Review, Report, Block, notify } from '../models/index.js'
import { fail, h } from '../db.js'
import { requireAuth } from '../middleware.js'
import { oid, ser, userSlim, withUsers, isId, mongoose } from '../lib/helpers.js'

const r = Router(); r.use(requireAuth)
const MAX_COMMENT = 500
const blocked = (a, b) => Block.exists({ $or: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }).then(Boolean)
const titleOf = (p) => (p.type === 'request' ? p.title : `${p.origin} to ${p.destination}`)
const livePost = async (id) => { const p = await Post.findById(oid(id, 'Post')).lean(); if (!p || p.status === 'removed') fail(404, 'This post is no longer available.'); return p }
const OID = (x) => new mongoose.Types.ObjectId(x)

// ---- likes + comments
r.get('/post-stats', h(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').filter(isId).slice(0, 300); const oids = ids.map(OID)
  const out = Object.fromEntries(ids.map((id) => [id, { likes: 0, liked: false, comments: 0 }]))
  for (const x of await Reaction.aggregate([{ $match: { targetType: 'post', targetId: { $in: oids } } }, { $group: { _id: '$targetId', n: { $sum: 1 } } }])) out[String(x._id)].likes = x.n
  for (const x of await Reaction.find({ targetType: 'post', targetId: { $in: oids }, userId: req.user._id }).select('targetId').lean()) out[String(x.targetId)].liked = true
  for (const x of await Comment.aggregate([{ $match: { postId: { $in: oids } } }, { $group: { _id: '$postId', n: { $sum: 1 } } }])) out[String(x._id)].comments = x.n
  res.json(out)
}))

r.post('/reactions', h(async (req, res) => {
  const { targetType, targetId } = req.body || {}; if (!['post', 'comment'].includes(targetType)) fail(400, 'Nothing to react to.')
  const me = req.user; let p; let owner; let text
  if (targetType === 'post') { p = await livePost(targetId); owner = p.userId; text = `${me.username} liked your post "${titleOf(p)}".` }
  else { const c = await Comment.findById(oid(targetId, 'Comment')).lean(); if (!c) fail(404, 'Comment not found.'); p = await livePost(c.postId); owner = c.userId; text = `${me.username} liked your comment.` }
  if (await blocked(me._id, p.userId)) fail(403, 'You cannot react to this post.')
  const key = { targetType, targetId: oid(targetId), userId: me._id }
  const had = await Reaction.findOneAndDelete(key)
  if (!had) {
    try { await Reaction.create(key) } catch (e) { if (e.code !== 11000) throw e } // a double tap raced: the like already exists
    if (String(owner) !== String(me._id)) await notify({ userId: owner, type: 'like', message: text, relatedId: p._id, link: '/' })
  }
  res.json({ liked: !had, likes: await Reaction.countDocuments({ targetType, targetId: key.targetId }) })
}))

// Top-level comments oldest first, each with its replies (oldest first).
r.get('/posts/:id/comments', h(async (req, res) => {
  const p = await livePost(req.params.id); const all = await Comment.find({ postId: p._id }).sort({ createdAt: 1 }).lean()
  const users = await withUsers(User, all.map((c) => c.userId)); const ids = all.map((c) => c._id)
  const likes = new Map((await Reaction.aggregate([{ $match: { targetType: 'comment', targetId: { $in: ids } } }, { $group: { _id: '$targetId', n: { $sum: 1 } } }])).map((x) => [String(x._id), x.n]))
  const mine = new Set((await Reaction.find({ targetType: 'comment', targetId: { $in: ids }, userId: req.user._id }).select('targetId').lean()).map((x) => String(x.targetId)))
  const shape = (c) => ({ ...ser(c), postId: String(c.postId), userId: String(c.userId), parentId: c.parentId ? String(c.parentId) : null, author: userSlim(users.get(String(c.userId))), likes: likes.get(String(c._id)) || 0, liked: mine.has(String(c._id)) })
  const rows = all.map(shape)
  res.json(rows.filter((c) => !c.parentId).map((c) => ({ ...c, replies: rows.filter((x) => x.parentId === c.id) })))
}))

r.post('/posts/:id/comments', h(async (req, res) => {
  const me = req.user; const p = await livePost(req.params.id); const text = String(req.body?.content || '').trim(); const parentId = req.body?.parentId || null
  if (!text) fail(400, 'Write something first.'); if (text.length > MAX_COMMENT) fail(400, `Comments can be up to ${MAX_COMMENT} characters.`)
  if (await blocked(me._id, p.userId)) fail(403, 'You cannot comment on this post.')
  let parent = null
  if (parentId) {
    parent = isId(String(parentId)) ? await Comment.findOne({ _id: parentId, postId: p._id }).lean() : null; if (!parent) fail(404, 'The comment you are replying to was removed.')
    if (parent.parentId) parent = (await Comment.findById(parent.parentId).lean()) || parent // replies stay one level deep
  }
  const c = await Comment.create({ postId: p._id, userId: me._id, parentId: parent?._id || null, content: text })
  const told = new Set([String(me._id)])
  if (parent && !told.has(String(parent.userId))) { told.add(String(parent.userId)); await notify({ userId: parent.userId, type: 'comment', message: `${me.username} replied to your comment.`, relatedId: p._id, link: '/' }) }
  if (!told.has(String(p.userId))) await notify({ userId: p.userId, type: 'comment', message: `${me.username} commented on your post "${titleOf(p)}".`, relatedId: p._id, link: '/' })
  res.status(201).json({ ...ser(c), postId: String(c.postId), userId: String(c.userId), parentId: c.parentId ? String(c.parentId) : null, author: userSlim(me), likes: 0, liked: false, replies: [] })
}))

// The commenter, the post owner or an admin can delete. Deleting a top-level comment removes its replies and their likes.
r.delete('/comments/:id', h(async (req, res) => {
  const c = await Comment.findById(oid(req.params.id, 'Comment')).lean(); if (!c) fail(404, 'Comment not found.')
  const p = await Post.findById(c.postId).select('userId').lean()
  if (String(c.userId) !== String(req.user._id) && String(p?.userId) !== String(req.user._id) && req.user.role !== 'admin') fail(403, 'You cannot delete this comment.')
  const replies = await Comment.find({ parentId: c._id }).select('_id').lean(); const gone = [c._id, ...replies.map((x) => x._id)]
  await Comment.deleteMany({ _id: { $in: gone } }); await Reaction.deleteMany({ targetType: 'comment', targetId: { $in: gone } }); res.json({ ok: true })
}))

// ---- notifications
r.get('/notifications', h(async (req, res) => res.json((await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(200).lean()).map((n) => ({ ...ser(n), userId: String(n.userId) })))))
r.get('/notifications/unread-count', h(async (req, res) => res.json({ count: await Notification.countDocuments({ userId: req.user._id, isRead: false }) })))
r.post('/notifications/read-all', h(async (req, res) => { await Notification.updateMany({ userId: req.user._id, isRead: false }, { isRead: true }); res.json({ ok: true }) }))
r.post('/notifications/:id/read', h(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: oid(req.params.id, 'Notification'), userId: req.user._id }, { isRead: true }, { new: true }); if (!n) fail(404, 'Notification not found.'); res.json(ser(n))
}))

// ---- reviews
r.post('/reviews', h(async (req, res) => {
  const { transactionId, rating, comment = '' } = req.body || {}
  const t = await Transaction.findById(oid(transactionId, 'Transaction')).lean(); if (!t) fail(404, 'Transaction not found.')
  if (t.transactionStatus !== 'completed') fail(400, 'Only completed transactions can be reviewed.')
  const me = String(req.user._id); if (![String(t.requesterId), String(t.travelerId)].includes(me)) fail(403, 'You are not part of this transaction.')
  const n = Number(rating); if (!Number.isInteger(n) || n < 1 || n > 5) fail(400, 'Choose a rating from 1 to 5 stars.')
  const reviewed = me === String(t.requesterId) ? t.travelerId : t.requesterId
  let rev
  try { rev = await Review.create({ transactionId: t._id, reviewerId: me, reviewedUserId: reviewed, rating: n, comment: String(comment).trim().slice(0, 1000) }) }
  catch (e) { if (e.code === 11000) fail(409, 'You already reviewed this transaction.'); throw e }
  await notify({ userId: reviewed, type: 'review', message: `${req.user.username} rated you ${n} star${n > 1 ? 's' : ''}.`, relatedId: t._id, link: '/profile' })
  res.status(201).json(ser(rev))
}))
r.get('/reviews/has', h(async (req, res) => res.json({ reviewed: !!(await Review.exists({ transactionId: oid(req.query.transactionId, 'Transaction'), reviewerId: req.user._id })) })))
r.get('/users/:id/reviews', h(async (req, res) => {
  const rows = await Review.find({ reviewedUserId: oid(req.params.id, 'User') }).sort({ createdAt: -1 }).limit(200).lean()
  const users = await withUsers(User, rows.map((x) => x.reviewerId)) // one batched query, so the profile no longer downloads every user
  res.json(rows.map((x) => ({ ...ser(x), reviewerId: String(x.reviewerId), reviewedUserId: String(x.reviewedUserId), transactionId: String(x.transactionId), reviewer: userSlim(users.get(String(x.reviewerId))) })))
}))

// ---- reports (admins review them under /api/admin/reports)
r.post('/reports', h(async (req, res) => {
  const { targetId, targetType, reason } = req.body || {}
  if (!['post', 'user', 'transaction'].includes(targetType) || !targetId) fail(400, 'Choose what you are reporting.')
  if (!String(reason || '').trim()) fail(400, 'Please describe the reason.')
  res.status(201).json(ser(await Report.create({ reporterId: req.user._id, targetId: String(targetId), targetType, reason: String(reason).trim().slice(0, 1000) })))
}))
export default r
