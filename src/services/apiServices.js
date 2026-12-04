// MongoDB-backed implementations of every service. Same method names and results as the localStorage services,
// so no component changes: the first argument (actorId) is kept for compatibility but IGNORED, because the server
// always acts as whoever the session cookie says. Never trust a client-supplied user id.
import { api } from './http.js'

export const authService = {
  getSession: () => null, // the session comes from /auth/me (see AuthContext)
  login: (identifier, password, remember = false, adminOnly = false) => api('/auth/login', { method: 'POST', body: { identifier, password, remember, adminOnly } }).then((d) => d.user),
  register: (f) => api('/auth/register', { method: 'POST', body: f }),
  changePassword: (_id, current, next, confirm) => api('/auth/change-password', { method: 'POST', body: { current, next, confirm } }),
  deliveryOptions: () => api('/auth/delivery'),
  registerStart: (method, value) => api('/auth/register/start', { method: 'POST', body: { method, value } }),
  registerVerify: (method, value, code) => api('/auth/register/verify', { method: 'POST', body: { method, value, code } }).then((d) => d.verifyToken),
  forgotPassword: (contact) => api('/auth/forgot-password', { method: 'POST', body: { contact } }),
  verifyResetCode: (contact, code) => api('/auth/verify-reset-code', { method: 'POST', body: { contact, code } }).then((d) => d.resetToken),
  resetPassword: (contact, resetToken, password, confirm) => api('/auth/reset-password', { method: 'POST', body: { contact, resetToken, password, confirm } }),
  logout: () => api('/auth/logout', { method: 'POST' }),
}

export const userService = {
  getAll: () => api('/users/all'),
  search: (_actor, q = '', limit = 8) => api('/users', { query: { q, limit } }),
  getById: (id) => api(`/users/${id}`),
  update: (_id, _actor, patch) => api('/users/me', { method: 'PUT', body: patch }),
}

export const postService = {
  getAll: ({ type, q = '', destination = '', status = 'active', userId } = {}) => api('/posts', { query: { type, q: q.trim(), destination, status, userId } }),
  getById: (id) => api(`/posts/${id}`),
  create: (_actor, data) => api('/posts', { method: 'POST', body: data }),
  update: (id, _actor, data) => api(`/posts/${id}`, { method: 'PUT', body: data }),
  remove: (id) => api(`/posts/${id}`, { method: 'DELETE' }),
}

export const offerService = {
  create: (_actor, { postId, proposedPrice, message = '' }) => api(`/posts/${postId}/offers`, { method: 'POST', body: { proposedPrice, message } }),
  getByPost: (postId) => api(`/posts/${postId}/offers`),
  getForUser: () => api('/offers/mine'),
  cancel: (id) => api(`/offers/${id}/cancel`, { method: 'POST' }),
  reject: (id) => api(`/offers/${id}/reject`, { method: 'POST' }),
  accept: (id) => api(`/offers/${id}/accept`, { method: 'POST' }),
}

export const transactionService = {
  getAll: () => api('/transactions'),
  getForUser: (uid) => api(`/users/${uid}/transactions`),
  getBetween: (_a, b) => api(`/transactions/with/${b}`),
  getById: (id) => api(`/transactions/${id}`),
  createFromForm: (_actor, f) => api('/transactions/form', { method: 'POST', body: f }),
  act: (id, _actor, action, opts = {}) => api(`/transactions/${id}/${action}`, { method: 'POST', body: { method: opts.method } }),
  resolveDispute: (id, _admin, outcome) => api(`/admin/transactions/${id}/resolve`, { method: 'POST', body: { outcome } }),
}

export const paymentService = {
  getByTransaction: (txId) => api(`/transactions/${txId}/payment`),
  getForUser: () => api('/payments/mine'),
  getAll: () => api('/admin/payments'),
  summary: () => api('/admin/payments/summary'),
}

export const messageService = {
  getConversations: () => api('/conversations'),
  getThread: (_uid, convId) => api(`/conversations/${convId}/messages`),
  send: (_actor, receiverId, content, relatedId = null, image = '') => api('/messages', { method: 'POST', body: { receiverId, content, relatedId, image } }),
  unreadCount: () => api('/messages/unread-count').then((d) => d.count),
  getPrefs: (_uid, convId) => api(`/conversations/${convId}/prefs`),
  setPref: (_uid, convId, patch) => api(`/conversations/${convId}/prefs`, { method: 'PUT', body: patch }),
  clear: (_uid, convId) => api(`/conversations/${convId}/clear`, { method: 'POST' }),
  block: (_uid, otherId) => api('/blocks', { method: 'POST', body: { otherId } }),
  unblock: (_uid, otherId) => api(`/blocks/${otherId}`, { method: 'DELETE' }),
  isBlocked: (_a, b) => api(`/blocks/${b}`).then((d) => d.blocked),
}

export const engageService = {
  getStats: (postIds) => (postIds.length ? api('/post-stats', { query: { ids: postIds.join(',') } }) : Promise.resolve({})),
  toggleLike: (_actor, targetType, targetId) => api('/reactions', { method: 'POST', body: { targetType, targetId } }),
  getComments: (postId) => api(`/posts/${postId}/comments`),
  addComment: (_actor, postId, content, parentId = null) => api(`/posts/${postId}/comments`, { method: 'POST', body: { content, parentId } }),
  deleteComment: (_actor, commentId) => api(`/comments/${commentId}`, { method: 'DELETE' }),
}

export const notificationService = {
  getForUser: () => api('/notifications'),
  unreadCount: () => api('/notifications/unread-count').then((d) => d.count),
  markRead: (id) => api(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => api('/notifications/read-all', { method: 'POST' }),
}

export const noteService = {
  getAll: () => api('/notes'),
  save: (_actor, text, hours) => api('/notes', { method: 'PUT', body: { text, hours } }),
  remove: () => api('/notes/me', { method: 'DELETE' }),
}

export const reviewService = {
  create: (_actor, { transactionId, rating, comment = '' }) => api('/reviews', { method: 'POST', body: { transactionId, rating, comment } }),
  getForUser: (uid) => api(`/users/${uid}/reviews`),
  hasReviewed: (transactionId) => api('/reviews/has', { query: { transactionId } }).then((d) => d.reviewed),
  summary: (uid) => api(`/users/${uid}`).then((u) => ({ count: u.reviewCount, average: u.rating })),
}

export const reportService = {
  create: (_actor, { targetId, targetType, reason }) => api('/reports', { method: 'POST', body: { targetId, targetType, reason } }),
  getAll: () => api('/admin/reports'),
  resolve: (id, _admin, decision, status = 'resolved') => api(`/admin/reports/${id}/resolve`, { method: 'POST', body: { decision, status } }),
}

export const adminService = {
  stats: () => api('/admin/stats'),
  getLogs: () => api('/admin/logs'),
  setVerified: (userId, flag) => api(`/admin/users/${userId}/verify`, { method: 'POST', body: { flag } }),
  // Suspending, removing a post and ruling on a dispute all need a written reason; the server refuses without one and logs it.
  setSuspended: (userId, flag, reason = '') => api(`/admin/users/${userId}/suspend`, { method: 'POST', body: { flag, reason: typeof reason === 'string' ? reason : '' } }),
  removePost: (postId, reason = '') => api(`/admin/posts/${postId}`, { method: 'DELETE', body: { reason: typeof reason === 'string' ? reason : '' } }),
  resolveDispute: (txId, outcome, reason = '') => api(`/admin/transactions/${txId}/resolve`, { method: 'POST', body: { outcome, reason: typeof reason === 'string' ? reason : '' } }),
  overview: () => api('/admin/overview'),
  userDetail: (id) => api(`/admin/users/${id}/detail`),
  viewIdPhotos: (verificationId) => api(`/admin/verifications/${verificationId}/photos`, { method: 'POST', body: {} }), // logged server-side
  paymentsOverview: () => api('/admin/payments/overview'),
  getAllUsers: () => api('/admin/users'),
  getAllPosts: () => api('/admin/posts'),
  getAllTransactions: () => api('/admin/transactions'),
  getSettings: () => api('/admin/settings'),
  saveSettings: (s) => api('/admin/settings', { method: 'PUT', body: s }),
}

export const verificationService = {
  getMine: () => api('/verification/me'),
  submit: (_userId, f) => api('/verification', { method: 'POST', body: f }),
  getAll: () => api('/admin/verifications'),
  pendingCount: () => api('/admin/verifications/pending-count').then((d) => d.count),
  approve: (id, _admin, name) => api(`/admin/verifications/${id}/approve`, { method: 'POST', body: { name } }),
  reject: (id, _admin, reason) => api(`/admin/verifications/${id}/reject`, { method: 'POST', body: { reason } }),
}
