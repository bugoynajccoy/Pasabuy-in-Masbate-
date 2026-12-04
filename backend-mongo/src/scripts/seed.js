// Fills MongoDB with demo data spread over the last 6 months so every chart has something to show.
// Usage: npm run seed            (adds demo data, keeps existing data)
//        npm run seed -- --reset (wipes users (except admins), posts, offers, transactions, payments, messages... first)
import 'dotenv/config'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { connectDb } from '../db.js'
import User from '../models/User.js'
import Post from '../models/Post.js'
import Transaction, { TX_STATUSES } from '../models/Transaction.js'
import Activity from '../models/Activity.js'
import * as M from '../models/index.js'
import { demoProfile, postImage } from './demoProfiles.js'

await connectDb()
await User.syncIndexes()
if (process.argv.includes('--reset')) {
  await Promise.all([User.deleteMany({ role: 'user' }), Post.deleteMany({}), Transaction.deleteMany({}), Activity.deleteMany({}),
    ...['Offer', 'Payment', 'Message', 'ChatPref', 'Block', 'Reaction', 'Comment', 'Review', 'Report', 'Verification', 'Notification', 'Note', 'Log'].map((n) => M[n].deleteMany({}))])
}

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a
const pick = (arr) => arr[rand(0, arr.length - 1)]
const monthsAgo = (m) => { // random moment inside the month that was m months ago
  const now = new Date(); const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1)
  const end = m === 0 ? Date.now() : Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m + 1, 1) - 1
  return new Date(rand(start, Math.max(start, end)))
}
const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10)

// The three accounts the frontend demo mode always had (password User@123). Skipped if they already exist.
const userHash = await bcrypt.hash('User@123', 10)
for (const d of [
  { name: 'Jake B.', username: 'jake.b', email: 'jake@example.com', phone: '09171234567', verified: true, bio: 'Requester in Dimasalang' },
  { name: 'Jerume A.', username: 'jerume.a', email: 'jerume@example.com', phone: '09181234567', verified: false, bio: 'Weekly sa City every Saturday' },
  { name: 'Bugoyna Jccoy', username: 'bugoyna.jccoy', email: 'bugoyna@example.com', phone: '09191234567', verified: true, bio: 'Verified Traveler & Requester' },
]) { if (!(await User.exists({ email: d.email }))) await User.create({ ...d, verificationStatus: d.verified ? 'verified' : 'unverified', passwordHash: userHash }) }

const tag = Date.now().toString(36)
const hash = await bcrypt.hash('Demo@12345', 10)
const perMonth = [3, 6, 9, 14, 18, 22] // growth, oldest month first
const users = []
const taken = new Set((await User.find().select('username').lean()).map((u) => u.username.toLowerCase())) // so realistic usernames never collide with existing ones
perMonth.forEach((n, i) => { for (let k = 0; k < n; k++) {
  const at = monthsAgo(5 - i); const idx = users.length + 1
  const prof = demoProfile(idx, taken) // real-looking name, username and profile picture (see demoProfiles.js)
  users.push({ ...prof, email: `demo${idx}.${tag}@example.com`, phone: '09171234567', passwordHash: hash,
    userType: idx % 2 ? 'Traveler' : 'Requester', createdAt: at, updatedAt: at })
} })
const created = await User.insertMany(users, { timestamps: false })

const posts = created.flatMap((u) => Array.from({ length: rand(0, 2) }, () => {
  const at = new Date(Math.max(+u.createdAt, +monthsAgo(rand(0, 5)))); const trip = u.userType === 'Traveler'
  const route = pick([['Masbate City', 'Dimasalang'], ['Mandaon', 'Masbate City'], ['Uson', 'Masbate City'], ['Milagros', 'Aroroy']])
  return { userId: u._id, type: trip ? 'trip' : 'request', title: trip ? `${route[0]} to ${route[1]}` : pick(['Local coffee', 'Dried mangoes', 'Phone case', 'Strawberries']), origin: route[0], destination: route[1],
    ...(trip ? { serviceFee: rand(50, 300), spaceLeft: rand(1, 5), travelDate: day(rand(1, 30)) } : { budget: rand(200, 2500), quantity: rand(1, 3), neededDate: day(rand(1, 30)) }),
    status: pick(['active', 'active', 'active', 'closed']), createdAt: at, updatedAt: at }
}).map((p) => ({ ...p, image: postImage(p, rand(0, 999)) })))
const createdPosts = await Post.insertMany(posts, { timestamps: false })

const travelers = created.filter((u) => u.userType === 'Traveler'); const requesters = created.filter((u) => u.userType === 'Requester')
const PAY = { pending: ['unpaid', 'not_started'], approved: ['unpaid', 'not_started'], paid: ['held', 'not_started'], in_transit: ['held', 'in_transit'], delivered: ['held', 'delivered'], completed: ['released', 'received'], cancelled: ['unpaid', 'not_started'], disputed: ['held', 'delivered'] }
const txs = Array.from({ length: 40 }, () => {
  const at = monthsAgo(rand(0, 5)); const s = pick(TX_STATUSES); const rq = pick(requesters); const tr = pick(travelers)
  return { requesterId: rq._id, travelerId: tr._id, createdBy: tr._id, postId: pick(createdPosts)?._id, itemDetails: pick(['Chocolates', 'Phone case', 'Local coffee', 'Dried mangoes']), quantity: rand(1, 3), agreedPrice: rand(200, 3000),
    transactionStatus: s, paymentStatus: PAY[s][0], deliveryStatus: PAY[s][1], history: [{ at: at.toISOString(), status: 'pending', by: String(tr._id) }], createdAt: at, updatedAt: at }
})
await Transaction.insertMany(txs, { timestamps: false })

// platform usage: busier every month
const acts = []
perMonth.forEach((n, i) => { for (let k = 0; k < n * 12; k++) acts.push({ type: pick(['login', 'login', 'login', 'post', 'offer', 'message', 'transaction']), userId: pick(created)._id, at: monthsAgo(5 - i) }) })
await Activity.insertMany(acts)

console.log(`Seeded ${created.length} users, ${createdPosts.length} posts, ${txs.length} transactions, ${acts.length} activity events. Demo password: Demo@12345 (jake.b / jerume.a / bugoyna.jccoy: User@123)`)
await mongoose.disconnect()
