import Transaction from '../models/Transaction.js'
import Post from '../models/Post.js'
import User from '../models/User.js'
import { Payment, notify } from '../models/index.js'
import { fail } from '../db.js'
import { payments } from './payments.js'
import { track } from '../models/Activity.js'
import { isMasbate, isSlot, SLOTS, placeLabel } from '../lib/masbate.js'

// Valid transitions only. Payment actions are SIMULATED: no money is processed.
export const FLOW = {
  approve: { from: ['pending'], to: 'approved', by: 'counterparty', note: 'approved the transaction details' },
  cancel: { from: ['pending', 'approved'], to: 'cancelled', by: 'either', note: 'cancelled the transaction' },
  pay: { from: ['approved'], to: 'paid', by: 'requester', note: 'made a SIMULATED payment (held)' },
  ship: { from: ['paid'], to: 'in_transit', by: 'traveler', note: 'started delivery' },
  deliver: { from: ['in_transit'], to: 'delivered', by: 'traveler', note: 'marked the item as delivered' },
  confirm: { from: ['delivered'], to: 'completed', by: 'requester', note: 'confirmed receipt: transaction completed' },
  dispute: { from: ['paid', 'in_transit', 'delivered'], to: 'disputed', by: 'either', note: 'opened a dispute' },
}
const side = { pay: { paymentStatus: 'held' }, ship: { deliveryStatus: 'in_transit' }, deliver: { deliveryStatus: 'delivered' }, confirm: { paymentStatus: 'released', deliveryStatus: 'received' }, cancel: { paymentStatus: 'unpaid' } }
const peso = (n) => Number(n).toLocaleString('en-PH')
const entry = (status, by) => ({ at: new Date().toISOString(), status, by: String(by) })

export async function createFromOffer(offer, post) {
  const t = await Transaction.create({ postId: post._id, offerId: offer._id, requesterId: post.userId, travelerId: offer.travelerId, createdBy: post.userId, itemDetails: post.title,
    quantity: post.quantity || 1, agreedPrice: offer.proposedPrice, history: [entry('pending', post.userId)] })
  track('transaction', post.userId)
  await notify({ userId: t.travelerId, type: 'transaction', message: `Your offer for "${post.title}" was accepted. A transaction was created.`, relatedId: t._id, link: `/messages/chat?with=${post.userId}` })
  return t
}

// A form made inside a chat. Roles come from the post the chat is about; with no post, the sender is the traveler.
export async function createFromForm(me, { otherId, item, quantity, price, pickupTown, pickupLandmark = '', deliverTown, deliverLandmark = '', date, slot, notes = '', postId = null }) {
  const other = otherId && /^[a-f0-9]{24}$/i.test(String(otherId)) ? await User.findById(otherId).lean() : null
  if (!other || String(otherId) === String(me._id)) fail(400, 'Choose a valid person to send the form to.')
  if (!String(item || '').trim()) fail(400, 'Item is required.')
  const q = Number(quantity); if (!Number.isInteger(q) || q < 1) fail(400, 'Quantity must be a whole number of at least 1.')
  if (price === '' || price == null || !(Number(price) >= 0)) fail(400, 'Enter a valid price (0 or more).')
  if (!isMasbate(pickupTown) || !isMasbate(deliverTown)) fail(400, 'Choose real places inside Masbate province for pickup and delivery.')
  if (String(pickupLandmark).length > 60 || String(deliverLandmark).length > 60) fail(400, 'Landmark is too long (60 characters max).')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) || Number.isNaN(Date.parse(date))) fail(400, 'Choose a date.')
  if (!isSlot(slot)) fail(400, 'Choose Morning, Afternoon or Evening.')
  if (Date.parse(`${date}T${SLOTS[slot].end}:00+08:00`) < Date.now()) fail(400, 'That date and time of day has already passed.')
  const pickup = placeLabel(pickupTown, pickupLandmark), deliver = placeLabel(deliverTown, deliverLandmark), when = `${date}T${SLOTS[slot].start}:00+08:00`
  const post = postId && /^[a-f0-9]{24}$/i.test(String(postId)) ? await Post.findById(postId).lean() : null
  let meIsTraveler = true
  if (post) meIsTraveler = (post.type === 'trip') === (String(post.userId) === String(me._id))
  const t = await Transaction.create({ postId: post?._id || null, requesterId: meIsTraveler ? other._id : me._id, travelerId: meIsTraveler ? me._id : other._id, createdBy: me._id,
    itemDetails: String(item).trim().slice(0, 200), quantity: q, agreedPrice: Number(price), pickup: String(pickup).trim().slice(0, 200), deliverTo: String(deliver).trim().slice(0, 200), deliverAt: when, deliverSlot: slot,
    notes: String(notes || '').trim().slice(0, 500), history: [entry('pending', me._id)] })
  track('transaction', me._id)
  await notify({ userId: other._id, type: 'transaction', message: `${me.username} sent you a transaction form for "${t.itemDetails}".`, relatedId: t._id, link: `/messages/chat?with=${me._id}` })
  return t
}

export async function act(id, me, action, opts = {}) {
  const rule = FLOW[action]; if (!rule) fail(400, 'Unknown action.')
  const t = await Transaction.findById(id); if (!t) fail(404, 'Transaction not found.')
  const meId = String(me._id)
  const role = meId === String(t.requesterId) ? 'requester' : meId === String(t.travelerId) ? 'traveler' : null
  if (!role) fail(403, 'You are not part of this transaction.')
  if (rule.by === 'counterparty') {
    if (meId === String(t.history[0]?.by)) fail(403, 'The other person has to approve this form.')
    if (!me.verified) fail(403, 'Only verified users can approve a transaction form. Get verified from your profile first.')
  } else if (rule.by !== 'either' && rule.by !== role) fail(403, `Only the ${rule.by} can do this.`)
  if (!rule.from.includes(t.transactionStatus)) fail(409, `Cannot ${action}: transaction is "${t.transactionStatus}".`)

  let pay = null
  if (action === 'pay') pay = await payments.hold(t, me._id, opts.method) // validates the method first; nothing below runs if it throws
  // Conditional update: if another request moved the transaction first, this one changes nothing.
  const updated = await Transaction.findOneAndUpdate({ _id: t._id, transactionStatus: { $in: rule.from } },
    { $set: { ...side[action], transactionStatus: rule.to }, $push: { history: entry(rule.to, me._id) } }, { new: true })
  if (!updated) { if (pay) await payments.undoHold(t._id); fail(409, 'This transaction was just updated. Refresh and try again.') }

  if (action === 'deliver') await payments.markDelivered(t._id, me._id)
  if (action === 'dispute') await payments.markDisputed(t._id, me._id)
  if (action === 'confirm') await payments.release(t._id, me._id, 'Requester confirmed receipt: released to the traveler')
  if (action === 'cancel' && t.postId) await Post.updateOne({ _id: t.postId, status: 'closed' }, { status: 'active' })
  track('transaction', me._id)
  await notify({ userId: role === 'requester' ? t.travelerId : t.requesterId, type: action === 'cancel' ? 'transaction_cancelled' : 'transaction',
    message: pay ? `${me.username} paid ₱${peso(pay.amount)} for "${t.itemDetails}". It is held safely until delivery is confirmed (simulated).` : `${me.username} ${rule.note} for "${t.itemDetails}".`, relatedId: t._id, link: '/transactions' })
  return updated
}

export async function resolveDispute(id, admin, outcome, reason = '') {
  if (!['release', 'refund'].includes(outcome)) fail(400, 'Choose release or refund.')
  const set = outcome === 'release' ? { transactionStatus: 'completed', paymentStatus: 'released' } : { transactionStatus: 'cancelled', paymentStatus: 'refunded' }
  const t = await Transaction.findOneAndUpdate({ _id: id, transactionStatus: 'disputed' }, { $set: set, $push: { history: entry(set.transactionStatus, admin._id) } }, { new: true })
  if (!t) fail(409, 'Transaction is not disputed.')
  if (outcome === 'release') await payments.release(t._id, admin._id, `Admin ruled in favour of the traveler: released${reason ? ` (${reason})` : ''}`); else await payments.refund(t._id, admin._id, `Admin ruled in favour of the requester: refunded${reason ? ` (${reason})` : ''}`)
  await Promise.all([t.requesterId, t.travelerId].map((userId) => notify({ userId, type: 'transaction', message: `Dispute for "${t.itemDetails}" resolved by admin: ${outcome === 'release' ? 'payment released (simulated)' : 'refunded (simulated)'}.`, relatedId: t._id, link: '/transactions' })))
  return t
}

// Releases holds whose 48 h window passed after delivery. Runs on a timer (server.js) and before transaction reads.
export async function sweep() {
  const due = await Payment.find({ status: 'held', autoReleaseAt: { $ne: null, $lte: new Date() } })
  for (const p of due) {
    const t = await Transaction.findOneAndUpdate({ _id: p.transactionId, transactionStatus: 'delivered' },
      { $set: { paymentStatus: 'released', deliveryStatus: 'received', transactionStatus: 'completed' }, $push: { history: entry('completed', 'system') } }, { new: true })
    if (!t) continue
    const rel = await payments.release(t._id, 'system', 'Auto-released: the requester did not respond within 48 hours of delivery')
    await payments.notifyBoth(rel, `Payment for "${t.itemDetails}" was released automatically (simulated). The requester did not respond within 48 hours of delivery.`)
  }
}
