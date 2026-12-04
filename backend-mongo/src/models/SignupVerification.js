import mongoose from 'mongoose'

// Proof that someone controls an email address or phone number, collected BEFORE the account exists.
// key = "email:<address>" or "phone:<09xxxxxxxxx>". Only HMAC hashes are stored. MongoDB removes it after expiresAt.
const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  codeHash: { type: String },   // the emailed / texted 6-digit code; removed once verified
  tokenHash: { type: String },  // issued after the code is verified; /auth/register must present it
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
}, { versionKey: false })
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export default mongoose.model('SignupVerification', schema)
