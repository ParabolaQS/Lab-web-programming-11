# Assignment 11 — Reading List (Multi-User Authentication & Authorization)

A multi-user Reading List built with Node.js 24 LTS, Express 5, Mongoose, `bcrypt`, `jsonwebtoken`, React 19, Context, and React Router. Users register and sign in with JWTs (`Authorization: Bearer`), manage only their own books and statistics, share a common author catalogue, and rely on administrators for editing or deleting authors.

---

## Install and Run

### 1. Start MongoDB with Docker Compose

From the repository root:

```bash
docker compose up -d
```

### 2. Server Setup, Seeding & Admin Creation

```bash
cd server
npm ci
cp .env.example .env
```

Generate a strong random `JWT_SECRET` (at least 32 characters) and place it in `server/.env` along with `SEED_PASSWORD`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`:

```bash
node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
```

Environment variables (`server/.env.example`):

- `PORT` — Express server port (default `3000`)
- `CLIENT_ORIGIN` — Exact React origin for CORS (default `http://localhost:5173`)
- `MONGODB_URI` — MongoDB connection string (default `mongodb://127.0.0.1:27017/readinglist`)
- `JWT_SECRET` — Required signing secret (minimum 32 characters; server exits non-zero if missing or shorter)
- `JWT_EXPIRES_IN` — Token lifetime (default `1h`)
- `SEED_PASSWORD` — Password used by `npm run seed`
- `ADMIN_EMAIL` & `ADMIN_PASSWORD` — Credentials used by `npm run seed-admin`

Seed the database and start the server:

```bash
npm run seed          # seeds alice@example.com, bob@example.com, admin@example.com, authors & books
npm run seed-admin    # creates or replaces the single administrator from ADMIN_EMAIL / ADMIN_PASSWORD
npm start             # or: npm run dev
```

All scripts use Node's built-in `--env-file=.env` option (no `dotenv`).

### 3. Client Setup

```bash
cd client
npm ci
cp .env.example .env
npm run dev -- --port 5173 --strictPort
```

Environment variable (`client/.env.example`):

- `VITE_API_URL` — Base URL of the Express API (default `http://localhost:3000`)

---

## File Organization & Middleware Order

### File Organization

- `compose.yaml` — Local `mongo:8` database service bound to `127.0.0.1:27017` with named volume `mongo_data`.
- `server/models/toJSON.js` — Shared `toJSON` transform converting `_id` to `id` and stripping `_id`, `__v`, and `passwordHash`.
- `server/models/User.js` — `User` schema (`email` unique/lowercase, `passwordHash` with `select: false`, `role`: `user` | `admin`).
- `server/models/Book.js` — `Book` schema with required `owner` reference and per-owner case-insensitive unique compound index `(owner, title, author)`.
- `server/models/Author.js` — Shared `Author` schema.
- `server/middleware/requestLogger.js` — Logs method, URL, status code, and duration on `res.on("finish")` without ever logging request bodies or `Authorization` headers.
- `server/middleware/validateId.js` — Rejects malformed `:id` params with `400` before route handlers run.
- `server/middleware/auth.js` — `requireAuth` (verifies `Bearer` HS256 JWT, loads user, sets `req.user`, sends `401` + `WWW-Authenticate: Bearer` on client auth failures, passes DB errors to `next(err)`) and `requireRole(...roles)` (`403` when `req.user.role` is not permitted).
- `server/server.js` — Express 5 app with startup `JWT_SECRET` check, public auth routes, prefix-protected resource routes, owner-scoped queries/stats, and central error handling.
- `server/seed.js` & `server/seed-admin.js` — Multi-user seed script and admin provisioning script using `bcrypt` (cost 12).
- `client/src/api/` — `request.js` (attaches `Authorization: Bearer`, invokes registered 401 expiry callback), `auth.js`, `books.js`, `authors.js`.
- `client/src/AuthContext.jsx` & `client/src/ProtectedRoute.jsx` — Session context persisted in `localStorage` (token + user only; hydrated synchronously before first request) and route guard preserving destination after login.
- `client/src/pages/` — `LoginPage.jsx` (sign-in/register toggle + error/expiry display) and `BooksPage.jsx` (signed-in email/role bar, logout, personal books, shared authors).
- `client/src/components/AuthorPanel.jsx` — Shared author list + add form, showing edit/delete buttons only to administrators.

### Middleware Registration Order

1. **`requestLogger`** — Registered first so every request (including CORS preflights, auth failures, and 404s) has its final status and total duration logged when `finish` fires.
2. **`cors`** — Registered before `requireAuth` so cross-origin `OPTIONS` preflights succeed without a token and error responses (`401`/`403`/`404`) still carry `Access-Control-Allow-Origin`.
3. **`express.json()`** — Parses JSON bodies before public auth routes and protected routes run, and turns malformed JSON into an error handled by the error middleware.
4. **Public routes (`POST /api/auth/register`, `POST /api/auth/login`)** — Registered before `requireAuth` so unauthenticated visitors can create accounts and sign in.
5. **Prefix-level `requireAuth` (`/api/me`, `/api/books`, `/api/stats`, `/api/authors`)** — Protects every current and future endpoint under those prefixes automatically.
6. **Route-level `validateId` and `requireRole("admin")`** — Rejects invalid ObjectIds (`400`) and enforces admin-only access (`403`) on `PATCH`/`DELETE /api/authors/:id` after `req.user` is populated.
7. **`404` fallback (`/api` and catch-all)** — Ensures unmatched API URLs always return JSON rather than Express's default HTML page.
8. **Four-parameter error middleware** — Registered last to translate malformed JSON, HTTP errors, Mongoose validation/cast/duplicate errors, and unexpected failures (`500`) into consistent JSON.

---

## Testing Evidence

### 1. `POST /api/auth/register` (`201`, no hash) & Forged `"role": "admin"` Ignored (`201`, `role: "user"`)

```http
$ curl --include -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"carol@example.com","password":"CarolPassword123!"}'
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"email":"carol@example.com","role":"user","createdAt":"2026-12-26T09:31:10.933Z","updatedAt":"2026-12-26T09:31:10.933Z","id":"6b2f895ec1a9bd49a1b52a55"}
```

```http
$ curl --include -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"dave@example.com","password":"DavePassword123!","role":"admin"}'
HTTP/1.1 201 Created
Content-Type: application/json; charset=utf-8

{"email":"dave@example.com","role":"user","createdAt":"2026-12-26T09:31:11.094Z","updatedAt":"2026-12-26T09:31:11.094Z","id":"6b2f895fc1a9bd49a1b52a57"}
```

### 2. Duplicate Email (`409`) & Invalid Email / Too-Short Password (`400`)

```http
$ curl --include -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"CAROL@EXAMPLE.COM","password":"AnotherPassword123!"}'
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"A record with that email already exists."}
```

```http
$ curl --include -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"not-an-email","password":"ValidPassword123!"}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Validation failed.","details":["Email must be a valid email address."]}
```

```http
$ curl --include -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"short@example.com","password":"short"}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Password must be at least 8 characters long."}
```

### 3. Login Success (`200`), Wrong Password (`401`), and Unknown Email (`401`)

```http
$ curl --include -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ALICE@example.com","password":"SeedPassword123!"}'
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"token":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2YjJmODk1ZGJkZGI2NDcxYTE3Y2U2OWQiLCJyb2xlIjoidXNlciIsImlhdCI6MTc5ODI3NzQ3MSwiZXhwIjoxNzk4MjgxMDcxfQ.aUYEvqp7F_sqeg-afyuYbYyboZ8oX90AB9-HMQjK39E","user":{"email":"alice@example.com","role":"user","createdAt":"2026-12-26T09:31:09.850Z","updatedAt":"2026-12-26T09:31:09.850Z","id":"6b2f895dbddb6471a17ce69d"}}
```

```http
$ curl --include -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"alice@example.com","password":"WrongPassword999!"}'
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Invalid email or password."}
```

```http
$ curl --include -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"nobody@example.com","password":"WrongPassword999!"}'
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Invalid email or password."}
```

### 4. `GET /api/me` With Valid Token (`200`) & Without Token (`401`)

```http
$ curl --include http://localhost:3000/api/me -H "Authorization: Bearer $ALICE_TOKEN"
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"email":"alice@example.com","role":"user","createdAt":"2026-12-26T09:31:09.850Z","updatedAt":"2026-12-26T09:31:09.850Z","id":"6b2f895dbddb6471a17ce69d"}
```

```http
$ curl --include http://localhost:3000/api/me
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

### 5. Tampered Token (`401`) & Expired Token (`401`)

- **Tampered token:** Base64url-decoded Alice's JWT payload, changed `"role": "user"` to `"role": "admin"`, re-encoded the payload, and kept the original header and signature unchanged.
- **Expired token:** Signed a token for Alice using `jwt.sign({ sub: aliceId, role: "user" }, JWT_SECRET, { algorithm: "HS256", expiresIn: "1s" })` and waited 2 seconds before sending it.

```http
$ curl --include http://localhost:3000/api/me -H "Authorization: Bearer $TAMPERED_TOKEN"
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

```http
$ curl --include http://localhost:3000/api/me -H "Authorization: Bearer $EXPIRED_TOKEN"
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer
Content-Type: application/json; charset=utf-8

{"error":"Authentication required."}
```

### 6. Accessing Another User's Book (`404`)

Bob requests Alice's book ID (`6b2f895dbddb6471a17ce6a6`):

```http
$ curl --include http://localhost:3000/api/books/6b2f895dbddb6471a17ce6a6 -H "Authorization: Bearer $BOB_TOKEN"
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book not found."}
```

### 7. Creating a Book with Forged `owner` in Body (Server Assigns Caller as Owner)

Alice (`6b2f895dbddb6471a17ce69d`) sends `"owner": "6b2f895dbddb6471a17ce69e"` (Bob's ID); the response shows `owner` is Alice's ID:

```http
$ curl --include -X POST http://localhost:3000/api/books \
  -H "Authorization: Bearer $ALICE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Earthsea Notes","author":"6b2f895dbddb6471a17ce6a0","year":1972,"genre":"fantasy","owner":"6b2f895dbddb6471a17ce69e"}'
HTTP/1.1 201 Created
Location: /api/books/6b2f8962c1a9bd49a1b52a5b
Content-Type: application/json; charset=utf-8

{"title":"Earthsea Notes","author":{"name":"Ursula K. Le Guin","id":"6b2f895dbddb6471a17ce6a0"},"owner":"6b2f895dbddb6471a17ce69d","year":1972,"genre":"fantasy","read":false,"rating":null,"tags":[],"createdAt":"2026-12-26T09:31:14.361Z","updatedAt":"2026-12-26T09:31:14.361Z","id":"6b2f8962c1a9bd49a1b52a5b"}
```

### 8. Normal User Deleting an Author (`403`) vs Administrator (`204` & `409`)

```http
# Normal user (Alice) attempting to delete Stanislaw Lem:
$ curl --include -X DELETE http://localhost:3000/api/authors/6b2f895dbddb6471a17ce6a5 -H "Authorization: Bearer $ALICE_TOKEN"
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8

{"error":"Forbidden: insufficient permissions."}

# Admin deleting Stanislaw Lem (no books):
$ curl --include -X DELETE http://localhost:3000/api/authors/6b2f895dbddb6471a17ce6a5 -H "Authorization: Bearer $ADMIN_TOKEN"
HTTP/1.1 204 No Content

# Admin deleting Ursula K. Le Guin (still referenced by books):
$ curl --include -X DELETE http://localhost:3000/api/authors/6b2f895dbddb6471a17ce6a0 -H "Authorization: Bearer $ADMIN_TOKEN"
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"Cannot delete author because one or more books still reference them."}
```

### 9. Per-User `GET /api/stats` (Alice vs Bob)

```http
# Alice's stats:
$ curl --include http://localhost:3000/api/stats -H "Authorization: Bearer $ALICE_TOKEN"
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":7,"read":4,"unread":3,"averageRating":4.75,"byGenre":{"fantasy":2,"fiction":3,"history":1,"science":1}}

# Bob's stats:
$ curl --include http://localhost:3000/api/stats -H "Authorization: Bearer $BOB_TOKEN"
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":4,"read":2,"unread":2,"averageRating":3.5,"byGenre":{"fantasy":2,"non-fiction":1,"science":1}}
```

### `mongosh` Inspection (Inside Container)

```js
$ docker compose exec mongo mongosh --quiet readinglist --eval 'printjson(db.users.findOne())'
{
  _id: ObjectId('6b2f895dbddb6471a17ce69d'),
  email: 'alice@example.com',
  passwordHash: '$2b$12$7WBaLzdW/9GhuwSzxwZatOj4bOBmzUPpWFO1LfZbih4vtMf9yezUa',
  role: 'user',
  __v: 0,
  createdAt: ISODate('2026-12-26T09:31:09.850Z'),
  updatedAt: ISODate('2026-12-26T09:31:09.850Z')
}
```

`users` stores only the salted bcrypt `passwordHash` (cost 12), lowercase `email`, `role`, and timestamps—there is **no** plaintext `password` field anywhere in MongoDB.

```js
$ docker compose exec mongo mongosh --quiet readinglist --eval 'printjson(db.books.findOne())'
{
  _id: ObjectId('6b2f895dbddb6471a17ce6a6'),
  title: 'A Wizard of Earthsea',
  author: ObjectId('6b2f895dbddb6471a17ce6a0'),
  owner: ObjectId('6b2f895dbddb6471a17ce69d'),
  year: 1968,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'classic', 'magic', 'coming-of-age' ],
  __v: 0,
  createdAt: ISODate('2026-12-26T09:31:09.856Z'),
  updatedAt: ISODate('2026-12-26T09:31:09.856Z')
}
```

Both `author` and `owner` are stored as raw `ObjectId` references pointing to `authors._id` and `users._id` respectively.

### CORS `OPTIONS` Preflight Evidence

When the browser on `http://localhost:5173` issues `GET /api/books` carrying an `Authorization: Bearer ...` header, `Authorization` is not a CORS-safelisted header, so the browser first sends an `OPTIONS` preflight without credentials or token. Because `cors` runs before `requireAuth`, Express replies `204 No Content` with `Access-Control-Allow-Origin: http://localhost:5173` and `Access-Control-Allow-Headers: authorization`:

```http
$ curl --include -X OPTIONS http://localhost:3000/api/books \
  -H "Origin: http://localhost:5173" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization"
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin, Access-Control-Request-Headers
Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE
Access-Control-Allow-Headers: authorization
Access-Control-Expose-Headers: X-Total-Count,Location,WWW-Authenticate
Content-Length: 0
```

---

## Reasoning Questions

1. **Order.** When `cors` is registered *after* `requireAuth`, the browser's `OPTIONS /api/books` preflight request hits `requireAuth` first. Because preflights carry no `Authorization` header, `requireAuth` rejects the `OPTIONS` request with `401 Unauthorized` before `cors` can attach `Access-Control-Allow-Origin`, causing the browser console to block the entire request with a CORS preflight failure and never send the actual `GET`.
2. **Hashing.** SHA-256 is designed to be ultra-fast and unsalted, allowing GPUs to test billions of password guesses per second against a leaked database, whereas `bcrypt` embeds a random salt and uses an intentionally expensive Blowfish key setup. Measured on this machine, `bcrypt.hash` took **41.4 ms** at cost 10, **151.6 ms** at cost 12, and **608.4 ms** at cost 14 (~15× slower than cost 10). That slows brute-force attackers dramatically, while pushing cost too high (like 14) would tie up login CPU under concurrent traffic—making cost 12 a balanced choice.
3. **Tampering.** Changing `role` from `"user"` to `"admin"` in the base64url payload without recomputing the HMAC signature caused `jwt.verify` to throw `JsonWebTokenError: invalid signature`, so our API returned `401 Unauthorized`. Calling `jwt.decode` on the exact same tampered token returned `{"sub":"...","role":"admin",...}` without checking any signature at all, which is why `jwt.decode` must never be used for authentication or authorization decisions.
4. **Status codes.** `401 Unauthorized`: calling `GET /api/me` without a valid Bearer token (`403` would imply the caller is authenticated, and `404` would hide that the route exists). `403 Forbidden`: a logged-in normal user (`alice`) calling `DELETE /api/authors/:id` (`401` is wrong because Alice *is* authenticated, and `404` would falsely imply the shared author does not exist). `404 Not Found`: Bob requesting Alice's book ID via `GET /api/books/:id` (`403` would leak that another user owns that book ID, and `401` is wrong because Bob is authenticated).
5. **Login messages.** Both wrong password and unknown email return the exact same `401 Unauthorized` status, `WWW-Authenticate: Bearer` header, and `{"error":"Invalid email or password."}` body. Across 5 measured runs each, wrong-password took `0.150s–0.162s` and unknown-email took `0.150s–0.162s` because we run `bcrypt.compare` against a dummy cost-12 hash when the user does not exist; without that dummy comparison, an attacker could distinguish existing emails by noticing ~150 ms responses vs ~2 ms responses (and registration `409` responses can still reveal registered emails unless mitigated separately).
6. **Logout.** After clicking Log out in the React client, sending the previously issued token with `curl` to `GET /api/me` still returns `200 OK` because JWTs are stateless and self-contained until their `exp` timestamp passes; logging out only removes the token from `localStorage`. Real server-side invalidation would require a server-side denylist/revocation store (e.g., Redis keyed by JWT `jti` until expiry) or short-lived access tokens paired with revocable refresh tokens stored in a database.
7. **Token storage.** The client stores the JWT in `localStorage`, which makes it readable by any JavaScript running on the origin—meaning a Cross-Site Scripting (XSS) vulnerability could exfiltrate the token. Moving the token into an `httpOnly` cookie prevents JavaScript from reading it (protecting against token theft via XSS), but introduces Cross-Site Request Forgery (CSRF) risk because browsers attach cookies automatically to cross-site requests unless mitigated with `SameSite` flags and CSRF tokens.

---

## Self-Study Notes

- **Why `bcrypt` enforces a 72-byte limit:** The Blowfish cipher underlying `bcrypt` only uses the first **72 bytes** (not characters—multi-byte UTF-8 characters take 2–4 bytes) of the input key and silently truncates anything beyond byte 72. Enforcing `Buffer.byteLength(password, "utf8") <= 72` during registration prevents two different long passwords that share a 72-byte prefix from matching the same hash.
- **Timing equalization with a dummy hash:** When a login email is not found in MongoDB, comparing the submitted password against a pre-generated cost-12 dummy bcrypt hash keeps the response duration (~155 ms) practically identical to a wrong-password check, preventing timing-based account enumeration.
- **Generating a strong random secret with `node:crypto`:** `crypto.randomBytes(32).toString("hex")` produces 256 bits (64 hex characters) of cryptographically strong randomness suitable for HS256 JWT signing.
- **`jwt.verify` options and error classes:** Pinning `{ algorithms: ["HS256"] }` defeats algorithm-confusion attacks (such as `alg: "none"` or RSA-to-HMAC confusion). Invalid or tampered tokens raise `JsonWebTokenError` and expired tokens raise `TokenExpiredError`, both mapped to a generic `401` in `requireAuth`.
- **`WWW-Authenticate` header:** Per RFC 9110 / RFC 6750, `401 Unauthorized` responses must include a `WWW-Authenticate` challenge header (`WWW-Authenticate: Bearer`) informing clients which authentication scheme is required.
- **Producing expired tokens for testing:** Signing a token with `expiresIn: "1s"` and waiting 2 seconds reliably exercises `TokenExpiredError` without waiting an hour.
- **Refresh tokens (concept):** Short-lived access tokens (e.g., 5–15 minutes) limit damage if stolen, while a longer-lived refresh token stored server-side (and rotated on use) lets clients request fresh access tokens and lets the server revoke sessions immediately on logout or compromise.

---

## Challenges Faced

- **Migrating the `Book` unique index from Assignment 10 to per-owner uniqueness:** Simply defining the new `(owner, title, author)` index leaves the old Assignment 10 `(title, author)` index in MongoDB unless dropped. Calling `Book.syncIndexes()` at startup and in `seed.js` automatically drops obsolete indexes and builds the new per-owner compound index cleanly.
- **Preventing a race condition on page reload in React:** Storing the token in `localStorage` and setting it inside `useEffect` happens *after* child `useEffect` hooks fetch `/api/books`. Hydrating the stored token into `src/api/request.js` synchronously at module initialization guarantees the very first request on a refreshed page already carries `Authorization: Bearer`.
