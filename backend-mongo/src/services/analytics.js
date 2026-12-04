import User from '../models/User.js'
import Post from '../models/Post.js'
import Transaction, { TX_STATUSES } from '../models/Transaction.js'
import Activity from '../models/Activity.js'
import { Report, Verification } from '../models/index.js'
import { todayStr } from '../lib/helpers.js'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Last `n` calendar months (UTC), oldest first, current month included.
function monthWindow(n, ref = new Date()) {
  const out = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - i, 1))
    out.push({ key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, label: MONTHS[d.getUTCMonth()], start: d })
  }
  return out
}

// Count documents per month and fill empty months with 0 so the chart has no gaps.
async function perMonth(Model, field, match, window) {
  const rows = await Model.aggregate([
    { $match: { ...match, [field]: { $gte: window[0].start } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: `$${field}`, timezone: 'UTC' } }, n: { $sum: 1 } } },
  ])
  const byKey = Object.fromEntries(rows.map((x) => [x._id, x.n]))
  return window.map((m) => [m.label, byKey[m.key] || 0])
}

const cache = { at: 0, months: 0, data: null }
const TTL_MS = 15_000

export async function dashboard(months = 6) {
  if (cache.data && cache.months === months && Date.now() - cache.at < TTL_MS) return cache.data
  const win = monthWindow(months)
  const today = todayStr()
  const [registrations, usage, statusRows, postRows, users, travelers, requesters, activePosts, verifiedUsers, pendingVerifications, openReports] = await Promise.all([
    perMonth(User, 'createdAt', { role: 'user' }, win),
    perMonth(Activity, 'at', {}, win),
    Transaction.aggregate([{ $group: { _id: '$transactionStatus', n: { $sum: 1 } } }]),
    Post.aggregate([{ $match: { status: { $ne: 'removed' } } }, { $group: { _id: '$type', n: { $sum: 1 } } }]),
    User.countDocuments({ role: 'user' }),
    // a traveler = posted a trip OR carries a transaction; a requester = posted a request OR placed one
    Promise.all([Post.distinct('userId', { type: 'trip' }), Transaction.distinct('travelerId')]).then(([a, b]) => new Set([...a, ...b].map(String)).size),
    Promise.all([Post.distinct('userId', { type: 'request' }), Transaction.distinct('requesterId')]).then(([a, b]) => new Set([...a, ...b].map(String)).size),
    // same rule as the feed: active and not past its date
    Post.countDocuments({ status: 'active', $or: [{ type: 'request', neededDate: { $gte: today } }, { type: 'trip', travelDate: { $gte: today } }] }),
    User.countDocuments({ role: 'user', verified: true }),
    Verification.countDocuments({ status: 'pending' }),
    Report.countDocuments({ status: 'open' }),
  ])
  const byStatus = Object.fromEntries(statusRows.map((x) => [x._id, x.n]))
  const byType = Object.fromEntries(postRows.map((x) => [x._id, x.n]))
  const data = {
    generatedAt: new Date().toISOString(),
    totals: {
      users, travelers, requesters, activePosts, verifiedUsers, pendingVerifications, openReports,
      disputed: byStatus.disputed || 0,
      transactions: Object.values(byStatus).reduce((s, n) => s + n, 0),
      pending: byStatus.pending || 0, completed: byStatus.completed || 0, cancelled: byStatus.cancelled || 0,
    },
    registrations,
    usage,
    transactionsByStatus: TX_STATUSES.map((s) => [s, byStatus[s] || 0]),
    marketplace: [['Traveler offers', byType.trip || 0], ['Requester posts', byType.request || 0]],
  }
  Object.assign(cache, { at: Date.now(), months, data })
  return data
}
