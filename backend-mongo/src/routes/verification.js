import { Router } from 'express'
import User from '../models/User.js'
import { Verification, notify, logAdmin } from '../models/index.js'
import { fail, h } from '../db.js'
import { requireAuth, requireAdmin } from '../middleware.js'
import { oid, ser, isDataImage, mongoose, clampStr } from '../lib/helpers.js'

export const ID_TYPES = ['PhilSys National ID', "Driver's License", 'Passport', 'UMID', 'Postal ID', 'PRC ID', "Voter's ID", 'Other government-issued ID']
const strip = (v) => { const { idImage, selfieImage, ...rest } = ser(v.toObject ? v.toObject() : v); return { ...rest, userId: String(v.userId), hasImages: Boolean(idImage || selfieImage) } }

// Users: submit and read their own status. Photos are never returned to the user.
export const user = Router(); user.use(requireAuth)
user.get('/verification/me', h(async (req, res) => {
  const latest = await Verification.findOne({ userId: req.user._id }).sort({ createdAt: -1 }).select('-idImage -selfieImage').lean()
  res.json({ status: req.user.verified ? 'verified' : req.user.verificationStatus || 'unverified', request: latest ? { ...ser(latest), userId: String(latest.userId), hasImages: false } : null })
}))
user.post('/verification', h(async (req, res) => {
  const u = req.user; const f = req.body || {}
  if (u.role === 'admin') fail(403, 'Administrator accounts do not need verification.')
  if (u.verified) fail(409, 'Your account is already verified.')
  if (u.verificationStatus === 'pending' || (await Verification.exists({ userId: u._id, status: 'pending' }))) fail(409, 'Your verification is already under review.')
  const nameOnId = String(f.nameOnId || '').trim()
  if (!ID_TYPES.includes(f.idType)) fail(400, 'Choose the type of ID you are submitting.')
  if (nameOnId.length < 2 || nameOnId.length > 100) fail(400, 'Enter your full name exactly as it appears on the ID.')
  if (!isDataImage(f.idImage)) fail(400, 'Upload a clear photo of the front of your ID (JPG, PNG or WebP, under 500 KB after resizing).')
  if (!isDataImage(f.selfieImage)) fail(400, 'Upload a selfie of you holding the same ID.')
  if (!f.consent) fail(400, 'Please agree to the identity check to continue.')
  const v = await Verification.create({ userId: u._id, username: u.username, accountName: u.name, idType: f.idType, nameOnId, idImage: f.idImage, selfieImage: f.selfieImage })
  await User.updateOne({ _id: u._id }, { verificationStatus: 'pending' })
  res.status(201).json(strip(v))
}))

// Admins: review queue. Pending first (oldest first), then reviewed (newest first). Photos only for pending requests.
export const admin = Router(); admin.use(requireAuth, requireAdmin)
admin.get('/verifications', h(async (_req, res) => {
  const pending = await Verification.find({ status: 'pending' }).sort({ createdAt: 1 }).lean()
  const done = await Verification.find({ status: { $ne: 'pending' } }).sort({ reviewedAt: -1 }).limit(200).select('-idImage -selfieImage').lean()
  res.json([...pending.map((v) => strip(v)), ...done.map((v) => ({ ...ser(v), userId: String(v.userId), hasImages: false }))])
}))
// Opening the ID photos is its own request so it can be written to the activity log (who looked, and when).
admin.post('/verifications/:id/photos', h(async (req, res) => {
  const v = await Verification.findOne({ _id: oid(req.params.id, 'Verification request'), status: 'pending' })
  if (!v || !(v.idImage || v.selfieImage)) fail(404, 'No ID photos are on file. Photos are deleted as soon as a decision is made.')
  await logAdmin(req.user._id, `Viewed ID photos of ${v.username}`, req.user.username)
  res.json({ idImage: v.idImage, selfieImage: v.selfieImage })
}))
admin.get('/verifications/pending-count', h(async (_req, res) => res.json({ count: await Verification.countDocuments({ status: 'pending' }) })))

async function decide(req, res, approve) {
  const id = oid(req.params.id, 'Verification request'); const why = String(req.body?.reason || '').trim()
  const finalName = approve ? clampStr(req.body?.name, 100) : ''
  if (approve && finalName && finalName.length < 2) fail(400, 'Enter the full name to put on the verified account.')
  if (!approve) { if (why.length < 3) fail(400, 'Tell the user why, so they know what to fix.'); if (why.length > 255) fail(400, 'Keep the reason under 255 characters.') }
  const v = await Verification.findOneAndUpdate({ _id: id, status: 'pending' }, { status: approve ? 'approved' : 'rejected', reason: approve ? '' : why, reviewedBy: req.user._id, reviewedAt: new Date(), idImage: '', selfieImage: '' }, { new: true })
  if (!v) fail(await Verification.exists({ _id: id }) ? 409 : 404, (await Verification.exists({ _id: id })) ? 'This request was already reviewed.' : 'Verification request not found.')
  await User.updateOne({ _id: v.userId }, approve ? { verified: true, verificationStatus: 'verified', verifiedAt: new Date(), name: finalName || v.nameOnId } : { verified: false, verificationStatus: 'rejected' })
  await logAdmin(req.user._id, approve ? `Approved identity verification for ${v.username}` : `Rejected identity verification for ${v.username}: ${why}`, req.user.username)
  await notify({ userId: v.userId, type: 'verification', message: approve ? `Your identity was verified. Your account name is now ${finalName || v.nameOnId} and has a verification badge.` : `We could not verify your ID: ${why}. You can submit it again from your profile.`, relatedId: v._id, link: '/profile' })
  res.json(strip(v))
}
admin.post('/verifications/:id/approve', h((req, res) => decide(req, res, true)))
admin.post('/verifications/:id/reject', h((req, res) => decide(req, res, false)))
