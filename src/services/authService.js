import { db, newId, now, fail } from './db.js'
import { load, save } from '../data/store.js'
import { seedUsers } from '../data/mockData.js'
// PROTOTYPE AUTH ONLY: not secure. Production: Express + hashed passwords (bcrypt) + httpOnly-cookie sessions/JWT + server-side role checks.
const loginUsers = () => load('pb_users', seedUsers)
const lastTen = (p) => String(p || '').replace(/\D/g, '').slice(-10)
const validPhone = (p) => /^(09|\+639)\d{9}$/.test(String(p || '').replace(/[\s()-]/g, ''))
const sameRaw = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase() || (!String(a).includes('@') && !!lastTen(a) && lastTen(a) === lastTen(b))
const sameContact = (u, c) => (String(c).includes('@') ? (u.email || '').toLowerCase() === String(c).trim().toLowerCase() : !!lastTen(u.phone) && lastTen(u.phone) === lastTen(c))
const checkContact = (method, value) => {
  const v = String(value || '').trim()
  if (method === 'email') { if (!/^\S+@\S+\.\S+$/.test(v)) fail('Enter a valid email address.'); return v }
  if (method === 'phone') { if (!validPhone(v)) fail('Enter a valid PH mobile number (e.g. 09171234567).'); return v }
  fail('Choose email or phone number.')
}
const flowKey = (kind) => (kind === 'signup' ? 'signup_verify' : 'pw_reset')
const readFlow = (kind) => { try { return JSON.parse(db.raw.get(flowKey(kind))) } catch { return null } }
const startCode = (kind, contact) => {
  const code = String(Math.floor(100000 + Math.random() * 900000))
  db.raw.set(flowKey(kind), JSON.stringify({ contact, code, exp: Date.now() + 10 * 60_000, tries: 0, verified: false }))
  return { ok: true, resendAfter: 60, demoCode: code }
}
const verifyCode = (kind, contact, code) => {
  const r = readFlow(kind); const c = String(code || '').trim()
  if (!/^\d{6}$/.test(c)) fail('Enter the 6-digit code.')
  if (!r || !sameRaw(r.contact, contact) || r.exp < Date.now() || r.tries >= 5) fail('That code is incorrect or has expired. Request a new one.')
  if (r.code !== c) { r.tries++; db.raw.set(flowKey(kind), JSON.stringify(r)); fail(r.tries >= 5 ? 'Too many wrong codes. Request a new one.' : 'That code is incorrect.') }
  r.verified = true; r.exp = Date.now() + 30 * 60_000; db.raw.set(flowKey(kind), JSON.stringify(r)); return 'demo-token'
}
const toSession = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role })
export const authService = {
  getSession() { try { return JSON.parse(db.raw.get('session')) } catch { return null } },
  async login(identifier, password, remember = false, adminOnly = false) {
    const id = (identifier || '').trim().toLowerCase(); if (!id || !password) fail('Please enter your email/username and password.')
    const u = db.all('users').find((x) => (x.email || '').toLowerCase() === id || x.username.toLowerCase() === id)
    if (!u || u.password !== password) fail('Invalid email/username or password.', 'UNAUTHORIZED')
    if (adminOnly && u.role !== 'admin') fail('This account is not an administrator.', 'FORBIDDEN')
    if (u.accountStatus === 'suspended') fail('This account has been suspended.', 'FORBIDDEN')
    const s = toSession(u); db.raw.del('session'); db.raw.set('session', JSON.stringify(s), remember); return s
  },
  async register(f) {
    const v = (k) => (f[k] || '').trim()
    if (!v('name') || !v('username') || !v('email') || !v('phone') || !f.password || !f.confirm) fail('Please fill in all required fields.')
    if (!/^[a-z0-9._]{3,20}$/i.test(v('username'))) fail('Username must be 3-20 letters, numbers, dots or underscores.')
    if (!/^\S+@\S+\.\S+$/.test(v('email'))) fail('Enter a valid email address.')
    if (!/^(09|\+639)\d{9}$/.test(v('phone'))) fail('Enter a valid PH mobile number (e.g. 09171234567).')
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) fail('Password needs 8+ characters with letters and numbers.')
    if (f.password !== f.confirm) fail('Passwords do not match.')
    if (!f.terms) fail('You must accept the terms and conditions.')
    const all = db.all('users')
    if (all.some((u) => u.username.toLowerCase() === v('username').toLowerCase())) fail('Username is already taken.', 'CONFLICT')
    if (all.some((u) => u.email.toLowerCase() === v('email').toLowerCase())) fail('Email is already registered.', 'CONFLICT')
    const u = { id: newId('u'), name: v('name'), username: v('username'), email: v('email'), phone: v('phone'), password: f.password, role: 'user', accountStatus: 'active', verified: false, bio: '', avatar: f.avatar || '', createdAt: now() }
    db.save('users', [...all, u]); return toSession(u) // role is ALWAYS 'user'
  },
  async changePassword(userId, current, next, confirm) {
    const all = db.all('users'); const u = all.find((x) => x.id === userId)
    if (!u || u.password !== current) fail('Current password is incorrect.')
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) fail('Password needs 8+ characters with letters and numbers.')
    if (next !== confirm) fail('Passwords do not match.')
    u.password = next; db.save('users', all)
  },
  // ---- Demo mode (no server, so nothing can be emailed or texted): the code is returned so the screen can show it. With the API it is sent. ----
  // The login screen reads accounts from `pb_users` (AuthContext), so that is the store these functions check and update.
  async deliveryOptions() { return { email: true, sms: true } }, // demo mode shows the code on screen, so phone always works
  async registerStart(method, value) {
    const c = checkContact(method, value); const all = loginUsers()
    if (all.some((u) => sameContact(u, c))) fail(method === 'email' ? 'Email is already registered.' : 'That number is already registered.', 'CONFLICT')
    return startCode('signup', c)
  },
  async registerVerify(method, value, code) { return verifyCode('signup', checkContact(method, value), code) },
  async forgotPassword(contact) {
    const c = String(contact || '').trim(); if (!(c.includes('@') ? /^\S+@\S+\.\S+$/.test(c) : validPhone(c))) fail('Enter a valid email address or mobile number.')
    const u = loginUsers().find((x) => sameContact(x, c))
    if (!u || u.status === 'suspended') { db.raw.del('pw_reset'); return { ok: true, resendAfter: 60 } }
    return startCode('reset', c)
  },
  async verifyResetCode(contact, code) { return verifyCode('reset', String(contact || '').trim(), code) },
  async resetPassword(contact, token, password, confirm) {
    const c = String(contact || '').trim(); const r = readFlow('reset')
    if (!r || !r.verified || token !== 'demo-token' || !sameRaw(r.contact, c) || r.exp < Date.now()) fail('This reset has expired. Please start again.')
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) fail('Password needs 8+ characters with letters and numbers.')
    if (password !== confirm) fail('Passwords do not match.')
    const login = loginUsers(); const lu = login.find((x) => sameContact(x, c)); if (!lu) fail('This reset has expired. Please start again.')
    lu.password = password; save('pb_users', login)
    const svc = db.all('users'); const su = svc.find((x) => x.username.toLowerCase() === lu.username.toLowerCase()); if (su) { su.password = password; db.save('users', svc) }
    db.raw.del('pw_reset')
  },
  logout() { db.raw.del('session') },
}
