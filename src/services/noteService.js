// Messenger-style notes (demo mode, localStorage): one short status per person, visible for 24 hours.
import { db, now, newId, fail, requireActive } from './db.js'
export const NOTE_MAX = 60
export const NOTE_HOURS = 24
export const NOTE_DURATIONS = [1, 6, 12, 24] // hours the user can choose from
const live = (n) => Date.parse(n.expiresAt) > Date.now()

export const noteService = {
  async getAll(actorId) {
    const users = db.all('users'); const blocks = db.all('blocks')
    const hidden = (id) => blocks.some((b) => (b.blockerId === actorId && b.blockedId === id) || (b.blockedId === actorId && b.blockerId === id))
    return db.all('notes').filter(live).map((n) => ({ n, u: users.find((x) => x.id === n.userId) })).filter(({ n, u }) => u && u.accountStatus !== 'suspended' && !hidden(n.userId))
      .map(({ n, u }) => ({ ...n, mine: n.userId === actorId, author: { id: u.id, username: u.username, verified: !!u.verified, avatar: u.avatar || '' } }))
      .sort((a, b) => Number(b.mine) - Number(a.mine) || b.createdAt.localeCompare(a.createdAt))
  },
  async save(actorId, text, hours = NOTE_HOURS) {
    requireActive(actorId); const t = String(text ?? '').trim().replace(/\s+/g, ' ')
    if (!t) fail('Write something first.'); if (t.length > NOTE_MAX) fail(`Notes can be up to ${NOTE_MAX} characters.`)
    const h = Number(hours); if (!NOTE_DURATIONS.includes(h)) fail('Choose how long the note stays: 1, 6, 12 or 24 hours.')
    const note = { id: newId('nt'), userId: actorId, text: t, createdAt: now(), expiresAt: new Date(Date.now() + h * 36e5).toISOString() }
    db.save('notes', [note, ...db.all('notes').filter((n) => n.userId !== actorId && live(n))]); return note
  },
  async remove(actorId) { db.save('notes', db.all('notes').filter((n) => n.userId !== actorId)) },
}
