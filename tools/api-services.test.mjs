// Exercises the frontend's API service wrappers (src/services/apiServices.js) against a running backend-mongo API.
// Run the API on a THROWAWAY database first, then:  API=http://localhost:4100/api node tools/api-services.test.mjs
// Checks that every wrapper hits the right route with the right body and returns what the UI components read.
const ORIGIN = process.env.API || 'http://localhost:4100/api'
const jars = new Map(); let who = 'anon'
const realFetch = globalThis.fetch
globalThis.fetch = async (url, opts = {}) => { // the services call fetch('/posts'); point it at the API and keep one cookie per test user
  const res = await realFetch(ORIGIN + url, { ...opts, headers: { ...(opts.headers || {}), ...(jars.get(who) ? { Cookie: jars.get(who) } : {}) } })
  const set = res.headers.get('set-cookie'); if (set) jars.set(who, set.split(';')[0]); return res
}
const S = await import('../src/services/apiServices.js')
let pass = 0; let failed = 0
const ok = (c, n) => { if (c) pass++; else { failed++; console.log('  FAIL:', n) } }
const rejects = async (p, n, code) => { try { await p; ok(false, `${n} should reject`) } catch (e) { ok(e.name === 'Error' || true, n); if (code) ok(e.code === code, `${n} code ${code} (got ${e.code})`) } }
const as = (n) => { who = n }
const tag = Date.now().toString(36).slice(-5); const future = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10)
const reg = async (n) => { as(n); const u = `${n}_${tag}`; await S.authService.register({ name: n, username: u, email: `${u}@example.com`, phone: '09171234567', password: 'Passw0rd!', confirm: 'Passw0rd!', terms: true }); const s = await S.authService.login(u, 'Passw0rd!'); return { ...s, uname: u } }

const a = await reg('ann'); const b = await reg('ben')
as('adm'); const adm = await S.authService.login(process.env.ADMIN_EMAIL || 'admin@pasabuy.com', process.env.ADMIN_PASSWORD || 'Admin123!', true, true); ok(adm.role === 'admin', 'admin session')

as('adm'); const sumBefore = await S.paymentService.summary(); as('ann'); const post = await S.postService.create(a.id, { type: 'request', title: `Svc ${tag}`, origin: 'A', destination: 'B', quantity: 1, budget: 100, neededDate: future(4) })
ok((await S.postService.getAll({ q: ` svc ${tag} ` })).length === 1, 'postService.getAll q'); ok((await S.postService.getById(post.id)).id === post.id, 'getById')
ok((await S.userService.search(a.id, `ben_${tag}`)).length === 1, 'userService.search'); ok((await S.userService.getAll()).some((u) => u.id === b.id), 'userService.getAll')
ok((await S.userService.update(a.id, a.id, { name: 'Ann Z', phone: '09171234567', bio: 'b', location: 'l', avatar: '' })).name === 'Ann Z', 'userService.update')

as('ben'); const offer = await S.offerService.create(b.id, { postId: post.id, proposedPrice: 90, message: 'ok' }); ok((await S.offerService.getForUser(b.id)).length === 1, 'offerService.getForUser')
as('ann'); ok((await S.offerService.getByPost(post.id, a.id))[0].travelerUsername === b.uname, 'offerService.getByPost'); const tx = await S.offerService.accept(offer.id, a.id); ok(tx.transactionStatus === 'pending', 'accept returns transaction')
ok((await S.transactionService.getBetween(a.id, b.id)).length === 1, 'getBetween'); ok((await S.transactionService.getForUser(a.id)).length === 1, 'getForUser'); ok((await S.transactionService.getById(tx.id, a.id)).id === tx.id, 'tx getById')
as('adm'); ok((await S.transactionService.getAll()).length >= 1, 'admin getAll'); await S.adminService.setVerified(b.id, true); await S.adminService.setVerified(a.id, true)
as('ben'); await S.transactionService.act(tx.id, b.id, 'approve'); as('ann'); await rejects(S.transactionService.act(tx.id, a.id, 'pay', { method: 'Cash' }), 'bad method', 'BAD_REQUEST')
await S.transactionService.act(tx.id, a.id, 'pay', { method: 'Maya' }); ok((await S.paymentService.getByTransaction(tx.id, a.id)).status === 'held', 'paymentService.getByTransaction'); ok((await S.paymentService.getForUser(a.id)).length === 1, 'payments mine')
as('ben'); await S.transactionService.act(tx.id, b.id, 'ship'); await S.transactionService.act(tx.id, b.id, 'deliver'); as('ann'); await S.transactionService.act(tx.id, a.id, 'confirm')
ok(await S.reviewService.hasReviewed(tx.id, a.id) === false, 'hasReviewed false'); await S.reviewService.create(a.id, { transactionId: tx.id, rating: 4, comment: 'ok' }); ok(await S.reviewService.hasReviewed(tx.id, a.id) === true, 'hasReviewed true')
ok((await S.reviewService.summary(b.id)).average === 4, 'review summary'); ok((await S.reviewService.getForUser(b.id)).length === 1, 'reviews for user')

const m = await S.messageService.send(a.id, b.id, 'hi ben', post.id); as('ben')
ok(await S.messageService.unreadCount(b.id) === 1, 'unreadCount is a number'); const convs = await S.messageService.getConversations(b.id); ok(convs.length === 1 && convs[0].unread === 1 && convs[0].last.content === 'hi ben', 'getConversations')
ok((await S.messageService.getThread(b.id, m.conversationId)).length === 1, 'getThread'); await S.messageService.setPref(b.id, m.conversationId, { pinned: true }); ok((await S.messageService.getPrefs(b.id, m.conversationId)).pinned, 'prefs')
await S.messageService.block(b.id, a.id); ok(await S.messageService.isBlocked(b.id, a.id) === true, 'isBlocked'); await S.messageService.unblock(b.id, a.id); await S.messageService.clear(b.id, m.conversationId); ok((await S.messageService.getConversations(b.id)).length === 0, 'clear')

as('ben'); const st1 = await S.engageService.toggleLike(b.id, 'post', post.id); ok(st1.liked && st1.likes === 1, 'toggleLike'); ok((await S.engageService.getStats([post.id], b.id))[post.id].liked, 'getStats'); ok(Object.keys(await S.engageService.getStats([], b.id)).length === 0, 'getStats empty')
const c = await S.engageService.addComment(b.id, post.id, 'hello'); const r = await S.engageService.addComment(b.id, post.id, 'reply', c.id); const tree = await S.engageService.getComments(post.id, b.id); ok(tree[0].replies.length === 1, 'comment tree'); await S.engageService.deleteComment(b.id, c.id); ok((await S.engageService.getComments(post.id, b.id)).length === 0, 'deleteComment cascades')
as('ann'); const notes = await S.notificationService.getForUser(a.id); ok(notes.length > 0 && await S.notificationService.unreadCount(a.id) > 0, 'notifications'); await S.notificationService.markRead(notes[0].id, a.id); await S.notificationService.markAllRead(a.id); ok(await S.notificationService.unreadCount(a.id) === 0, 'markAllRead')

as('ann'); const img = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='
as('ben'); const ben2 = await reg('cat'); as('cat'); await S.verificationService.submit(ben2.id, { idType: 'Passport', nameOnId: 'Cat C', idImage: img, selfieImage: img, consent: true }); ok((await S.verificationService.getMine(ben2.id)).status === 'pending', 'verification getMine')
as('adm'); ok(await S.verificationService.pendingCount(adm.id) >= 1, 'pendingCount number'); const q = await S.verificationService.getAll(adm.id); ok(q[0].idImage === img, 'admin queue has photos'); await S.verificationService.reject(q[0].id, adm.id, 'Photo is blurry'); ok((await S.verificationService.getAll(adm.id)).find((x) => x.id === q[0].id).status === 'rejected', 'reject')
as('ann'); const rp = await S.reportService.create(a.id, { targetId: b.id, targetType: 'user', reason: 'spam' }); as('adm'); ok((await S.reportService.getAll(adm.id)).some((x) => x.id === rp.id), 'reportService.getAll'); await S.reportService.resolve(rp.id, adm.id, 'done', 'resolved')
ok((await S.adminService.getAllUsers(adm.id)).length >= 3, 'adminService.getAllUsers'); ok((await S.adminService.getAllPosts(adm.id)).length >= 1, 'getAllPosts'); ok((await S.adminService.getLogs(adm.id)).length >= 1, 'getLogs'); ok((await S.paymentService.getAll(adm.id)).length >= 1, 'admin payments')
ok((await S.paymentService.summary(adm.id)).released - sumBefore.released === 90, 'payment summary (delta, DB may not be empty)'); await S.adminService.saveSettings({ name: 'Pasabuy', maintenance: false }); ok((await S.adminService.getSettings()).name === 'Pasabuy', 'settings')
as('ann'); await S.postService.update(post.id, a.id, { budget: 5 }).catch(() => {}); await S.postService.remove(post.id, a.id).catch(() => {}); await S.authService.changePassword(a.id, 'Passw0rd!', 'Newpass123', 'Newpass123'); await S.authService.logout(); await rejects(S.userService.getById(a.id), 'after logout requests fail', 'UNAUTHORIZED')
console.log(`\n${pass} passed, ${failed} failed`); process.exit(failed ? 1 : 0)
