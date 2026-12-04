import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  username: { type: String, required: true, trim: true },
  email: { type: String, lowercase: true, trim: true }, // optional: a person signs up with an email OR a phone number (the verified one)
  phone: { type: String, default: '' },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  userType: { type: String, enum: ['Traveler', 'Requester'], default: 'Requester' },
  accountStatus: { type: String, enum: ['active', 'suspended'], default: 'active' },
  verified: { type: Boolean, default: false },
  verificationStatus: { type: String, enum: ['unverified', 'pending', 'verified', 'rejected'], default: 'unverified' },
  verifiedAt: { type: Date },
  bio: { type: String, default: '', maxlength: 500 },
  location: { type: String, default: '', maxlength: 100 },
  avatar: { type: String, default: '' }, // small JPEG data URL (resized by the client)
  lastSeenAt: { type: Date },
}, { timestamps: true })

// Usernames are unique case-insensitively ("Jake.B" and "jake.b" are the same person).
userSchema.index({ username: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } })
// Email is unique among accounts that have one. Phone numbers are looked up by index and kept unique by the sign-up routes
// (not by a unique index, because older demo data repeats phone numbers).
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } })
userSchema.index({ phone: 1 }, { partialFilterExpression: { phone: { $type: 'string', $gt: '' } } })
userSchema.index({ role: 1, createdAt: 1 }) // registrations-per-month chart
export default mongoose.model('User', userSchema)
