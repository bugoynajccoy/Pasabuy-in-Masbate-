import { Router } from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import User from '../models/User.js'
import PasswordReset from '../models/PasswordReset.js'
import SignupVerification from '../models/SignupVerification.js'
import { track } from '../models/Activity.js'
import { fail, h } from '../db.js'
import { sign, cookieOpts, requireAuth, loginLimiter, loginSucceeded, rateLimit } from '../middleware.js'
import { isDataImage } from '../lib/helpers.js'
import { sendResetCode, sendSignupCode } from '../lib/mailer.js'
import { sendSms, smsEnabled } from '../lib/sms.js'

const r = Router()
const strong = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p)
const pub = (u) => ({ id: String(u._id), name: u.name, username: u.username, email: u.email, phone: u.phone || '', role: u.role, verified: !!u.verified })
const ci = { locale: 'en', strength: 2 }

// ---- helpers shared by sign-up and password reset ----
const CODE_TTL = 10 * 60_000; const FLOW_TTL = 30 * 60_000; const RESEND_WAIT = 60; const MAX_TRIES = 5
const hmac = (v) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(v)).digest('hex')
const same = (a = '', b = '') => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y) }
const newCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
const NO_SMS = "SMS isn't available yet. Please use your email instead."
const BAD_CODE = 'That code is incorrect or has expired. Request a new one.'
// PH mobile numbers are stored as 09XXXXXXXXX; +639XXXXXXXXX is accepted and converted.
const normPhone = (p) => { const s = String(p ?? '').replace(/[\s()-]/g, ''); return /^(09|\+639)\d{9}$/.test(s) ? `0${s.slice(-10)}` : null }
const phoneForms = (n) => [n, `+63${n.slice(1)}`] // accounts created before this change may hold the +63 form
// Each text or email costs money / reputation, so sends are limited per IP on top of the per-contact limiter.
const sendLimiter = rateLimit(15, 60 * 60_000, (req) => req.ip)
const flowLimiter = rateLimit(20, 15 * 60_000)

// ---- Sign-up: 1) choose email OR phone, get a code  2) verify the code  3) create the account with the proof ----
const contactOf = (b = {}) => {
  const method = b.method === 'phone' ? 'phone' : b.method === 'email' ? 'email' : null
  if (!method) fail(400, 'Choose email or phone number.')
  const raw = String(b.value ?? '').trim()
  if (method === 'email') { const value = raw.toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(value)) fail(400, 'Enter a valid email address.'); return { method, value, key: `email:${value}` } }
  const value = normPhone(raw); if (!value) fail(400, 'Enter a valid PH mobile number (e.g. 09171234567).')
  return { method, value, key: `phone:${value}` }
}
const taken = (c) => (c.method === 'email' ? User.exists({ email: c.value }) : User.exists({ phone: { $in: phoneForms(c.value) } }))
const deliver = (c, code) => (c.method === 'email' ? sendSignupCode(c.value, code) : sendSms(c.value, `Pasabuy: your verification code is ${code}. It expires in 10 minutes. Never share it with anyone.`))

// Lets the sign-up and forgot-password screens know whether phone codes can be sent.
r.get('/delivery', (_req, res) => res.json({ email: true, sms: smsEnabled() }))

r.post('/register/start', sendLimiter, flowLimiter, h(async (req, res) => {
  const c = contactOf(req.body)
  if (c.method === 'phone' && !smsEnabled()) fail(503, NO_SMS)
  if (await taken(c)) fail(409, c.method === 'email' ? 'Email is already registered.' : 'That number is already registered.')
  const prev = await SignupVerification.findOne({ key: c.key })
  const left = prev ? Math.ceil((prev.sentAt.getTime() + RESEND_WAIT * 1000 - Date.now()) / 1000) : 0
  if (left > 0) return res.json({ ok: true, resendAfter: left }) // a code was just sent; do not send another
  const code = newCode()
  await SignupVerification.findOneAndUpdate({ key: c.key }, { codeHash: hmac(`${c.key}:${code}`), $unset: { tokenHash: 1 }, attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + CODE_TTL) }, { upsert: true })
  try { await deliver(c, code) } catch (e) {
    console.error('Sign-up code failed to send:', e.message); await SignupVerification.deleteOne({ key: c.key })
    fail(502, c.method === 'email' ? 'We could not send the email. Check the address and try again.' : 'We could not send the text message. Check the number and try again.')
  }
  res.json({ ok: true, resendAfter: RESEND_WAIT })
}))

r.post('/register/verify', flowLimiter, h(async (req, res) => {
  const c = contactOf(req.body); const code = String(req.body?.code ?? '').trim()
  if (!/^\d{6}$/.test(code)) fail(400, 'Enter the 6-digit code.')
  const rec = await SignupVerification.findOne({ key: c.key })
  if (!rec || !rec.codeHash || rec.expiresAt < new Date() || rec.attempts >= MAX_TRIES) fail(400, BAD_CODE)
  if (!same(rec.codeHash, hmac(`${c.key}:${code}`))) {
    await SignupVerification.updateOne({ _id: rec._id }, { $inc: { attempts: 1 } })
    fail(400, rec.attempts + 1 >= MAX_TRIES ? 'Too many wrong codes. Request a new one.' : 'That code is incorrect.')
  }
  const verifyToken = crypto.randomBytes(32).toString('hex')
  await SignupVerification.updateOne({ _id: rec._id }, { tokenHash: hmac(verifyToken), $unset: { codeHash: 1 }, expiresAt: new Date(Date.now() + FLOW_TTL) })
  res.json({ verifyToken })
}))

r.post('/register', h(async (req, res) => {
  const b = req.body || {}; const v = (k) => String(b[k] ?? '').trim()
  const c = contactOf(b)
  if (!v('name') || !v('username') || !b.password || !b.confirm) fail(400, 'Please fill in all required fields.')
  if (!/^[a-z0-9._]{3,20}$/i.test(v('username'))) fail(400, 'Username must be 3-20 letters, numbers, dots or underscores.')
  if (!strong(String(b.password))) fail(400, 'Password needs 8+ characters with letters and numbers.')
  if (b.password !== b.confirm) fail(400, 'Passwords do not match.')
  if (!b.terms) fail(400, 'You must accept the terms and conditions.')
  if (b.avatar && !isDataImage(b.avatar, 400_000)) fail(400, 'That profile picture is too large. Choose a smaller one.')
  const rec = await SignupVerification.findOne({ key: c.key })
  if (!rec || !rec.tokenHash || rec.expiresAt < new Date() || !same(rec.tokenHash, hmac(String(b.verifyToken ?? '')))) fail(400, `Please verify your ${c.method === 'email' ? 'email' : 'number'} first.`)
  if (await User.exists({ username: v('username') }).collation(ci)) fail(409, 'Username is already taken.')
  if (await taken(c)) fail(409, c.method === 'email' ? 'Email is already registered.' : 'That number is already registered.')
  // role is hard-coded: nobody can register as admin. Exactly one of email / phone is stored, and it is the verified one.
  const u = await User.create({ name: v('name'), username: v('username'), ...(c.method === 'email' ? { email: c.value } : { phone: c.value }), avatar: b.avatar || '', passwordHash: await bcrypt.hash(b.password, 12), role: 'user' })
  await SignupVerification.deleteOne({ _id: rec._id })
  track('register', u._id)
  res.status(201).json({ ok: true })
}))

r.post('/login', loginLimiter, h(async (req, res) => {
  const { identifier = '', password = '', remember = false, adminOnly = false } = req.body || {}
  const id = String(identifier).trim(); if (!id || !password) fail(400, 'Please enter your email, phone number or username and password.')
  const phone = normPhone(id)
  const u = await User.findOne({ $or: [{ email: id.toLowerCase() }, { username: id }, ...(phone ? [{ phone: { $in: phoneForms(phone) } }] : [])] }).collation(ci)
  if (!u || !(await bcrypt.compare(String(password), u.passwordHash))) fail(401, 'Invalid email/username or password.')
  if (adminOnly && u.role !== 'admin') fail(403, 'This account is not an administrator.')
  if (u.accountStatus === 'suspended') fail(403, 'This account has been suspended.')
  loginSucceeded(req); track('login', u._id)
  res.cookie('token', sign(u), cookieOpts(remember)).json({ user: pub(u) })
}))

r.post('/logout', (_req, res) => res.clearCookie('token').json({ ok: true }))
r.get('/me', requireAuth, (req, res) => res.json({ user: pub(req.user) }))

r.post('/change-password', requireAuth, h(async (req, res) => {
  const { current = '', next = '', confirm = '' } = req.body || {}
  const u = await User.findById(req.user._id)
  if (!(await bcrypt.compare(String(current), u.passwordHash))) fail(400, 'Current password is incorrect.')
  if (!strong(String(next))) fail(400, 'Password needs 8+ characters with letters and numbers.')
  if (next !== confirm) fail(400, 'Passwords do not match.')
  u.passwordHash = await bcrypt.hash(next, 12); await u.save(); res.json({ ok: true })
}))

// ---- Forgot password: 1) email / text a 6-digit code  2) verify the code  3) set a new password ----
// `contact` is the account's email address or mobile number.
const findByContact = async (raw) => {
  const s = String(raw ?? '').trim()
  if (s.includes('@')) return User.findOne({ email: s.toLowerCase() })
  const p = normPhone(s); return p ? User.findOne({ phone: { $in: phoneForms(p) } }) : null
}

// Always answers the same way, so nobody can use this form to find out which emails or numbers have an account.
r.post('/forgot-password', sendLimiter, flowLimiter, h(async (req, res) => {
  const contact = String(req.body?.contact ?? '').trim(); const byEmail = contact.includes('@')
  if (byEmail ? !/^\S+@\S+\.\S+$/.test(contact) : !normPhone(contact)) fail(400, 'Enter a valid email address or mobile number.')
  if (!byEmail && !smsEnabled()) fail(503, NO_SMS)
  const u = await findByContact(contact)
  if (u && u.accountStatus !== 'suspended') {
    const prev = await PasswordReset.findOne({ userId: u._id })
    if (!prev || Date.now() - prev.sentAt.getTime() >= RESEND_WAIT * 1000) {
      const code = newCode()
      await PasswordReset.findOneAndUpdate({ userId: u._id }, { codeHash: hmac(`${u._id}:${code}`), $unset: { tokenHash: 1 }, attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + CODE_TTL) }, { upsert: true })
      const send = byEmail ? sendResetCode(u.email, u.name, code) : sendSms(normPhone(contact), `Pasabuy: your password reset code is ${code}. It expires in 10 minutes. Never share it with anyone.`)
      Promise.resolve(send).catch(async (e) => { console.error('Password reset code failed to send:', e.message); await PasswordReset.deleteOne({ userId: u._id }).catch(() => {}) })
    }
  }
  res.json({ ok: true, resendAfter: RESEND_WAIT })
}))

r.post('/verify-reset-code', flowLimiter, h(async (req, res) => {
  const code = String(req.body?.code ?? '').trim()
  if (!/^\d{6}$/.test(code)) fail(400, 'Enter the 6-digit code.')
  const u = await findByContact(req.body?.contact)
  const rec = u && await PasswordReset.findOne({ userId: u._id })
  if (!rec || !rec.codeHash || rec.expiresAt < new Date() || rec.attempts >= MAX_TRIES) fail(400, BAD_CODE)
  if (!same(rec.codeHash, hmac(`${u._id}:${code}`))) {
    await PasswordReset.updateOne({ _id: rec._id }, { $inc: { attempts: 1 } })
    fail(400, rec.attempts + 1 >= MAX_TRIES ? 'Too many wrong codes. Request a new one.' : 'That code is incorrect.')
  }
  // Correct: swap the code for a one-time token that the final step must present.
  const resetToken = crypto.randomBytes(32).toString('hex')
  await PasswordReset.updateOne({ _id: rec._id }, { tokenHash: hmac(resetToken), $unset: { codeHash: 1 }, expiresAt: new Date(Date.now() + CODE_TTL) })
  res.json({ resetToken })
}))

r.post('/reset-password', flowLimiter, h(async (req, res) => {
  const { resetToken = '', password = '', confirm = '' } = req.body || {}
  const u = await findByContact(req.body?.contact)
  const rec = u && await PasswordReset.findOne({ userId: u._id })
  if (!rec || !rec.tokenHash || rec.expiresAt < new Date() || !same(rec.tokenHash, hmac(resetToken))) fail(400, 'This reset has expired. Please start again.')
  if (!strong(String(password))) fail(400, 'Password needs 8+ characters with letters and numbers.')
  if (password !== confirm) fail(400, 'Passwords do not match.')
  u.passwordHash = await bcrypt.hash(String(password), 12); await u.save()
  await PasswordReset.deleteOne({ _id: rec._id })
  res.json({ ok: true })
}))
export default r
