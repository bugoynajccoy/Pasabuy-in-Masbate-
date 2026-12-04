import mongoose from 'mongoose'

// One pending password reset per user. Only HMAC hashes are stored, never the code or the token themselves.
// MongoDB deletes the document by itself after expiresAt (the TTL monitor runs about once a minute; the routes also check expiresAt).
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  codeHash: { type: String },          // the emailed 6-digit code; removed once it has been verified
  tokenHash: { type: String },         // issued after the code is verified; needed to set the new password
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
}, { versionKey: false })
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export default mongoose.model('PasswordReset', schema)
