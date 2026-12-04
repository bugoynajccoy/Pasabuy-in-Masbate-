import { Router } from 'express'
import Post from '../models/Post.js'
import User from '../models/User.js'
import Transaction from '../models/Transaction.js'
import { Offer, notify } from '../models/index.js'
import { track } from '../models/Activity.js'
import { fail, h } from '../db.js'
import { requireAuth } from '../middleware.js'
import { oid, ser, userSlim, withUsers, escapeRe, todayStr } from '../lib/helpers.js'
import { createFromOffer } from '../services/transactions.js'
import { isMasbate, isSlot } from '../lib/masbate.js'

const r = Router(); r.use(requireAuth)
const num = (v) => (v === '' || v == null ? NaN : Number(v))
const effective = (p) => (p.status === 'active' && (p.type === 'request' ? p.neededDate : p.travelDate) < todayStr() ? 'expired' : p.status)

function validate(d) {
  const today = todayStr()
  if (!['request', 'trip'].includes(d.type)) fail(400, 'Choose a post type.')
  if (!isMasbate(d.origin) || !isMasbate(d.destination)) fail(400, 'Choose real places inside Masbate province for both locations.')
  for (const k of ['originPlace', 'destinationPlace']) if (String(d[k] || '').length > 60) fail(400, 'Landmark is too long (60 characters max).')
  for (const k of ['neededTime', 'travelTime']) if (d[k] && !isSlot(d[k])) fail(400, 'Choose Morning, Afternoon or Evening.')
  for (const k of ['neededClock', 'travelClock']) if (d[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(d[k]))) fail(400, 'Choose a valid time.')
  if (d.type === 'request') {
    if (!String(d.title || '').trim()) fail(400, 'Item name is required.')
    if (!Number.isInteger(num(d.quantity)) || num(d.quantity) < 1) fail(400, 'Quantity must be a whole number of at least 1.')
    if (!(num(d.budget) >= 0)) fail(400, 'Budget must be zero or more.')
    if (!d.neededDate || d.neededDate < today) fail(400, 'Needed-by date must be today or later.')
  } else {
    if (!d.travelDate || d.travelDate < today) fail(400, 'Travel date must be today or later.')
    if (!(num(d.serviceFee) >= 0)) fail(400, 'Service fee must be zero or more.')
    if (!Number.isInteger(num(d.spaceLeft)) || num(d.spaceLeft) < 1) fail(400, 'Space left must be at least 1.')
  }
  if (d.image && !/^data:image\/(jpeg|png|webp);base64,/.test(d.image)) fail(400, 'Unsupported image.')
  if (d.image && d.image.length > 1_500_000) fail(400, 'That photo is too large.')
}
const clean = (d) => ({ type: d.type, title: String(d.title || `${d.origin} to ${d.destination}`).trim().slice(0, 160), description: String(d.description || '').trim().slice(0, 2000), image: d.image || '',
  origin: String(d.origin).trim(), destination: String(d.destination).trim(), originPlace: String(d.originPlace || '').trim().slice(0, 60), destinationPlace: String(d.destinationPlace || '').trim().slice(0, 60),
  ...(d.type === 'request' ? { budget: num(d.budget), quantity: num(d.quantity), neededDate: d.neededDate, neededTime: d.neededTime || 'morning', neededClock: d.neededClock || '' } : { serviceFee: num(d.serviceFee), spaceLeft: num(d.spaceLeft), travelDate: d.travelDate, travelTime: d.travelTime || 'morning', travelClock: d.travelClock || '' }) })

async function decorate(posts) {
  const [users, aggregated] = await Promise.all([withUsers(User, posts.map((p) => p.userId)), Offer.aggregate([{ $match: { postId: { $in: posts.map((p) => p._id) }, status: { $in: ['pending', 'accepted'] } } }, { $group: { _id: '$postId', n: { $sum: 1 } } }])])
  const counts = new Map(aggregated.map((x) => [String(x._id), x.n]))
  return posts.map((p) => ({ ...ser(p), userId: String(p.userId), status: effective(p), author: userSlim(users.get(String(p.userId))), offerCount: counts.get(String(p._id)) || 0 }))
}
export const decoratePosts = decorate

// ?type&q&destination&status=active|expired|closed|all&userId
r.get('/posts', h(async (req, res) => {
  const { type, destination = '', userId } = req.query; const status = req.query.status || 'active'; const s = String(req.query.q || '').trim()
  const f = {}
  if (!(status === 'all' && req.user.role === 'admin')) f.status = { $ne: 'removed' }
  if (['trip', 'request'].includes(type)) f.type = type
  if (userId) f.userId = oid(userId, 'User')
  if (destination) f.destination = new RegExp(`^${escapeRe(destination)}$`, 'i')
  if (s) {
    const re = new RegExp(escapeRe(s), 'i'); const authors = await User.find({ username: re }).select('_id').limit(100).lean()
    f.$or = [{ title: re }, { origin: re }, { destination: re }, { description: re }, { userId: { $in: authors.map((a) => a._id) } }]
  }
  // The feed, search and the home rail only need the newest posts: 50 by default. A profile (userId) or an admin (status=all) still gets up to 300. ?limit= overrides (max 300).
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || ((userId || status === 'all') ? 300 : 50), 1), 300)
  const rows = await decorate(await Post.find(f).sort({ createdAt: -1 }).limit(limit).lean())
  res.json(status === 'all' ? rows : rows.filter((p) => p.status === status))
}))

r.get('/posts/:id', h(async (req, res) => {
  const p = await Post.findById(oid(req.params.id, 'Post')).lean(); if (!p || (p.status === 'removed' && req.user.role !== 'admin')) fail(404, 'Post not found.')
  res.json((await decorate([p]))[0])
}))

r.post('/posts', h(async (req, res) => {
  const d = req.body || {}; validate(d)
  const p = await Post.create({ userId: req.user._id, ...clean(d) }); track('post', req.user._id)
  res.status(201).json((await decorate([p.toObject()]))[0])
}))

r.put('/posts/:id', h(async (req, res) => {
  const p = await Post.findById(oid(req.params.id, 'Post')); if (!p) fail(404, 'Post not found.')
  if (String(p.userId) !== String(req.user._id)) fail(403, 'Only the owner can edit this post.')
  if (p.status !== 'active') fail(400, 'Only active posts can be edited.')
  const merged = { ...p.toObject(), ...(req.body || {}), type: p.type }; validate(merged)
  p.set(clean(merged)); await p.save(); res.json((await decorate([p.toObject()]))[0])
}))

r.delete('/posts/:id', h(async (req, res) => {
  const p = await Post.findById(oid(req.params.id, 'Post')); if (!p) fail(404, 'Post not found.')
  if (String(p.userId) !== String(req.user._id)) fail(403, 'Only the owner can delete this post.')
  if (await Transaction.exists({ postId: p._id, transactionStatus: { $nin: ['cancelled', 'completed'] } })) fail(400, 'This post has an active transaction.')
  p.status = 'removed'; await p.save(); await Offer.updateMany({ postId: p._id, status: 'pending' }, { status: 'rejected' })
  res.json({ ok: true })
}))

// ---- offers
r.post('/posts/:id/offers', h(async (req, res) => {
  const post = await Post.findById(oid(req.params.id, 'Post')); if (!post || post.status !== 'active') fail(400, 'This request is no longer available.')
  if (post.type !== 'request') fail(400, 'Offers can only be sent to requester posts.')
  if (String(post.userId) === String(req.user._id)) fail(403, 'You cannot offer on your own request.')
  const { proposedPrice, message = '' } = req.body || {}; const price = Number(proposedPrice)
  if (proposedPrice === '' || proposedPrice == null || !(price >= 0)) fail(400, 'Enter a valid price (0 or more).')
  if (await Offer.exists({ postId: post._id, travelerId: req.user._id, status: 'pending' })) fail(409, 'You already have a pending offer on this request.')
  const o = await Offer.create({ postId: post._id, travelerId: req.user._id, requesterId: post.userId, proposedPrice: price, message: String(message).trim().slice(0, 1000) })
  track('offer', req.user._id)
  await notify({ userId: post.userId, type: 'offer', message: `${req.user.username} sent an offer on "${post.title}".`, relatedId: post._id, link: '/' })
  res.status(201).json(ser(o))
}))

r.get('/posts/:id/offers', h(async (req, res) => {
  const post = await Post.findById(oid(req.params.id, 'Post')).lean(); if (!post || String(post.userId) !== String(req.user._id)) fail(403, 'Only the post owner can see offers.')
  const offers = await Offer.find({ postId: post._id }).sort({ createdAt: -1 }).lean(); const users = await withUsers(User, offers.map((o) => o.travelerId))
  res.json(offers.map((o) => ({ ...ser(o), travelerUsername: users.get(String(o.travelerId))?.username })))
}))

r.get('/offers/mine', h(async (req, res) => res.json((await Offer.find({ $or: [{ travelerId: req.user._id }, { requesterId: req.user._id }] }).sort({ createdAt: -1 }).lean()).map(ser))))

r.post('/offers/:id/cancel', h(async (req, res) => {
  const o = await Offer.findOneAndUpdate({ _id: oid(req.params.id, 'Offer'), travelerId: req.user._id, status: 'pending' }, { status: 'cancelled' }, { new: true })
  if (!o) fail(409, 'Only your own pending offers can be cancelled.'); res.json(ser(o))
}))

r.post('/offers/:id/reject', h(async (req, res) => {
  const o = await Offer.findOneAndUpdate({ _id: oid(req.params.id, 'Offer'), requesterId: req.user._id, status: 'pending' }, { status: 'rejected' }, { new: true })
  if (!o) fail(409, 'Offer is no longer pending.')
  await notify({ userId: o.travelerId, type: 'offer_rejected', message: `Your offer was rejected by ${req.user.username}.`, relatedId: o.postId, link: '/' }); res.json(ser(o))
}))

r.post('/offers/:id/accept', h(async (req, res) => {
  const o0 = await Offer.findById(oid(req.params.id, 'Offer')); if (!o0 || String(o0.requesterId) !== String(req.user._id)) fail(404, 'Offer not found.')
  // Claim the post first: only one accept can win the active -> closed switch.
  const post = await Post.findOneAndUpdate({ _id: o0.postId, status: 'active' }, { status: 'closed' }, { new: true })
  if (!post) fail(409, 'This offer can no longer be accepted.')
  const o = await Offer.findOneAndUpdate({ _id: o0._id, status: 'pending' }, { status: 'accepted' }, { new: true })
  if (!o) { await Post.updateOne({ _id: post._id }, { status: 'active' }); fail(409, 'This offer can no longer be accepted.') }
  const others = await Offer.find({ postId: post._id, _id: { $ne: o._id }, status: 'pending' })
  for (const x of others) { x.status = 'rejected'; await x.save(); await notify({ userId: x.travelerId, type: 'offer_rejected', message: `Another traveler was chosen for "${post.title}".`, relatedId: post._id, link: '/' }) }
  res.json(ser(await createFromOffer(o, post)))
}))
export default r
