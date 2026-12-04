// Notes (demo mode). Run: node tools/notes.test.mjs
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }
globalThis.sessionStorage = globalThis.localStorage
const { noteService: N, messageService: M } = await import('../src/services/index.js')
const { resolveActorId } = await import('../src/services/actor.js')
let pass = 0, bad = 0
const ok = (n, c) => { c ? pass++ : (bad++, console.log('FAIL', n)) }
const rejects = async (n, fn) => { try { await fn(); ok(n + ' (should throw)', false) } catch { ok(n, true) } }
const A = resolveActorId({ username: 'jake.b' }), B = resolveActorId({ username: 'bugoyna.jccoy' })
await rejects('empty note', () => N.save(A, '  ')); await rejects('too long', () => N.save(A, 'x'.repeat(61)))
const n = await N.save(A, 'Going to   Cebu'); ok('spaces collapsed', n.text === 'Going to Cebu')
await N.save(A, 'Flying Sat'); await N.save(B, 'Back Monday')
let all = await N.getAll(B); ok('one note per user', all.filter((x) => x.userId === A).length === 1 && all.find((x) => x.userId === A).text === 'Flying Sat')
ok('my note first and flagged', all[0].mine && all[0].userId === B); ok('author has username', !!all[1].author.username)
await M.block(B, A); ok('blocked user hidden', !(await N.getAll(B)).some((x) => x.userId === A)); await M.unblock(B, A)
const raw = JSON.parse(store.pb2_notes); raw.find((x) => x.userId === A).expiresAt = new Date(Date.now() - 1000).toISOString(); store.pb2_notes = JSON.stringify(raw)
ok('expired note hidden', !(await N.getAll(B)).some((x) => x.userId === A))
await N.remove(B); ok('deleted', !(await N.getAll(A)).some((x) => x.userId === B))
console.log(`notes tests: ${pass} passed, ${bad} failed`)
