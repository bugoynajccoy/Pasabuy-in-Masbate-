import mongoose from 'mongoose'
const { ObjectId, Mixed } = mongoose.Schema.Types

export const TX_STATUSES = ['pending', 'approved', 'paid', 'in_transit', 'delivered', 'completed', 'cancelled', 'disputed']

const txSchema = new mongoose.Schema({
  postId: { type: ObjectId, ref: 'Post', default: null },
  offerId: { type: ObjectId, ref: 'Offer', default: null },
  requesterId: { type: ObjectId, ref: 'User', required: true, index: true },
  travelerId: { type: ObjectId, ref: 'User', required: true, index: true },
  createdBy: { type: ObjectId, ref: 'User' },
  itemDetails: { type: String, required: true, trim: true },
  quantity: { type: Number, default: 1, min: 1 },
  agreedPrice: { type: Number, default: 0, min: 0 },
  pickup: { type: String, default: '' }, deliverTo: { type: String, default: '' }, deliverAt: { type: String, default: '' }, deliverSlot: { type: String, enum: ['morning', 'afternoon', 'evening', ''], default: '' }, notes: { type: String, default: '' },
  paymentStatus: { type: String, enum: ['unpaid', 'held', 'released', 'refunded'], default: 'unpaid' },
  deliveryStatus: { type: String, enum: ['not_started', 'in_transit', 'delivered', 'received'], default: 'not_started' },
  transactionStatus: { type: String, enum: TX_STATUSES, default: 'pending', index: true }, // transactions-by-status chart
  history: { type: [Mixed], default: [] }, // [{ at, status, by }]
}, { timestamps: true })

export default mongoose.model('Transaction', txSchema)
