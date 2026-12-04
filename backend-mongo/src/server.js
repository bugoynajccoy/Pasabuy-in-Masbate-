import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { app } from './app.js'
import { connectDb } from './db.js'
import User from './models/User.js'
import { sweep } from './services/transactions.js'

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) { console.error('Set a long JWT_SECRET in backend-mongo/.env'); process.exit(1) }

await connectDb()
await User.syncIndexes().catch((e) => console.error('Index sync warning:', e.message)) // case-insensitive username index

// First start: create the admin account from .env if none exists.
if (!(await User.exists({ role: 'admin' }))) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await User.create({ name: 'Administrator', username: 'admin', email: ADMIN_EMAIL, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12), role: 'admin', verified: true, verificationStatus: 'verified' })
    console.log(`Admin created: ${ADMIN_EMAIL}`)
  }
}

// Releases payment holds 48 h after delivery when the requester stays silent (replaces the demo-mode sweep).
setInterval(() => sweep().catch((e) => console.error('sweep failed:', e.message)), 60_000).unref()

// Tell the developer, at boot, whether verification codes will really be delivered (otherwise they are only printed in this console).
const { SMTP_HOST, SMTP_USER, SMTP_PASS, SEMAPHORE_API_KEY } = process.env
const mailReady = !!(SMTP_HOST && SMTP_USER && SMTP_PASS)
console.log(`Verification codes - email: ${mailReady ? `sending through ${SMTP_HOST}` : SMTP_HOST ? `NOT working: ${SMTP_HOST} is set but SMTP_USER / SMTP_PASS are empty` : 'NOT configured (codes are printed in this console instead)'}`)
console.log(`Verification codes - SMS:   ${SEMAPHORE_API_KEY ? 'sending through Semaphore' : 'NOT configured (codes are printed in this console instead)'}`)

const port = process.env.PORT || 4100
app.listen(port, () => console.log(`API on :${port}`))
