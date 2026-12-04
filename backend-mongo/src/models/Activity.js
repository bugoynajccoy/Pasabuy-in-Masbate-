import mongoose from 'mongoose'

// One small document per platform action. Feeds the "Monthly platform usage" chart.
const activitySchema = new mongoose.Schema({
  type: { type: String, enum: ['register', 'login', 'post', 'offer', 'message', 'transaction'], required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  at: { type: Date, default: Date.now, index: true },
}, { versionKey: false })

const Activity = mongoose.model('Activity', activitySchema)

// Fire-and-forget: tracking must never break the request that triggered it.
export const track = (type, userId) => Activity.create({ type, userId }).catch((e) => console.error('track failed:', e.message))
export default Activity
