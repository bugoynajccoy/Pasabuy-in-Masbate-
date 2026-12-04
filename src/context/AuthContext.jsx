import { createContext, useContext, useEffect, useState } from 'react'
import { load, save } from '../data/store.js'
import { seedUsers } from '../data/mockData.js'
import { syncActors } from '../services/actor.js'
import { USE_API } from '../services/config.js'
import { api } from '../services/http.js'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)
const toSession = (u) => ({ id: u.id, name: u.name, username: u.username, role: u.role })

// Two interchangeable back ends behind the same { session, ready, login, register, logout } contract:
//  - API mode (VITE_API_BASE_URL set): Node + MongoDB. The session is an httpOnly cookie; /auth/me tells us who we are on page load.
//  - demo mode: localStorage accounts (prototype only, plaintext passwords).
export function AuthProvider({ children }) {
  return USE_API ? <ApiAuth>{children}</ApiAuth> : <LocalAuth>{children}</LocalAuth>
}

function ApiAuth({ children }) {
  const [session, setSession] = useState(null); const [ready, setReady] = useState(false)
  useEffect(() => {
    let on = true
    api('/auth/me').then((d) => on && setSession(toSession(d.user))).catch(() => on && setSession(null)).finally(() => on && setReady(true))
    const expired = () => setSession(null) // any 401 from the API means the cookie expired or the account was removed
    window.addEventListener('pb:unauthorized', expired)
    return () => { on = false; window.removeEventListener('pb:unauthorized', expired) }
  }, [])
  const login = async (identifier, password, remember, adminOnly = false) => {
    try { const d = await api('/auth/login', { method: 'POST', body: { identifier: identifier.trim(), password, remember: !!remember, adminOnly } }); const s = toSession(d.user); setSession(s); return { ok: true, user: s } }
    catch (e) { return { ok: false, error: e.message } }
  }
  const register = async (f) => {
    try { await api('/auth/register', { method: 'POST', body: { method: f.method, value: f.value, verifyToken: f.verifyToken, name: f.name, username: f.username, password: f.password, confirm: f.confirm, terms: f.terms, avatar: f.avatar || '' } }); return { ok: true } }
    catch (e) { return { ok: false, error: e.message } }
  }
  const logout = async () => { setSession(null); try { await api('/auth/logout', { method: 'POST', silent: true }) } catch { /* cookie expires on its own */ } }
  return <AuthContext.Provider value={{ session, ready, login, register, logout }}>{children}</AuthContext.Provider>
}

function LocalAuth({ children }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('pb_session') || sessionStorage.getItem('pb_session')) } catch { return null }
  })
  const users = () => load('pb_users', seedUsers)
  const persist = (user, remember) => {
    const s = toSession(user)
    ;(remember ? localStorage : sessionStorage).setItem('pb_session', JSON.stringify(s)); setSession(s); return s
  }
  const login = (identifier, password, remember, adminOnly = false) => {
    const id = identifier.trim().toLowerCase(); const digits = id.replace(/\D/g, '').slice(-10)
    const isPhone = /^\+?[\d\s()-]{10,}$/.test(id)
    const user = users().find((u) => (u.email || '').toLowerCase() === id || u.username.toLowerCase() === id || (isPhone && digits && String(u.phone || '').replace(/\D/g, '').slice(-10) === digits))
    if (!user || user.password !== password) return { ok: false, error: 'Invalid email/username or password.' }
    if (adminOnly && user.role !== 'admin') return { ok: false, error: 'This account is not an administrator.' }
    if (user.status === 'suspended') return { ok: false, error: 'This account has been suspended.' }
    return { ok: true, user: persist(user, remember) }
  }
  const register = (f) => {
    const name = f.name.trim(); const username = f.username.trim(); const email = f.method === 'email' ? f.value.trim() : ''; const phone = f.method === 'phone' ? f.value.trim() : ''
    const ten = (p) => String(p || '').replace(/\D/g, '').slice(-10)
    const FULL = { ok: false, error: "Could not save your account: this browser's storage is full or blocked. Free up space (or remove the profile picture) and try again." }
    let all; try { all = users() } catch { return FULL }
    if (all.some((u) => u.username.toLowerCase() === username.toLowerCase())) return { ok: false, error: 'Username is already taken.' }
    if (email && all.some((u) => (u.email || '').toLowerCase() === email.toLowerCase())) return { ok: false, error: 'Email is already registered.' }
    if (phone && all.some((u) => ten(u.phone) && ten(u.phone) === ten(phone))) return { ok: false, error: 'That number is already registered.' }
    const user = { id: Date.now(), name, username, email, password: f.password, phone, role: 'user', status: 'active', verified: false, type: 'Traveler', rating: 0, avatar: f.avatar || '', bio: '', createdAt: new Date().toISOString() }
    try { save('pb_users', [...all, user]) } catch { return FULL }
    try { syncActors() } catch { /* the account is saved; the service layer mirrors it on next use */ }
    return { ok: true }
  }
  const logout = () => { localStorage.removeItem('pb_session'); sessionStorage.removeItem('pb_session'); setSession(null) }
  return <AuthContext.Provider value={{ session, ready: true, login, register, logout }}>{children}</AuthContext.Provider>
}
