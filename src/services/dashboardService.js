import { API_BASE, USE_API } from './config.js'
import { load } from '../data/store.js'
import { seedUsers, seedPosts, seedTransactions } from '../data/mockData.js'

export const STATUSES = ['pending', 'paid', 'completed', 'cancelled', 'disputed']
export class AuthRequired extends Error {}

async function call(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...opts })
  const body = await res.json().catch(() => ({}))
  if (res.status === 401 || res.status === 403) throw new AuthRequired(body.error || 'Admin sign-in required.')
  if (!res.ok) throw new Error(body.error || 'Could not load dashboard data.')
  return body
}

// Demo mode (no API configured): the same shape as the API, computed from this browser's own data. Nothing is invented:
// months with no signups show 0, and "platform usage" is left out because demo mode does not record activity events.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function localDashboard(months) {
  const users = load('pb_users', seedUsers).filter((u) => u.role === 'user')
  const posts = load('pb_posts', seedPosts); const tx = load('pb_tx', seedTransactions)
  const n = (s) => tx.filter((t) => t.status === s).length
  const now = new Date()
  const registrations = Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1)
    return [MONTHS[d.getMonth()], users.filter((u) => { const c = u.createdAt && new Date(u.createdAt); return c && c.getFullYear() === d.getFullYear() && c.getMonth() === d.getMonth() }).length]
  })
  return {
    source: 'local',
    totals: { users: users.length, travelers: users.filter((u) => u.type === 'Traveler').length, requesters: users.filter((u) => u.type === 'Requester').length,
      activePosts: posts.filter((p) => p.status === 'active').length, transactions: tx.length, pending: n('pending'), completed: n('completed'), cancelled: n('cancelled') },
    registrations, usage: null,
    transactionsByStatus: STATUSES.map((s) => [s, n(s)]),
    marketplace: [['Traveler offers', posts.filter((p) => p.kind === 'Traveler offer' || p.type === 'trip').length], ['Requester posts', posts.filter((p) => p.kind === 'Requester post' || p.type === 'request').length]],
  }
}

export const dashboardService = {
  async get(months = 6) {
    if (!USE_API) return localDashboard(months)
    return { source: 'live', ...(await call(`/admin/dashboard?months=${months}`)) }
  },
  // Signs the admin into the Express + MongoDB API (httpOnly cookie) so live data can be read.
  async connect(identifier, password) {
    return call('/auth/login', { method: 'POST', body: JSON.stringify({ identifier, password, adminOnly: true, remember: true }) })
  },
}
