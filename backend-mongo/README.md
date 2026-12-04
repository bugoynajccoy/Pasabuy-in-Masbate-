# backend-mongo: Node.js + Express + MongoDB API for the whole app

Every React feature (auth, posts, offers, transactions + simulated payments, chat, likes/comments, notifications, reviews,
reports, ID verification, admin tools and dashboard charts) is served from here and stored in MongoDB.

## Run
1. MongoDB: local `mongod`, or a MongoDB Atlas URI.
2. `cd backend-mongo && cp .env.example .env`, then set `MONGODB_URI`, a long random `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
3. `npm install && npm run seed && npm run dev` (API on :4100; the admin from `.env` is created on first start).
   `npm run seed -- --reset` wipes users (not admins), posts, transactions and everything else first.
   `npm run refresh-demo` gives the existing demo accounts real-looking names, usernames and profile pictures and their posts photos, in place (use `-- --dry` to preview first). Needs internet to show the photos.
4. Frontend (project root): `.env` has `VITE_API_BASE_URL=/api`; `npm run dev` proxies `/api` to :4100. Empty value = localStorage demo mode.
Demo logins after seeding: admin (from `.env`), jake.b / jerume.a / bugoyna.jccoy with `User@123`.

## Collections
users, posts, offers, transactions, payments (one hold per transaction, unique index), messages, chatprefs, blocks, reactions,
comments, reviews, reports, verifications (ID photos only while pending), notifications, logs, settings, activities (powers "Monthly platform usage").

## Endpoints (all under /api; JWT in an httpOnly cookie; the server always acts as the logged-in user)
| Area | Routes |
|---|---|
| auth | POST /auth/register, /login, /logout, /change-password; GET /auth/me |
| users | GET /users?q, /users/all, /users/:id, /users/:id/transactions, /users/:id/reviews, /users/:id/presence; PUT /users/me; POST /presence |
| posts | GET/POST /posts, GET/PUT/DELETE /posts/:id |
| offers | POST/GET /posts/:id/offers, GET /offers/mine, POST /offers/:id/accept\|reject\|cancel |
| transactions | GET /transactions, /transactions/with/:otherId, /transactions/:id, /transactions/:id/payment; POST /transactions/form, /transactions/:id/approve\|cancel\|pay{method}\|ship\|deliver\|confirm\|dispute; GET /payments/mine |
| chat | GET /conversations, /conversations/:id/messages, /messages/unread-count; POST /messages; GET/PUT /conversations/:id/prefs; POST /conversations/:id/clear; GET/POST/DELETE /blocks |
| social | GET /post-stats?ids; POST /reactions; GET/POST /posts/:id/comments; DELETE /comments/:id |
| other | GET /notifications, /notifications/unread-count; POST /notifications/read-all, /notifications/:id/read; POST /reviews; GET /reviews/has; POST /reports |
| notes | GET /notes; PUT /notes {text} (max 60 chars, lasts 24 h, one per user); DELETE /notes/me |
| verification | GET /verification/me; POST /verification |
| admin (role=admin, checked on every request) | GET /admin/dashboard, /stats, /users, /posts, /transactions, /payments, /payments/summary, /reports, /logs, /settings, /verifications, /verifications/pending-count; POST /admin/users/:id/verify\|suspend, /admin/transactions/:id/resolve, /admin/reports/:id/resolve, /admin/verifications/:id/approve\|reject; DELETE /admin/posts/:id; PUT /admin/settings |

## Behaviour worth knowing
- Passwords: bcrypt. Role and suspension are re-read from MongoDB on every request. Login is limited to 10 tries / 15 min per IP + account.
- Transaction moves are conditional updates, so two simultaneous taps (double Pay, double Accept) cannot both win.
- Payments are SIMULATED. A job releases holds 48 h after delivery when the requester stays silent (checked every minute).
- Live updates are polling (the React hooks refresh every few seconds and right after any write); there is no Socket.IO in this backend.
- Post photos and avatars are stored as small data URLs inside documents. For heavy traffic move them to object storage (S3/GridFS).
- Not done: maintenance mode is saved but not enforced; sign-up and password reset use a 6-digit code sent by email (SMTP_* in .env, needs `npm install` for nodemailer) or by SMS (SEMAPHORE_API_KEY in .env); no helmet/CSRF token (cookie is SameSite=lax; serve over HTTPS in production).

## Tests (real MongoDB, throwaway database!)
    MONGODB_URI=mongodb://127.0.0.1:27017/pasabuy_test npm start      # in one terminal
    API=http://localhost:4100/api node tests/api.test.mjs             # 201 checks on routes and rules
    API=http://localhost:4100/api node ../tools/api-services.test.mjs # 47 checks on the React service wrappers
Both create real data; never point them at production.

Performance notes: responses are gzip-compressed (`compression` package, so run `npm install` after updating), and `GET /api/posts` returns the 50 newest posts by default (a profile or an admin `status=all` request gets up to 300; `?limit=` overrides, max 300).
