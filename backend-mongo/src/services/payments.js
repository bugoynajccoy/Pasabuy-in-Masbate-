import { Payment, notify } from '../models/index.js'
import { fail } from '../db.js'
import { ser } from '../lib/helpers.js'

// Payment HOLD ledger. SIMULATED: no real money moves and no payment gateway is called.
//   held -> released (requester confirms, auto-release, or admin ruling)
//   held -> disputed -> released | refunded (admin ruling)
export const METHODS = ['GCash', 'Maya', 'Bank transfer']
export const AUTO_RELEASE_HOURS = 48
const reference = () => `PB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
const hoursFromNow = (h) => new Date(Date.now() + h * 36e5)
const patch = (txId, $set, event) => Payment.findOneAndUpdate({ transactionId: txId }, { $set, $push: { events: { at: new Date().toISOString(), ...event } } }, { new: true })

export const payments = {
  // Called when the requester pays. Throws BEFORE anything else changes; the unique index on transactionId blocks double holds.
  async hold(t, payerId, method) {
    if (!METHODS.includes(method)) fail(400, 'Choose a payment method.')
    const amount = Number(t.agreedPrice) || 0
    try {
      return await Payment.create({ transactionId: t._id, payerId, payeeId: t.travelerId, amount, method, reference: reference(), status: 'held', heldAt: new Date(),
        events: [{ at: new Date().toISOString(), type: 'held', by: String(payerId), note: `Payment of ${amount} held via ${method} (simulated)` }] })
    } catch (e) { if (e.code === 11000) fail(409, 'A payment is already held for this transaction.'); throw e }
  },
  undoHold: (txId) => Payment.deleteOne({ transactionId: txId, status: 'held' }),
  markDelivered: (txId, by) => patch(txId, { autoReleaseAt: hoursFromNow(AUTO_RELEASE_HOURS) }, { type: 'delivered', by: String(by), note: `Traveler marked delivered. Auto-release in ${AUTO_RELEASE_HOURS} hours unless disputed.` }),
  markDisputed: (txId, by) => patch(txId, { status: 'disputed', autoReleaseAt: null }, { type: 'disputed', by: String(by), note: 'Dispute opened. Auto-release stopped; the payment stays held until an admin decides.' }),
  release: (txId, by, note = 'Released to the traveler') => patch(txId, { status: 'released', releasedAt: new Date(), autoReleaseAt: null }, { type: 'released', by: String(by), note }),
  refund: (txId, by, note = 'Refunded to the requester') => patch(txId, { status: 'refunded', refundedAt: new Date(), autoReleaseAt: null }, { type: 'refunded', by: String(by), note }),
  notifyBoth: (p, message) => Promise.all([p.payerId, p.payeeId].map((userId) => notify({ userId, type: 'payment', message, relatedId: p.transactionId, link: '/transactions' }))),
  async forTransaction(txId) { return ser(await Payment.findOne({ transactionId: txId }).lean()) },
  async summary() {
    const out = { held: 0, disputed: 0, released: 0, refunded: 0 }
    for (const r of await Payment.aggregate([{ $group: { _id: '$status', total: { $sum: '$amount' } } }])) out[r._id] = r.total
    return out
  },
}
