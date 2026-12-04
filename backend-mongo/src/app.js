import express from 'express'
import cors from 'cors'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import auth from './routes/auth.js'
import users from './routes/users.js'
import posts from './routes/posts.js'
import transactions from './routes/transactions.js'
import messages from './routes/messages.js'
import engage from './routes/engage.js'
import notes from './routes/notes.js'
import admin from './routes/admin.js'
import live from './routes/live.js'
import { user as verification } from './routes/verification.js'
import { errorHandler } from './middleware.js'

export const app = express()
app.set('trust proxy', 1)
// CLIENT_URL may list several origins separated by commas. With the Vite proxy (VITE_API_BASE_URL=/api) requests are same-origin and CORS is not involved.
const origins = String(process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim())
app.use(cors({ origin: origins, credentials: true }))
app.use(compression({ filter: (req, res) => (req.path === '/api/live' ? false : compression.filter(req, res)) })) // never buffer the live event stream // gzip JSON responses: the posts list is much smaller over the network
app.use(express.json({ limit: '6mb' })) // two ID photos (<= ~700 KB each as data URLs) fit comfortably
app.use(cookieParser())
app.get('/api/health', (_req, res) => res.json({ ok: true }))
app.use('/api', live)
app.use('/api/auth', auth)
app.use('/api/admin', admin)
app.use('/api', users)
app.use('/api', posts)
app.use('/api', transactions)
app.use('/api', messages)
app.use('/api', engage)
app.use('/api', notes)
app.use('/api', verification)
app.use((_req, res) => res.status(404).json({ error: 'Not found.' }))
app.use(errorHandler)
