import { Router } from 'express'
import User from '../models/User.js'
import Post from '../models/Post.js'
import Transaction from '../models/Transaction.js'
import { Payment, Report, Log, Setting, Verification, Offer, Message, Review, notify, logAdmin } from '../models/index.js'
import { fail, h } from '../db.js'
import { requireAuth, requireAdmin } from '../middleware.js'
import { dashboard } from '../services/analytics.js'
import { oid, ser, userPublic, withUsers, todayStr, mongoose } from '../lib/helpers.js'
import { resolveDispute, sweep } from '../services/transactions.js'
import { payments } from '../services/payments.js'
import { decoratePosts } from './posts.js'
import { admin as verification } from './verification.js'

const r = Router()
r.use(requireAuth, requireAdmin) // every /api/admin route: authenticated + role=admin, checked server-side
const log = (req, text) => logAdmin(req.user._id, text, req.user.username)

// One request returns everything the dashboard needs, already shaped as [label, value] pairs for the chart components.
r.get('/dashboard', h(async (req, res) => res.json(await dashboard(Math.min(Math.max(parseInt(req.query.months, 10) || 6, 2), 12)))))

r.get('/stats', h(async (_req, res) => {
  const [users, posts, tx] = await Promise.all([User.countDocuments({ role: 'user' }), Post.find({ status: { $ne: 'removed' } }).select('type status neededDate travelDate').lean(), Transaction.aggregate([{ $group: { _id: '$transactionStatus', n: { $sum: 1 } } }])])
  const [offers, messages, reviews, reports] = await Promise.all([Offer.countDocuments(), Message.countDocuments(), Review.countDocuments(), Report.countDocuments()])
  res.json({ totalUsers: users, activePosts: posts.filter((p) => p.status === 'active' && (p.type === 'request' ? p.neededDate : p.travelDate) >= todayStr()).length,
    byStatus: Object.fromEntries(tx.map((x) => [x._id, x.n])), activity: { Offers: offers, Messages: messages, Reviews: reviews, Reports: reports } })
}))

// ---- users
const DAY = 864e5
// Every user with the numbers the admin ranks by: rating, deals (ongoing + completed), deals in the last 30 days, reports against them.
r.get('/users', h(async (req, res) => {
  const rows = await User.find({ role: 'user' }).select('-passwordHash').sort({ createdAt: -1 }).lean()
  const since = new Date(Date.now() - 30 * DAY)
  const [rated, dealt, reported, pendingIds] = await Promise.all([
    Review.aggregate([{ $group: { _id: '$reviewedUserId', avg: { $avg: '$rating' } } }]),
    Transaction.aggregate([{ $match: { transactionStatus: { $nin: ['pending', 'cancelled'] } } }, { $project: { ids: ['$requesterId', '$travelerId'], createdAt: 1 } }, { $unwind: '$ids' },
      { $group: { _id: '$ids', deals: { $sum: 1 }, recent: { $sum: { $cond: [{ $gte: ['$createdAt', since] }, 1, 0] } } } }]),
    Report.aggregate([{ $match: { targetType: 'user' } }, { $group: { _id: '$targetId', total: { $sum: 1 }, open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } } } }]),
    Verification.find({ status: 'pending' }).select('userId').lean(),
  ])
  const ratings = new Map(rated.map((x) => [String(x._id), Math.round(x.avg * 10) / 10])); const deals = new Map(dealt.map((x) => [String(x._id), x]))
  const reps = new Map(reported.map((x) => [String(x._id), x])); const waiting = new Set(pendingIds.map((v) => String(v.userId)))
  res.json(rows.map((u) => { const id = String(u._id); return { ...userPublic(u, req.user), rating: ratings.get(id) || 0, deals: deals.get(id)?.deals || 0, recentDeals: deals.get(id)?.recent || 0,
    reportsTotal: reps.get(id)?.total || 0, reportsOpen: reps.get(id)?.open || 0, pendingId: waiting.has(id), lastSeenAt: u.lastSeenAt || null } }))
}))

// One user in full: profile, ID record (never the photos), deals they have done, and reports against them.
r.get('/users/:id/detail', h(async (req, res) => {
  const id = oid(req.params.id, 'User'); const u = await User.findById(id).select('-passwordHash').lean(); if (!u || u.role === 'admin') fail(404, 'User not found.')
  const [txs, reports, rated, ver] = await Promise.all([
    Transaction.find({ $or: [{ requesterId: id }, { travelerId: id }] }).sort({ createdAt: -1 }).limit(50).lean(),
    Report.find({ targetType: 'user', targetId: id }).sort({ createdAt: -1 }).limit(50).lean(),
    Review.aggregate([{ $match: { reviewedUserId: new mongoose.Types.ObjectId(id) } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]),
    Verification.findOne({ userId: id }).sort({ createdAt: -1 }).select('-idImage -selfieImage').lean(),
  ])
  const people = await withUsers(User, [...txs.flatMap((t) => [t.requesterId, t.travelerId]), ...reports.map((x) => x.reporterId)])
  const hasImages = ver ? !!(await Verification.exists({ _id: ver._id, status: 'pending', idImage: { $ne: '' } })) : false
  res.json({
    user: { ...userPublic(u, req.user), lastSeenAt: u.lastSeenAt || null, userType: u.userType },
    rating: rated[0] ? Math.round(rated[0].avg * 10) / 10 : 0, reviews: rated[0]?.n || 0,
    verification: ver ? { id: String(ver._id), status: ver.status, idType: ver.idType, nameOnId: ver.nameOnId, reason: ver.reason || '', createdAt: ver.createdAt, reviewedAt: ver.reviewedAt || null, hasImages } : null,
    transactions: txs.map((t) => { const mine = String(t.requesterId) === id; const other = people.get(String(mine ? t.travelerId : t.requesterId))
      return { id: String(t._id), item: t.itemDetails, role: mine ? 'Requester' : 'Traveler', withUser: other?.username || '(removed)', amount: t.agreedPrice || 0, status: t.transactionStatus, paymentStatus: t.paymentStatus, createdAt: t.createdAt } }),
    reports: reports.map((x) => ({ ...ser(x), reporter: people.get(String(x.reporterId))?.username || '' })),
  })
}))

r.post('/users/:id/verify', h(async (req, res) => {
  const id = oid(req.params.id, 'User'); const flag = !!req.body?.flag; const u = await User.findById(id); if (!u) fail(404, 'User not found.')
  const pending = await Verification.exists({ userId: id, status: 'pending' })
  Object.assign(u, { verified: flag, verificationStatus: flag ? 'verified' : pending ? 'pending' : 'unverified', ...(flag ? { verifiedAt: new Date() } : {}) }); await u.save()
  await log(req, `${flag ? 'Verified' : 'Removed verification from'} ${u.username}`)
  if (flag) await notify({ userId: id, type: 'verification', message: 'Your account received a verification badge.', link: '/profile' })
  res.json({ ok: true })
}))
r.post('/users/:id/suspend', h(async (req, res) => {
  const flag = !!req.body?.flag; const reason = String(req.body?.reason || '').trim().slice(0, 300)
  if (flag && reason.length < 3) fail(400, 'Write the reason for the suspension.') // accountability: no silent suspensions
  const u = await User.findById(oid(req.params.id, 'User')); if (!u || u.role === 'admin') fail(403, 'This account cannot be suspended.')
  u.accountStatus = flag ? 'suspended' : 'active'; await u.save(); await log(req, `${flag ? 'Suspended' : 'Reactivated'} ${u.username}${reason ? `: ${reason}` : ''}`); res.json({ ok: true })
}))

// ---- posts
r.get('/posts', h(async (_req, res) => res.json(await decoratePosts(await Post.find().sort({ createdAt: -1 }).limit(500).lean()))))
r.delete('/posts/:id', h(async (req, res) => {
  const reason = String(req.body?.reason || '').trim().slice(0, 300); if (reason.length < 3) fail(400, 'Write the reason for removing this post.')
  const p = await Post.findById(oid(req.params.id, 'Post')); if (!p) fail(404, 'Post not found.')
  p.status = 'removed'; await p.save(); await Offer.updateMany({ postId: p._id, status: 'pending' }, { status: 'rejected' })
  await log(req, `Removed post "${p.title}": ${reason}`); await notify({ userId: p.userId, type: 'post_removed', message: `Your post "${p.title}" was removed by an administrator: ${reason}`, relatedId: p._id }); res.json({ ok: true })
}))

// ---- transactions + payments
r.get('/transactions', h(async (_req, res) => { await sweep(); res.json((await Transaction.find().sort({ createdAt: -1 }).limit(500).lean()).map(ser)) }))
r.post('/transactions/:id/resolve', h(async (req, res) => {
  const reason = String(req.body?.reason || '').trim().slice(0, 300); if (reason.length < 3) fail(400, 'Write the reason for your decision.')
  const t = await resolveDispute(oid(req.params.id, 'Transaction'), req.user, req.body?.outcome, reason)
  await log(req, `Resolved dispute ${t._id} (${req.body.outcome}, simulated): ${reason}`); res.json(ser(t))
}))
r.get('/payments', h(async (_req, res) => res.json((await Payment.find().sort({ createdAt: -1 }).limit(500).lean()).map(ser))))
r.get('/payments/summary', h(async (_req, res) => res.json(await payments.summary())))

// Dashboard numbers + the "needs attention" counts + the latest activity, in one request.
r.get('/overview', h(async (_req, res) => {
  await sweep()
  const week = new Date(Date.now() - 7 * DAY)
  const [totalUsers, activeUsers, activeTransactions, held, openReports, disputes, idChecks, recent] = await Promise.all([
    User.countDocuments({ role: 'user' }), User.countDocuments({ role: 'user', lastSeenAt: { $gte: week } }), // "active" = used the app in the last 7 days
    Transaction.countDocuments({ transactionStatus: { $nin: ['completed', 'cancelled'] } }),
    Payment.aggregate([{ $match: { status: { $in: ['held', 'disputed'] } } }, { $group: { _id: null, total: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    Report.countDocuments({ status: 'open' }), Transaction.countDocuments({ transactionStatus: 'disputed' }), Verification.countDocuments({ status: 'pending' }),
    Log.find().sort({ time: -1 }).limit(8).lean(),
  ])
  res.json({ totalUsers, activeUsers, activeTransactions, paymentsHeld: held[0]?.total || 0, paymentsHeldCount: held[0]?.n || 0, attention: { openReports, disputes, idChecks },
    recent: recent.map((l) => ({ id: String(l._id), time: l.time, actor: l.actor || 'admin', text: l.text })) })
}))

// Every payment with both people, the item and the deal details, plus totals per stage.
//   held = paid, waiting for delivery | pending_release = delivered, waiting for confirmation or the 48 h auto-release | released | refunded | disputed
r.get('/payments/overview', h(async (_req, res) => {
  await sweep()
  const pays = await Payment.find().sort({ createdAt: -1 }).limit(500).lean()
  const txs = new Map((await Transaction.find({ _id: { $in: pays.map((p) => p.transactionId) } }).lean()).map((t) => [String(t._id), t]))
  const people = await withUsers(User, pays.flatMap((p) => [p.payerId, p.payeeId]))
  const who = (id) => { const u = people.get(String(id)); return { id: String(id), username: u?.username || '(removed)', name: u?.name || '' } }
  const items = pays.map((p) => {
    const t = txs.get(String(p.transactionId))
    const stage = p.status === 'held' ? (t?.transactionStatus === 'delivered' || p.autoReleaseAt ? 'pending_release' : 'held') : p.status
    return { id: String(p._id), reference: p.reference, transactionId: String(p.transactionId), item: t?.itemDetails || '', quantity: t?.quantity || 1, requester: who(p.payerId), traveler: who(p.payeeId),
      amount: p.amount || 0, method: p.method, status: p.status, stage, txStatus: t?.transactionStatus || '', heldAt: p.heldAt || null, autoReleaseAt: p.autoReleaseAt || null, releasedAt: p.releasedAt || null, refundedAt: p.refundedAt || null,
      pickup: t?.pickup || '', deliverTo: t?.deliverTo || '', deliverAt: t?.deliverAt || '', notes: t?.notes || '', events: p.events || [] }
  })
  const summary = Object.fromEntries(['held', 'pending_release', 'released', 'refunded', 'disputed'].map((k) => [k, { count: 0, amount: 0 }]))
  for (const i of items) { summary[i.stage].count += 1; summary[i.stage].amount += i.amount }
  res.json({ summary, items })
}))

// ---- reports
r.get('/reports', h(async (_req, res) => {
  const rows = await Report.find().sort({ createdAt: -1 }).limit(500).lean(); const users = await withUsers(User, rows.map((x) => x.reporterId))
  const labels = new Map()
  for (const [type, Model, field] of [['post', Post, 'title'], ['user', User, 'username'], ['transaction', Transaction, 'itemDetails']]) {
    const ids = rows.filter((x) => x.targetType === type && /^[a-f0-9]{24}$/i.test(x.targetId)).map((x) => x.targetId)
    for (const d of await Model.find({ _id: { $in: ids } }).select(field).lean()) labels.set(`${type}:${d._id}`, d[field])
  }
  res.json(rows.map((x) => ({ ...ser(x), reporterId: String(x.reporterId), reporter: users.get(String(x.reporterId))?.username || '', targetLabel: labels.get(`${x.targetType}:${x.targetId}`) || x.targetId })))
}))
r.post('/reports/:id/resolve', h(async (req, res) => {
  const decision = String(req.body?.decision || '').trim(); const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved'
  if (!decision) fail(400, 'Record your decision.')
  const rep = await Report.findOneAndUpdate({ _id: oid(req.params.id, 'Report'), status: 'open' }, { status, decision: decision.slice(0, 1000) }, { new: true }); if (!rep) fail(409, 'Report is not open.')
  await log(req, `${status === 'resolved' ? 'Resolved' : 'Dismissed'} report ${rep.targetType} ${rep.targetId}: ${decision}`); res.json(ser(rep))
}))

// ---- logs + platform settings
r.get('/logs', h(async (_req, res) => res.json((await Log.find().sort({ time: -1 }).limit(500).lean()).map((l) => ({ id: String(l._id), time: l.time, actor: l.actor || 'admin', text: l.text })))))
r.get('/settings', h(async (_req, res) => res.json((await Setting.findOne({ key: 'platform' }).lean())?.value || { name: 'Pasabuy', maintenance: false })))
r.put('/settings', h(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 60); if (!name) fail(400, 'Platform name is required.')
  const value = { name, maintenance: !!req.body?.maintenance }
  await Setting.updateOne({ key: 'platform' }, { value }, { upsert: true }); await log(req, 'Updated platform settings'); res.json(value)
}))

r.use(verification) // /verifications, /verifications/pending-count, /verifications/:id/approve|reject
export default r
