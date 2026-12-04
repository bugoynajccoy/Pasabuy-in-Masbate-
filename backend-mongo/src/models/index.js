import mongoose from 'mongoose'
import { push } from '../lib/live.js'
const { ObjectId, Mixed } = mongoose.Schema.Types
const model = (name, def, opts = {}, idx = []) => { const s = new mongoose.Schema(def, { timestamps: true, ...opts }); idx.forEach(([f, o]) => s.index(f, o)); return mongoose.model(name, s) }

export const Offer = model('Offer', {
  postId: { type: ObjectId, ref: 'Post', required: true, index: true },
  travelerId: { type: ObjectId, ref: 'User', required: true, index: true },
  requesterId: { type: ObjectId, ref: 'User', required: true, index: true },
  proposedPrice: { type: Number, required: true, min: 0 },
  message: { type: String, default: '', maxlength: 1000 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected', 'cancelled'], default: 'pending' },
})

// One payment hold per transaction (unique index also stops a double "Pay" tap). SIMULATED: no real money moves.
export const Payment = model('Payment', {
  transactionId: { type: ObjectId, ref: 'Transaction', required: true, unique: true },
  payerId: { type: ObjectId, ref: 'User', required: true, index: true },
  payeeId: { type: ObjectId, ref: 'User', required: true, index: true },
  amount: { type: Number, default: 0 },
  method: { type: String, enum: ['GCash', 'Maya', 'Bank transfer'], required: true },
  reference: { type: String, required: true },
  status: { type: String, enum: ['held', 'disputed', 'released', 'refunded'], default: 'held', index: true },
  heldAt: Date, autoReleaseAt: { type: Date, default: null }, releasedAt: { type: Date, default: null }, refundedAt: { type: Date, default: null },
  events: { type: [Mixed], default: [] },
})

export const Message = model('Message', {
  conversationId: { type: String, required: true, index: true },
  senderId: { type: ObjectId, ref: 'User', required: true },
  receiverId: { type: ObjectId, ref: 'User', required: true },
  content: { type: String, default: '', maxlength: 1000 },
  image: { type: String, default: '' }, // optional photo (compressed JPEG/PNG/WebP data URL)
  relatedId: { type: String, default: null }, // the post a chat is about
  read: { type: Boolean, default: false },
}, {}, [[{ receiverId: 1, read: 1 }], [{ senderId: 1 }]])

export const ChatPref = model('ChatPref', {
  userId: { type: ObjectId, required: true }, conversationId: { type: String, required: true },
  muted: { type: Boolean, default: false }, pinned: { type: Boolean, default: false }, clearedAt: { type: Date, default: null },
}, {}, [[{ userId: 1, conversationId: 1 }, { unique: true }]])

export const Block = model('Block', { blockerId: { type: ObjectId, required: true }, blockedId: { type: ObjectId, required: true } }, {}, [[{ blockerId: 1, blockedId: 1 }, { unique: true }]])

export const Reaction = model('Reaction', {
  targetType: { type: String, enum: ['post', 'comment'], required: true }, targetId: { type: ObjectId, required: true }, userId: { type: ObjectId, required: true },
}, {}, [[{ targetType: 1, targetId: 1, userId: 1 }, { unique: true }]])

export const Comment = model('Comment', {
  postId: { type: ObjectId, required: true, index: true }, userId: { type: ObjectId, required: true },
  parentId: { type: ObjectId, default: null }, content: { type: String, required: true, maxlength: 500 },
})

export const Review = model('Review', {
  transactionId: { type: ObjectId, required: true }, reviewerId: { type: ObjectId, required: true }, reviewedUserId: { type: ObjectId, required: true, index: true },
  rating: { type: Number, min: 1, max: 5, required: true }, comment: { type: String, default: '', maxlength: 1000 },
}, {}, [[{ transactionId: 1, reviewerId: 1 }, { unique: true }]])

export const Report = model('Report', {
  reporterId: { type: ObjectId, required: true }, targetId: { type: String, required: true },
  targetType: { type: String, enum: ['post', 'user', 'transaction'], required: true },
  reason: { type: String, required: true, maxlength: 1000 }, status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open' }, decision: { type: String, default: '' },
})

// ID photos live here ONLY while status is 'pending'; approving or rejecting blanks them (data minimisation).
export const Verification = model('Verification', {
  userId: { type: ObjectId, required: true, index: true }, username: String, accountName: String,
  idType: { type: String, required: true }, nameOnId: { type: String, required: true },
  idImage: { type: String, default: '' }, selfieImage: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  reason: { type: String, default: '' }, reviewedBy: { type: ObjectId, default: null }, reviewedAt: { type: Date, default: null },
})

export const Notification = model('Notification', {
  userId: { type: ObjectId, required: true }, type: { type: String, required: true }, message: { type: String, required: true },
  relatedId: { type: String, default: null }, link: { type: String, default: '' }, isRead: { type: Boolean, default: false },
}, {}, [[{ userId: 1, createdAt: -1 }]])

// Messenger-style note: one short status per user, visible for 24 hours. MongoDB's TTL index removes expired rows by itself.
export const NOTE_MAX = 60
export const NOTE_HOURS = 24
export const Note = model('Note', { userId: { type: ObjectId, required: true, unique: true }, text: { type: String, required: true, maxlength: NOTE_MAX }, expiresAt: { type: Date, required: true } }, {}, [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]])

export const Log = model('Log', { adminId: { type: ObjectId }, actor: { type: String, default: 'admin' }, text: { type: String, required: true } }, { timestamps: { createdAt: 'time', updatedAt: false } })
export const Setting = model('Setting', { key: { type: String, unique: true }, value: Mixed })

// ---- shared small helpers that write to these collections
export const notify = ({ userId, type, message, relatedId = null, link = '' }) => Notification.create({ userId, type, message, relatedId: relatedId == null ? null : String(relatedId), link }).then((n) => { push(userId, 'notification'); return n }) // push = instant bell update in the receiver's open tabs
export const logAdmin = (adminId, text, actor = 'admin') => Log.create({ adminId, actor, text }).catch((e) => console.error('log failed:', e.message))
