import mongoose from 'mongoose'
import { fail } from '../db.js'

export const isId = (v) => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v)
export const oid = (v, what = 'Item') => { if (!isId(String(v ?? ''))) fail(404, `${what} not found.`); return String(v) }
export const S = (v) => (v == null ? v : String(v))
export const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const todayStr = () => new Date().toISOString().slice(0, 10)
export const conversationId = (a, b) => [String(a), String(b)].sort().join('__')

// Mongo document -> the JSON shape the React services expect: `id` instead of `_id`, no __v, ObjectIds as strings.
export const ser = (d) => {
  if (!d) return d
  const o = d.toObject ? d.toObject() : { ...d }
  o.id = String(o._id); delete o._id; delete o.__v; delete o.passwordHash
  return o
}

// Public fields only. Email and phone are visible to the account owner and to admins.
export const userPublic = (u, viewer) => {
  const o = ser(u); const mine = viewer && (String(viewer._id) === o.id || viewer.role === 'admin')
  const out = { id: o.id, name: o.name, username: o.username, role: o.role, accountStatus: o.accountStatus, verified: !!o.verified, verificationStatus: o.verified ? 'verified' : (o.verificationStatus || 'unverified'),
    bio: o.bio || '', location: o.location || '', avatar: o.avatar || '', createdAt: o.createdAt }
  if (mine) { out.email = o.email; out.phone = o.phone || '' }
  return out
}
export const userSlim = (u) => (u ? { id: String(u._id), username: u.username, verified: !!u.verified, avatar: u.avatar || '' } : null)

export const withUsers = async (User, ids) => {
  const uniq = [...new Set(ids.filter(Boolean).map(String))]
  const rows = await User.find({ _id: { $in: uniq } }).select('-passwordHash').lean()
  return new Map(rows.map((u) => [String(u._id), u]))
}

export const clampStr = (v, max) => String(v ?? '').trim().slice(0, max)
export const isDataImage = (s, max = 700_000) => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(s) && s.length <= max
export { mongoose }
