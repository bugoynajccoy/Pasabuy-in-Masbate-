// Thin fetch client for the Node + MongoDB API (backend-mongo/). The session lives in an httpOnly cookie the browser sends automatically.
import { API_BASE } from './config.js'
import { ServiceError } from './db.js'

const CODES = { 400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT' }
const fire = (name, detail) => { try { window.dispatchEvent(new CustomEvent(name, { detail })) } catch { /* non-browser */ } }

// api('/posts', { query: { type: 'trip' } })   api('/posts', { method: 'POST', body })
// Every successful write fires 'pb:data' so open screens (useLive) refresh straight away; `silent` skips that (heartbeats).
export async function api(path, { method = 'GET', body, query, silent = false } = {}) {
  const params = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]))
  const qs = params.toString() ? `?${params}` : ''
  let res
  try {
    res = await fetch(`${API_BASE}${path}${qs}`, { method, credentials: 'include', headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined })
  } catch { throw new ServiceError('Cannot reach the server. Check your connection and try again.', 'NETWORK') }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) fire('pb:unauthorized') // session expired: AuthContext signs the user out
    throw new ServiceError(data?.error || `Something went wrong (${res.status}).`, data?.code || CODES[res.status] || 'ERROR')
  }
  if (method !== 'GET' && !silent) fire('pb:data', path)
  return data
}
