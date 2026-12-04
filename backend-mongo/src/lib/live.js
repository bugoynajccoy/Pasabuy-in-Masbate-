// Tiny in-memory hub for Server-Sent Events: each logged-in tab keeps one open connection, and the API pings it the moment
// something new happens (message, notification). The client then refreshes straight away instead of waiting for the next poll.
// In-memory means one API instance; with several instances, swap this for Redis pub/sub.
const clients = new Map() // userId -> Set of response objects

export const subscribe = (userId, res) => {
  const id = String(userId); if (!clients.has(id)) clients.set(id, new Set()); clients.get(id).add(res)
  return () => { const s = clients.get(id); s?.delete(res); if (s && !s.size) clients.delete(id) }
}

export const push = (userId, type = 'update') => {
  for (const res of clients.get(String(userId)) || []) { try { res.write(`event: ${type}\ndata: {}\n\n`); res.flush?.() } catch { /* connection already gone */ } }
}
