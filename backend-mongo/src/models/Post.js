import mongoose from 'mongoose'
const { ObjectId } = mongoose.Schema.Types

const postSchema = new mongoose.Schema({
  userId: { type: ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['trip', 'request'], required: true }, // trip = traveler offer, request = requester post
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: '', maxlength: 2000 },
  image: { type: String, default: '' },
  origin: { type: String, required: true, trim: true, maxlength: 120 },
  destination: { type: String, required: true, trim: true, maxlength: 120 },
  originPlace: { type: String, default: '', maxlength: 60 }, destinationPlace: { type: String, default: '', maxlength: 60 }, // optional landmark inside the municipality
  // request fields
  budget: Number, quantity: Number, neededDate: String, neededTime: { type: String, enum: ['morning', 'afternoon', 'evening', ''], default: '' }, neededClock: { type: String, default: '' }, // date is YYYY-MM-DD
  // trip fields
  serviceFee: Number, spaceLeft: Number, travelDate: String, travelTime: { type: String, enum: ['morning', 'afternoon', 'evening', ''], default: '' }, travelClock: { type: String, default: '' }, returnDate: { type: String, default: '' },
  status: { type: String, enum: ['active', 'closed', 'removed'], default: 'active' },
}, { timestamps: true })

postSchema.index({ type: 1, status: 1 }) // marketplace-activity chart
postSchema.index({ status: 1, createdAt: -1 })
export default mongoose.model('Post', postSchema)
