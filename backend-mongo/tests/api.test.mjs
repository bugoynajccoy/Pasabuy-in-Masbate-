// End-to-end API test. Starts nothing itself: run the API first, then:  API=http://localhost:4100/api node tests/api.test.mjs
// WARNING: it creates real users/posts in whatever database the API points at. Use a throwaway database
// (e.g. MONGODB_URI=mongodb://127.0.0.1:27017/pasabuy_test) and the admin from that server's .env (ADMIN_EMAIL / ADMIN_PASSWORD).
const API = process.env.API || 'http://localhost:4100/api'
const ADMIN = { identifier: process.env.ADMIN_EMAIL || 'admin@pasabuy.com', password: process.env.ADMIN_PASSWORD || 'Admin123!' }
let pass = 0; let failed = 0
const ok = (cond, name) => { if (cond) pass++; else { failed++; console.log('  FAIL:', name) } }

class Client {
  constructor(name) { this.name = name; this.cookie = '' }
  async call(method, path, body) {
    const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(this.cookie ? { Cookie: this.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
    const set = res.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]
    const data = await res.json().catch(() => ({})); return { status: res.status, data }
  }
  get = (p) => this.call('GET', p); post = (p, b = {}) => this.call('POST', p, b); put = (p, b = {}) => this.call('PUT', p, b); del = (p) => this.call('DELETE', p)
}
const expect = async (p, status, name) => { const r = await p; ok(r.status === status, `${name} (wanted ${status}, got ${r.status}: ${r.data?.error || ''})`); return r.data }
const tag = Date.now().toString(36).slice(-5)
const mk = async (key) => { const c = new Client(key); const u = `${key}_${tag}`
  await expect(c.post('/auth/register', { name: key, username: u, email: `${u}@example.com`, phone: '09171234567', password: 'Passw0rd!', confirm: 'Passw0rd!', terms: true }), 201, `register ${key}`)
  const d = await expect(c.post('/auth/login', { identifier: u, password: 'Passw0rd!' }), 200, `login ${key}`); c.id = d.user.id; c.username = u; return c }
const future = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10)
const img = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='

console.log('auth')
const alice = await mk('alice'); const bob = await mk('bob'); const carol = await mk('carol')
await expect(new Client('x').get('/posts'), 401, 'posts need login')
await expect(new Client('x').post('/auth/login', { identifier: 'nobody', password: 'x' }), 401, 'bad login')
await expect(new Client('x').post('/auth/register', { name: 'a', username: alice.username.toUpperCase(), email: 'z@example.com', phone: '09171234567', password: 'Passw0rd!', confirm: 'Passw0rd!', terms: true }), 409, 'username unique case-insensitively')
await expect(alice.get('/admin/stats'), 403, 'user cannot use admin api')
const me = await expect(alice.get('/auth/me'), 200, 'me'); ok(me.user.role === 'user', 'role is user')
await expect(alice.post('/auth/change-password', { current: 'wrong', next: 'Newpass123', confirm: 'Newpass123' }), 400, 'wrong current password')
const admin = new Client('admin'); await expect(admin.post('/auth/login', { ...ADMIN, adminOnly: true }), 200, 'admin login')
await expect(alice.post('/auth/login', { identifier: alice.username, password: 'Passw0rd!', adminOnly: true }), 403, 'adminOnly blocks users')

console.log('profile + presence')
const prof = await expect(alice.put('/users/me', { name: 'Alice A.', phone: '09171234567', bio: 'hi', location: 'Manila', avatar: '' }), 200, 'update profile'); ok(prof.name === 'Alice A.', 'name saved')
await expect(alice.put('/users/me', { name: 'x', phone: 'bad' }), 400, 'bad phone')
await expect(bob.post('/presence'), 200, 'heartbeat'); const pr = await expect(alice.get(`/users/${bob.id}/presence`), 200, 'presence'); ok(pr.lastSeen > 0, 'lastSeen set')
const other = await expect(alice.get(`/users/${bob.id}`), 200, 'get user'); ok(!other.email, 'email hidden from others'); const self = await expect(bob.get(`/users/${bob.id}`), 200, 'get self'); ok(!!self.email, 'email visible to self')
const found = await expect(alice.get(`/users?q=bob_${tag}`), 200, 'search'); ok(found.length === 1 && !found[0].email, 'search finds bob, no email')

console.log('posts')
await expect(alice.post('/posts', { type: 'request', title: '', origin: 'A', destination: 'B', quantity: 1, budget: 10, neededDate: future(3) }), 400, 'request needs title')
await expect(alice.post('/posts', { type: 'request', title: 'Cake', origin: 'A', destination: 'B', quantity: 1, budget: 10, neededDate: '2000-01-01' }), 400, 'past date rejected')
const req = await expect(alice.post('/posts', { type: 'request', title: `Cake ${tag}`, origin: 'Manila', destination: 'Masbate', quantity: 2, budget: 500, neededDate: future(5), image: img }), 201, 'create request')
const trip = await expect(bob.post('/posts', { type: 'trip', origin: 'Cebu', destination: 'Manila', serviceFee: 100, spaceLeft: 2, travelDate: future(4) }), 201, 'create trip'); ok(trip.title === 'Cebu to Manila', 'trip default title')
ok(req.author.username === alice.username && req.status === 'active', 'post decorated with author')
const list = await expect(carol.get(`/posts?q=cake ${tag}`), 200, 'search posts'); ok(list.length === 1, 'q filter')
ok((await alice.get(`/posts?userId=${alice.id}&status=all`)).data.length === 1, 'userId filter')
ok((await carol.get('/posts?type=trip')).data.every((p) => p.type === 'trip'), 'type filter')
await expect(bob.put(`/posts/${req.id}`, { budget: 1 }), 403, 'only owner edits')
const edited = await expect(alice.put(`/posts/${req.id}`, { budget: 600 }), 200, 'owner edits'); ok(edited.budget === 600, 'budget updated')

console.log('likes + comments + notifications')
let st = (await carol.get(`/post-stats?ids=${req.id},${trip.id}`)).data; ok(st[req.id].likes === 0, 'zero likes')
const l1 = await expect(carol.post('/reactions', { targetType: 'post', targetId: req.id }), 200, 'like'); ok(l1.liked && l1.likes === 1, 'liked')
st = (await carol.get(`/post-stats?ids=${req.id}`)).data; ok(st[req.id].liked && st[req.id].likes === 1, 'stats show my like')
const l2 = await expect(carol.post('/reactions', { targetType: 'post', targetId: req.id }), 200, 'unlike'); ok(!l2.liked && l2.likes === 0, 'unliked')
await carol.post('/reactions', { targetType: 'post', targetId: req.id })
const c1 = await expect(carol.post(`/posts/${req.id}/comments`, { content: 'nice!' }), 201, 'comment')
const rep = await expect(bob.post(`/posts/${req.id}/comments`, { content: '@carol thanks', parentId: c1.id }), 201, 'reply')
const rep2 = await expect(alice.post(`/posts/${req.id}/comments`, { content: 'reply to reply', parentId: rep.id }), 201, 'reply to reply'); ok(rep2.parentId === c1.id, 'replies stay one level deep')
await expect(carol.post(`/posts/${req.id}/comments`, { content: 'x'.repeat(501) }), 400, 'comment too long')
await carol.post('/reactions', { targetType: 'comment', targetId: c1.id })
let cm = (await alice.get(`/posts/${req.id}/comments`)).data; ok(cm.length === 1 && cm[0].replies.length === 2 && cm[0].likes === 1 && cm[0].author.username === carol.username, 'comment tree shape')
await expect(bob.del(`/comments/${c1.id}`), 403, 'stranger cannot delete'); await expect(alice.del(`/comments/${rep.id}`), 200, 'post owner deletes reply')
const nA = (await alice.get('/notifications')).data; ok(nA.some((n) => n.type === 'like') && nA.some((n) => n.type === 'comment'), 'owner notified (like, comment)')
ok((await alice.get('/notifications/unread-count')).data.count >= 2, 'unread count'); await expect(alice.post(`/notifications/${nA[0].id}/read`), 200, 'mark read'); await expect(alice.post('/notifications/read-all'), 200, 'read all')
ok((await alice.get('/notifications/unread-count')).data.count === 0, 'all read'); await expect(bob.post(`/notifications/${nA[0].id}/read`), 404, 'cannot read others notification')

console.log('offers + transaction flow')
await expect(alice.post(`/posts/${req.id}/offers`, { proposedPrice: 100 }), 403, 'no offer on own request')
await expect(bob.post(`/posts/${req.id}/offers`, { proposedPrice: '' }), 400, 'price required')
const o1 = await expect(bob.post(`/posts/${req.id}/offers`, { proposedPrice: 450, message: 'I can do it' }), 201, 'offer'); await expect(bob.post(`/posts/${req.id}/offers`, { proposedPrice: 460 }), 409, 'duplicate pending offer')
const o2 = await expect(carol.post(`/posts/${req.id}/offers`, { proposedPrice: 480 }), 201, 'second offer')
await expect(bob.get(`/posts/${req.id}/offers`), 403, 'only owner lists offers'); ok((await alice.get(`/posts/${req.id}/offers`)).data.length === 2, 'owner sees offers')
await expect(bob.post(`/offers/${o1.id}/accept`), 404, 'traveler cannot accept')
const tx = await expect(alice.post(`/offers/${o1.id}/accept`), 200, 'accept offer'); ok(tx.transactionStatus === 'pending' && tx.agreedPrice === 450 && tx.requesterId === alice.id && tx.travelerId === bob.id, 'transaction created from offer')
await expect(alice.post(`/offers/${o1.id}/accept`), 409, 'cannot accept twice'); ok((await alice.get('/offers/mine')).data.find((o) => o.id === o2.id).status === 'rejected', 'other offer auto-rejected')
ok((await carol.get('/notifications')).data.some((n) => n.type === 'offer_rejected'), 'rejected traveler notified'); await expect(alice.del(`/posts/${req.id}`), 400, 'cannot delete post with active transaction')
await expect(carol.get(`/transactions/${tx.id}`), 403, 'stranger cannot view'); await expect(bob.post(`/transactions/${tx.id}/approve`), 403, 'creator-side cannot approve own form (history[0] = requester, bob is counterparty but unverified)')
await expect(alice.post(`/transactions/${tx.id}/approve`), 403, 'form creator cannot approve')
await expect(alice.post(`/transactions/${tx.id}/pay`, { method: 'GCash' }), 409, 'cannot pay before approval')

console.log('verification')
await expect(bob.post('/verification', { idType: 'Passport', nameOnId: 'Bob B', idImage: 'nope', selfieImage: img, consent: true }), 400, 'bad image rejected')
const v = await expect(bob.post('/verification', { idType: 'Passport', nameOnId: 'Bob B', idImage: img, selfieImage: img, consent: true }), 201, 'submit verification'); ok(!v.idImage && v.hasImages, 'photos not echoed to user')
await expect(bob.post('/verification', { idType: 'Passport', nameOnId: 'Bob B', idImage: img, selfieImage: img, consent: true }), 409, 'only one pending')
ok((await bob.get('/verification/me')).data.status === 'pending', 'status pending'); await expect(bob.get('/admin/verifications'), 403, 'users cannot list verifications')
const q = (await admin.get('/admin/verifications')).data; const mine = q.find((x) => x.userId === bob.id); ok(mine && mine.idImage === img, 'admin sees photos of pending'); ok((await admin.get('/admin/verifications/pending-count')).data.count >= 1, 'pending count')
await expect(admin.post(`/admin/verifications/${mine.id}/reject`, { reason: 'x' }), 400, 'reject needs reason')
await expect(admin.post(`/admin/verifications/${mine.id}/approve`), 200, 'approve'); await expect(admin.post(`/admin/verifications/${mine.id}/approve`), 409, 'cannot review twice')
ok((await bob.get('/verification/me')).data.status === 'verified', 'bob verified'); ok(!(await admin.get('/admin/verifications')).data.find((x) => x.id === mine.id).idImage, 'photos erased after decision')
const cv = await expect(carol.post('/verification', { idType: 'UMID', nameOnId: 'Carol C', idImage: img, selfieImage: img, consent: true }), 201, 'carol submits'); await expect(admin.post(`/admin/verifications/${cv.id}/reject`, { reason: 'Photo is blurry' }), 200, 'reject')
ok((await carol.get('/verification/me')).data.request.reason === 'Photo is blurry', 'rejection reason visible'); ok((await bob.get('/notifications')).data.some((n) => n.type === 'verification'), 'verified notification')

console.log('transaction + payment flow')
await expect(bob.post(`/transactions/${tx.id}/approve`), 200, 'verified traveler approves'); await expect(alice.post(`/transactions/${tx.id}/pay`, { method: 'Cash' }), 400, 'COD not allowed')
await expect(bob.post(`/transactions/${tx.id}/pay`, { method: 'GCash' }), 403, 'only requester pays')
const paid = await expect(alice.post(`/transactions/${tx.id}/pay`, { method: 'GCash' }), 200, 'pay'); ok(paid.transactionStatus === 'paid' && paid.paymentStatus === 'held', 'held')
const pay = (await alice.get(`/transactions/${tx.id}/payment`)).data; ok(pay.status === 'held' && pay.amount === 450 && /^PB-/.test(pay.reference), 'payment record'); await expect(carol.get(`/transactions/${tx.id}/payment`), 403, 'stranger cannot see payment')
await expect(alice.post(`/transactions/${tx.id}/pay`, { method: 'GCash' }), 409, 'no double pay'); await expect(alice.post(`/transactions/${tx.id}/ship`), 403, 'only traveler ships')
await expect(alice.del(`/posts/${req.id}`), 400, 'still active')
await expect(alice.post('/blocks', { otherId: bob.id }), 409, 'cannot block during held payment')
await expect(bob.post(`/transactions/${tx.id}/ship`), 200, 'ship'); await expect(bob.post(`/transactions/${tx.id}/deliver`), 200, 'deliver')
ok((await alice.get(`/transactions/${tx.id}/payment`)).data.autoReleaseAt, 'auto-release clock started'); await expect(alice.post(`/transactions/${tx.id}/confirm`), 200, 'confirm')
const fin = (await alice.get(`/transactions/${tx.id}`)).data; ok(fin.transactionStatus === 'completed' && fin.paymentStatus === 'released' && fin.history.length >= 6, 'completed + history')
ok((await alice.get(`/transactions/${tx.id}/payment`)).data.status === 'released', 'payment released')
ok((await alice.get(`/transactions/with/${bob.id}`)).data.length === 1, 'transactions between'); ok((await carol.get('/transactions')).data.length === 0, 'carol sees none'); ok((await alice.get(`/users/${bob.id}/transactions`)).data.length === 1, 'completed shown on profile')
ok(Object.keys((await carol.get(`/users/${bob.id}/transactions`)).data[0] || {}).every((k) => !['agreedPrice', 'itemDetails', 'history'].includes(k)), 'no private tx fields for strangers')

console.log('reviews')
await expect(alice.post('/reviews', { transactionId: tx.id, rating: 9 }), 400, 'rating 1-5'); await expect(carol.post('/reviews', { transactionId: tx.id, rating: 5 }), 403, 'stranger cannot review')
await expect(alice.post('/reviews', { transactionId: tx.id, rating: 5, comment: 'great' }), 201, 'review'); await expect(alice.post('/reviews', { transactionId: tx.id, rating: 4 }), 409, 'one review each')
ok((await alice.get(`/reviews/has?transactionId=${tx.id}`)).data.reviewed, 'hasReviewed'); const bu = (await carol.get(`/users/${bob.id}`)).data; ok(bu.rating === 5 && bu.reviewCount === 1, 'rating summary')
ok((await carol.get(`/users/${bob.id}/reviews`)).data.length === 1, 'reviews list')

console.log('messages')
await expect(alice.post('/messages', { receiverId: alice.id, content: 'hi' }), 400, 'no self message'); await expect(alice.post('/messages', { receiverId: bob.id, content: '  ' }), 400, 'empty message')
const m1 = await expect(alice.post('/messages', { receiverId: bob.id, content: 'hello bob', relatedId: req.id }), 201, 'send'); const conv = m1.conversationId
ok((await bob.get('/messages/unread-count')).data.count === 1, 'unread 1'); const cs = (await bob.get('/conversations')).data; ok(cs.length === 1 && cs[0].unread === 1 && cs[0].otherUsername === alice.username && cs[0].post?.id === req.id && cs[0].tx?.id === tx.id, 'conversation list shape')
await expect(carol.get(`/conversations/${conv}/messages`), 403, 'stranger cannot read thread'); const th = (await bob.get(`/conversations/${conv}/messages`)).data; ok(th.length === 1, 'thread'); ok((await bob.get('/messages/unread-count')).data.count === 0, 'opening marks read')
await bob.put(`/conversations/${conv}/prefs`, { muted: true, pinned: true }); const pf = (await bob.get(`/conversations/${conv}/prefs`)).data; ok(pf.muted && pf.pinned && !pf.blocked, 'prefs saved')
const n0 = (await bob.get('/notifications')).data.filter((n) => n.type === 'message').length; await alice.post('/messages', { receiverId: bob.id, content: 'second' }); ok((await bob.get('/notifications')).data.filter((n) => n.type === 'message').length === n0, 'muted: no notification')
await expect(bob.post(`/conversations/${conv}/clear`), 200, 'clear'); ok((await bob.get(`/conversations/${conv}/messages`)).data.length === 0, 'cleared for bob'); ok((await alice.get(`/conversations/${conv}/messages`)).data.length === 2, 'alice still sees history')
ok((await bob.get('/conversations')).data.length === 0, 'cleared convo hidden')
await expect(alice.post('/blocks', { otherId: bob.id }), 201, 'block (no active payment now)'); ok((await bob.get(`/conversations/${conv}/prefs`)).data.blocked, 'blocked flag'); await expect(bob.post('/messages', { receiverId: alice.id, content: 'yo' }), 403, 'blocked cannot message')
await expect(bob.post('/reactions', { targetType: 'post', targetId: req.id }), 403, 'blocked cannot like'); await expect(alice.del(`/blocks/${bob.id}`), 200, 'unblock'); await expect(bob.post('/messages', { receiverId: alice.id, content: 'yo' }), 201, 'can message again')

console.log('transaction form + dispute + admin ruling')
const when = new Date(Date.now() + 36e5).toISOString().slice(0, 16)
await expect(bob.post('/transactions/form', { otherId: carol.id, item: 'Watch', quantity: 1, price: 900, pickup: 'Mall', deliver: 'Home', when: '2000-01-01T10:00' }), 400, 'form: past date')
const f = await expect(bob.post('/transactions/form', { otherId: carol.id, item: 'Watch', quantity: 1, price: 900, pickup: 'Mall', deliver: 'Home', when }), 201, 'form'); ok(f.travelerId === bob.id && f.requesterId === carol.id, 'sender is traveler without post')
await expect(carol.post(`/transactions/${f.id}/approve`), 403, 'unverified requester cannot approve'); await expect(admin.post(`/admin/users/${carol.id}/verify`, { flag: true }), 200, 'admin verifies carol')
await expect(carol.post(`/transactions/${f.id}/approve`), 200, 'now can approve'); await expect(carol.post(`/transactions/${f.id}/pay`, { method: 'Maya' }), 200, 'pay'); await expect(bob.post(`/transactions/${f.id}/ship`), 200, 'ship'); await expect(carol.post(`/transactions/${f.id}/dispute`), 200, 'dispute')
ok((await carol.get(`/transactions/${f.id}/payment`)).data.status === 'disputed', 'payment disputed'); await expect(carol.post(`/admin/transactions/${f.id}/resolve`, { outcome: 'refund' }), 403, 'user cannot resolve')
const pays = (await admin.get('/admin/payments')).data; ok(pays.length === 2, 'admin lists payments'); const sum = (await admin.get('/admin/payments/summary')).data; ok(sum.disputed === 900 && sum.released === 450, 'payment summary')
const resolved = await expect(admin.post(`/admin/transactions/${f.id}/resolve`, { outcome: 'refund' }), 200, 'refund'); ok(resolved.transactionStatus === 'cancelled' && resolved.paymentStatus === 'refunded', 'cancelled + refunded'); await expect(admin.post(`/admin/transactions/${f.id}/resolve`, { outcome: 'refund' }), 409, 'not twice')

console.log('reports + admin')
await expect(alice.post('/reports', { targetId: bob.id, targetType: 'user', reason: '' }), 400, 'reason required'); const rp = await expect(alice.post('/reports', { targetId: trip.id, targetType: 'post', reason: 'spam' }), 201, 'report post')
const reps = (await admin.get('/admin/reports')).data; ok(reps.find((x) => x.id === rp.id)?.targetLabel === 'Cebu to Manila', 'report label resolved'); await expect(admin.post(`/admin/reports/${rp.id}/resolve`, { decision: '' }), 400, 'decision required')
await expect(admin.post(`/admin/reports/${rp.id}/resolve`, { decision: 'warned', status: 'dismissed' }), 200, 'dismiss'); await expect(admin.post(`/admin/reports/${rp.id}/resolve`, { decision: 'again' }), 409, 'not twice')
const au = (await admin.get('/admin/users')).data; ok(au.find((x) => x.id === bob.id).rating === 5 && au.find((x) => x.id === bob.id).email, 'admin users incl. rating + email'); ok(au.every((x) => x.role === 'user'), 'admins not listed')
await expect(admin.post(`/admin/users/${alice.id}/suspend`, { flag: true }), 200, 'suspend'); await expect(alice.get('/posts'), 403, 'suspended user blocked immediately'); await expect(new Client('s').post('/auth/login', { identifier: alice.username, password: 'Passw0rd!' }), 403, 'suspended login')
await expect(admin.post(`/admin/users/${alice.id}/suspend`, { flag: false }), 200, 'reactivate'); await expect(alice.get('/posts'), 200, 'back')
await expect(admin.del(`/admin/posts/${trip.id}`), 200, 'admin removes post'); ok(!(await carol.get('/posts')).data.some((p) => p.id === trip.id), 'removed post hidden'); ok((await bob.get('/notifications')).data.some((n) => n.type === 'post_removed'), 'owner notified')
ok((await admin.get('/admin/posts')).data.some((p) => p.id === trip.id && p.status === 'removed'), 'admin still sees removed')
const logs = (await admin.get('/admin/logs')).data; ok(logs.length >= 5 && logs[0].actor && logs[0].text, 'logs')
await expect(admin.put('/admin/settings', { name: '', maintenance: false }), 400, 'settings need name'); await expect(admin.put('/admin/settings', { name: 'Pasabuy', maintenance: true }), 200, 'save settings'); ok((await admin.get('/admin/settings')).data.maintenance === true, 'settings persisted'); await admin.put('/admin/settings', { name: 'Pasabuy', maintenance: false })
const dash = await expect(admin.get('/admin/dashboard?months=6'), 200, 'dashboard'); ok(dash.totals.users >= 3 && dash.transactionsByStatus.length >= 8 && dash.registrations.length === 6, 'dashboard shape')
ok((await admin.get('/admin/stats')).data.totalUsers >= 3, 'stats')

console.log('notes')
await expect(alice.put('/notes', { text: '   ' }), 400, 'empty note'); await expect(alice.put('/notes', { text: 'x'.repeat(61) }), 400, 'note too long')
const nt = await expect(alice.put('/notes', { text: 'Going to Cebu   on  Friday' }), 200, 'post note'); ok(nt.text === 'Going to Cebu on Friday' && nt.mine, 'spaces collapsed')
await expect(alice.put('/notes', { text: 'Flying Sat' }), 200, 'replace own note'); await expect(bob.put('/notes', { text: 'Back Monday' }), 200, 'bob note')
let nl = (await carol.get('/notes')).data; ok(nl.filter((x) => [alice.id, bob.id].includes(x.userId)).length === 2 && nl.find((x) => x.userId === alice.id).text === 'Flying Sat', 'one note per user, visible to others'); ok(nl.every((x) => x.author && !x.author.email), 'author slim')
nl = (await bob.get('/notes')).data; ok(nl[0].mine && nl[0].userId === bob.id, 'my note first')
await expect(alice.post('/blocks', { otherId: carol.id }), 201, 'alice blocks carol'); ok(!(await carol.get('/notes')).data.some((x) => x.userId === alice.id), 'blocked user note hidden'); await alice.del(`/blocks/${carol.id}`)
await expect(bob.del('/notes/me'), 200, 'delete note'); ok(!(await carol.get('/notes')).data.some((x) => x.userId === bob.id), 'deleted note gone')

console.log('post delete')
await alice.post(`/posts/${req.id}/comments`, { content: 'last' }); const p2 = await expect(alice.post('/posts', { type: 'request', title: 'Gone', origin: 'A', destination: 'B', quantity: 1, budget: 1, neededDate: future(2) }), 201, 'new post')
await expect(carol.post(`/posts/${p2.id}/offers`, { proposedPrice: 5 }), 201, 'offer'); await expect(alice.del(`/posts/${p2.id}`), 200, 'owner deletes'); await expect(alice.get(`/posts/${p2.id}`), 404, 'gone'); ok((await carol.get('/offers/mine')).data.find((o) => o.postId === p2.id).status === 'rejected', 'pending offers rejected')

console.log(`\n${pass} passed, ${failed} failed`); process.exit(failed ? 1 : 0)
