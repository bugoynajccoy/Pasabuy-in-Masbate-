import { Router } from 'express'
import Transaction from '../models/Transaction.js'
import { Payment } from '../models/index.js'
import { fail, h } from '../db.js'
import { requireAuth } from '../middleware.js'
import { oid, ser } from '../lib/helpers.js'
import { act, createFromForm, sweep, FLOW } from '../services/transactions.js'

const r = Router(); r.use(requireAuth)
const isAdmin = (u) => u.role === 'admin'
const canView = (t, u) => isAdmin(u) || [String(t.requesterId), String(t.travelerId)].includes(String(u._id))

// Mine (admins: every transaction).
r.get('/transactions', h(async (req, res) => {
  await sweep()
  const f = isAdmin(req.user) ? {} : { $or: [{ requesterId: req.user._id }, { travelerId: req.user._id }] }
  res.json((await Transaction.find(f).sort({ createdAt: -1 }).limit(500).lean()).map(ser))
}))

// Everything between me and one other person, oldest first (the chat view).
r.get('/transactions/with/:otherId', h(async (req, res) => {
  await sweep(); const o = oid(req.params.otherId, 'User')
  const rows = await Transaction.find({ $or: [{ requesterId: req.user._id, travelerId: o }, { requesterId: o, travelerId: req.user._id }] }).sort({ createdAt: 1 }).lean()
  res.json(rows.map(ser))
}))

r.post('/transactions/form', h(async (req, res) => res.status(201).json(ser(await createFromForm(req.user, req.body || {})))))

r.get('/transactions/:id', h(async (req, res) => {
  const t = await Transaction.findById(oid(req.params.id, 'Transaction')).lean(); if (!t) fail(404, 'Transaction not found.')
  if (!canView(t, req.user)) fail(403, 'You cannot view this transaction.'); res.json(ser(t))
}))

r.get('/transactions/:id/payment', h(async (req, res) => {
  const p = await Payment.findOne({ transactionId: oid(req.params.id, 'Transaction') }).lean(); if (!p) return res.json(null)
  if (!isAdmin(req.user) && ![String(p.payerId), String(p.payeeId)].includes(String(req.user._id))) fail(403, 'You cannot view this payment.')
  res.json(ser(p))
}))

r.get('/payments/mine', h(async (req, res) => res.json((await Payment.find({ $or: [{ payerId: req.user._id }, { payeeId: req.user._id }] }).sort({ createdAt: -1 }).lean()).map(ser))))

// approve | cancel | pay {method} | ship | deliver | confirm | dispute
r.post('/transactions/:id/:action', h(async (req, res) => {
  if (!FLOW[req.params.action]) fail(404, 'Unknown action.')
  res.json(ser(await act(oid(req.params.id, 'Transaction'), req.user, req.params.action, { method: req.body?.method })))
}))
export default r
