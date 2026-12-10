# Assignment 10 — Reading List (MongoDB & Mongoose)

A full-stack Reading List application backed by MongoDB 8 (via Docker Compose) and Mongoose, with Express 5 and React + Vite. Books persist across restarts, reference an `Author` collection via ObjectIds (`populate`), embed tags, and support combined filtering, sorting, pagination (`X-Total-Count`), and aggregation-based statistics.

---

## Install and Run

### 1. Start MongoDB with Docker Compose

From the repository root:

```bash
docker compose up -d
```

This starts `mongo:8` bound to `127.0.0.1:27017` with a named volume `mongo_data` for persistence.

### 2. Server Setup & Seeding

Use Node.js 24 LTS:

```bash
cd server
npm ci
cp .env.example .env
npm run seed
npm start        # or: npm run dev
```

Environment variables (`server/.env.example`):

- `PORT` — HTTP port for the Express API (default `3000`)
- `CLIENT_ORIGIN` — Exact browser origin allowed by CORS (default `http://localhost:5173`)
- `MONGODB_URI` — MongoDB connection string (default `mongodb://127.0.0.1:27017/readinglist`)

All scripts load `.env` via Node's built-in `--env-file=.env` option. The server connects to MongoDB and builds indexes (`Author.init()`, `Book.init()`) before listening; if MongoDB is unreachable it exits with a non-zero status code.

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

## File Organization

- `compose.yaml` — Docker Compose definition for `mongo:8` bound to `127.0.0.1:27017` with named volume `mongo_data`.
- `server/models/toJSON.js` — Shared `toJSON` transform converting `_id` to string `id` and removing `_id` and `__v`.
- `server/models/Author.js` — `Author` schema (`name`, optional `born`, timestamps, case-insensitive unique index on `name`).
- `server/models/Book.js` — `Book` schema (`title`, `author` ref, `year`, `genre`, `read`, `rating` with custom read/range validators, embedded `tags` array with length/item rules, case-insensitive unique compound index on `(title, author)`).
- `server/seed.js` — Repeatable seed script clearing both collections and inserting 5 authors and 10 books across 5 genres, then disconnecting cleanly.
- `server/server.js` — Express 5 API with CORS (`exposedHeaders: ["X-Total-Count", "Location"]`), Authors CRUD with referential integrity check on delete, Books CRUD with find → change → `save()` validation, combined query filtering/sorting/pagination, `$facet` aggregation stats, and centralized DB error translation (`ValidationError` → `400`, `CastError` → `400`, `11000` → `409`).
- `client/src/api/request.js` — Shared Fetch wrapper with `ApiError` carrying `status` and `details`, plus header access for `X-Total-Count`.
- `client/src/api/books.js` & `client/src/api/authors.js` — Dedicated API modules for books, stats, and authors.
- `client/src/components/` — `BookForm.jsx` (author dropdown + comma-separated tags), `BookCard.jsx` (populated author name + tag chips), `Filters.jsx` (title search, author, genre, tag, read status, sort), `AuthorPanel.jsx` (add/delete authors with `409` feedback), `Stats.jsx`.
- `client/src/App.jsx` — Root UI state with confirmed mutations, validation detail display, and `X-Total-Count` pagination (automatically stepping back a page when deleting the last item on a page).

### Sorting by `rating` and Unrated Books

When sorting `GET /api/books` by `rating`, MongoDB applies its BSON type comparison order where `null` sorts **before** numeric values (`null < 1 < 2 < 3 < 4 < 5`). As a result:

- `sort=rating&order=asc` places unrated (`rating: null`) books **first**, followed by ratings 1 through 5.
- `sort=rating&order=desc` places highest-rated books (5 down to 1) **first**, and unrated (`rating: null`) books **last**.

---

## Testing Evidence

### 1. `GET /api/books` with Combined Filters & `X-Total-Count` (`200`)

```http
$ curl --include "http://localhost:3000/api/books?genre=fantasy&read=true&limit=2&page=1"
HTTP/1.1 200 OK
X-Powered-By: Express
Access-Control-Allow-Origin: http://localhost:5173
Vary: Origin
Access-Control-Expose-Headers: X-Total-Count,Location
X-Total-Count: 2
Content-Type: application/json; charset=utf-8
Content-Length: 591

[{"title":"A Wizard of Earthsea","author":{"name":"Ursula K. Le Guin","id":"6b2f87d22c77724c973eae26"},"year":1968,"genre":"fantasy","read":true,"rating":5,"tags":["classic","magic","coming-of-age"],"createdAt":"2026-12-26T09:24:34.711Z","updatedAt":"2026-12-26T09:24:34.711Z","id":"6b2f87d22c77724c973eae2b"},{"title":"Dune","author":{"name":"Frank Herbert","id":"6b2f87d22c77724c973eae27"},"year":1965,"genre":"fantasy","read":true,"rating":5,"tags":["epic","desert","classic"],"createdAt":"2026-12-26T09:24:34.711Z","updatedAt":"2026-12-26T09:24:34.711Z","id":"6b2f87d22c77724c973eae2e"}]
```

### 2. `GET /api/books/:id` with Populated Author (`200`)

```http
$ curl --include "http://localhost:3000/api/books/6b2f87d22c77724c973eae2b"
HTTP/1.1 200 OK
Access-Control-Allow-Origin: http://localhost:5173
Content-Type: application/json; charset=utf-8

{"title":"A Wizard of Earthsea","author":{"name":"Ursula K. Le Guin","id":"6b2f87d22c77724c973eae26"},"year":1968,"genre":"fantasy","read":true,"rating":5,"tags":["classic","magic","coming-of-age"],"createdAt":"2026-12-26T09:24:34.711Z","updatedAt":"2026-12-26T09:24:34.711Z","id":"6b2f87d22c77724c973eae2b"}
```

### 3. `GET /api/stats` Before Change (`200`)

```http
$ curl --include "http://localhost:3000/api/stats"
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":10,"read":6,"unread":4,"averageRating":4.67,"byGenre":{"fantasy":3,"fiction":3,"history":1,"non-fiction":1,"science":2}}
```

### 4. `POST /api/books` Creating a Book with `Location` Header (`201`)

```http
$ curl --include -X POST http://localhost:3000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"The Tombs of Atuan","author":"6b2f87d22c77724c973eae28","year":1971,"genre":"fantasy","read":true,"rating":5,"tags":["Earthsea","Classic"]}'
HTTP/1.1 201 Created
Location: /api/books/6b2f87d3dda27c04d888959d
Content-Type: application/json; charset=utf-8

{"title":"The Tombs of Atuan","author":{"name":"Carl Sagan","id":"6b2f87d22c77724c973eae28"},"year":1971,"genre":"fantasy","read":true,"rating":5,"tags":["earthsea","classic"],"createdAt":"2026-12-26T09:24:35.348Z","updatedAt":"2026-12-26T09:24:35.348Z","id":"6b2f87d3dda27c04d888959d"}
```

### 5. `GET /api/stats` After Change (`200`)

```http
$ curl --include "http://localhost:3000/api/stats"
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{"total":11,"read":7,"unread":4,"averageRating":4.71,"byGenre":{"fantasy":4,"fiction":3,"history":1,"non-fiction":1,"science":2}}
```

### 6. `POST /api/books` Invalid Body Showing `details` (`400`)

```http
$ curl --include -X POST http://localhost:3000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"","author":"6b2f87d22c77724c973eae28","year":3050,"genre":"unknown","tags":["a","b","c","d","e","f"]}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Validation failed.","details":["Book title is required.","Publication year must be an integer between 1000 and 2026.","Genre must be one of: fiction, non-fiction, science, history, fantasy, other.","A book may have at most 5 tags."]}
```

### 7. `PATCH /api/books/:id` Rating an Unread Book (`400`)

```http
$ curl --include -X PATCH http://localhost:3000/api/books/6b2f87d22c77724c973eae2d \
  -H "Content-Type: application/json" \
  -d '{"rating":4}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Validation failed.","details":["Rating is only allowed when the book is marked as read."]}
```

### 8. Malformed ID (`400`) and Well-Formed Non-Existent ID (`404`)

```http
$ curl --include "http://localhost:3000/api/books/not-an-object-id"
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Invalid book id format."}
```

```http
$ curl --include "http://localhost:3000/api/books/65f000000000000000000000"
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book not found."}
```

### 9. `POST /api/books` with Non-Existent Author ID (`400`)

```http
$ curl --include -X POST http://localhost:3000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"Orphan Book","author":"65f000000000000000000000","year":2020}'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Referenced author does not exist."}
```

### 10. `POST /api/books` Case-Insensitive Duplicate Book (`409`)

```http
$ curl --include -X POST http://localhost:3000/api/books \
  -H "Content-Type: application/json" \
  -d '{"title":"the tombs of atuan","author":"6b2f87d22c77724c973eae28","year":1971}'
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"A record with that title and author already exists."}
```

### 11. `DELETE /api/authors/:id` Author With Existing Books (`409`)

```http
$ curl --include -X DELETE http://localhost:3000/api/authors/6b2f87d22c77724c973eae28
HTTP/1.1 409 Conflict
Content-Type: application/json; charset=utf-8

{"error":"Cannot delete author because one or more books still reference them."}
```

### 12. `DELETE /api/books/:id` (`204`) Followed by Repeat Delete (`404`)

```http
$ curl --include -X DELETE http://localhost:3000/api/books/6b2f87d3dda27c04d888959d
HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
```

```http
$ curl --include -X DELETE http://localhost:3000/api/books/6b2f87d3dda27c04d888959d
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Book not found."}
```

### 13. Additional Error Hygiene: Malformed JSON (`400`), Unknown Route (`404`), Repeated Query Param (`400`)

```http
$ curl --include -X POST http://localhost:3000/api/books -H "Content-Type: application/json" -d '{"title":'
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Malformed JSON body."}

$ curl --include "http://localhost:3000/api/does-not-exist"
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{"error":"Not found"}

$ curl --include "http://localhost:3000/api/books?genre=fiction&genre=history"
HTTP/1.1 400 Bad Request
Content-Type: application/json; charset=utf-8

{"error":"Query parameter \"genre\" must not be repeated."}
```

### `mongosh` Inspection (Inside Container)

```js
$ docker compose exec mongo mongosh --quiet readinglist --eval 'printjson(db.books.findOne())'
{
  _id: ObjectId('6b2f87d22c77724c973eae2b'),
  title: 'A Wizard of Earthsea',
  author: ObjectId('6b2f87d22c77724c973eae26'),
  year: 1968,
  genre: 'fantasy',
  read: true,
  rating: 5,
  tags: [ 'classic', 'magic', 'coming-of-age' ],
  __v: 0,
  createdAt: ISODate('2026-12-26T09:24:34.711Z'),
  updatedAt: ISODate('2026-12-26T09:24:34.711Z')
}
```

In the `books` collection, `author` is stored as a raw `ObjectId` reference pointing to an `authors._id`, while `tags` is embedded directly inside the book document.

```js
$ docker compose exec mongo mongosh --quiet readinglist --eval 'printjson(db.authors.findOne())'
{
  _id: ObjectId('6b2f87d22c77724c973eae26'),
  name: 'Ursula K. Le Guin',
  born: 1929,
  __v: 0,
  createdAt: ISODate('2026-12-26T09:24:34.707Z'),
  updatedAt: ISODate('2026-12-26T09:24:34.707Z')
}
```

```js
$ docker compose exec mongo mongosh --quiet readinglist --eval 'printjson(db.books.getIndexes())'
[
  { v: 2, key: { _id: 1 }, name: '_id_' },
  {
    v: 2,
    key: { title: 1, author: 1 },
    name: 'title_1_author_1',
    unique: true,
    collation: {
      locale: 'en',
      caseLevel: false,
      caseFirst: 'off',
      strength: 2,
      numericOrdering: false,
      alternate: 'non-ignorable',
      maxVariable: 'punct',
      normalization: false,
      backwards: false,
      version: '57.1'
    }
  }
]
```

The compound index `title_1_author_1` has `unique: true` and English collation with `strength: 2`, enforcing case-insensitive uniqueness per `(title, author)` inside MongoDB itself.

---

## Reasoning Questions

1. **Persistence.** Restarting the Express server kept all 10 books and 5 authors intact because data now lives in MongoDB rather than Node memory. Running `docker compose down` followed by `docker compose up -d` also preserved all 10 books and 5 authors because `compose.yaml` mounts the named volume `mongo_data:/data/db`, which survives container removal. Running `docker compose down -v` followed by `docker compose up -d` removed the `mongo_data` volume as well, leaving `books: 0` and `authors: 0`.
2. **`unique`.** Inserting the same `(title, author)` twice (even with different casing) raised `MongoServerError` with error code `11000` (`E11000 duplicate key error ... index: title_1_author_1`). `unique` is not a Mongoose validator because checking uniqueness in JavaScript would require a separate query and suffer from race conditions; instead, MongoDB enforces it atomically via a unique index. Our `translateDatabaseError` helper inspects `error.code === 11000` and converts it into a `409 Conflict` JSON response.
3. **Update validators.** In our scratch experiment, calling `Book.findByIdAndUpdate(id, { year: 2099 })` with no options silently saved `year: 2099`, completely bypassing schema validation. Adding `{ runValidators: true }` rejected it with `ValidationError: Publication year must be an integer between 1000 and 2026.` Even with `runValidators: true`, cross-field validators like our `rating` rule (`this.read === true`) don't have access to the full document unless we load it first, which is why `PATCH` and `PUT` use find → mutate → `save()`.
4. **Not found vs invalid.** A malformed id (such as `not-an-object-id`) cannot represent a 24-character hex MongoDB ObjectId; Mongoose throws a `CastError` if passed directly to `findById`, so our API rejects it with `400 Bad Request`. A well-formed 24-character hex id (such as `65f000000000000000000000`) is valid syntax, so Mongoose executes the query cleanly and returns `null`, which our API translates to `404 Not Found`.
5. **Embedding vs referencing.** Tags are short labels owned exclusively by one book (bounded to 5 items), so embedding them avoids extra joins and returns them in one document read. Authors are shared across multiple books and edited independently, so referencing them by `ObjectId` prevents duplicating author details and keeps updates consistent. If tags later grew metadata of their own (descriptions, categories, or renaming across all books at once), referencing a `Tag` collection would make more sense.
6. **Integrity and `populate`.** When we bypassed the delete guard and removed an author directly in MongoDB, requesting the book with `.populate("author", "name")` returned `"author": null` because the referenced `ObjectId` no longer resolved to a document. Enabling `mongoose.set("debug", true)` confirmed that populating 10 books sends exactly **2** MongoDB queries (not 11): one `books.find({}, { limit: 10 })` and a single batched `authors.find({ _id: { '$in': [...] } }, { projection: { name: 1 } })`.
7. **Secrets and configuration.** Only the local `server/.env` file holds the active `MONGODB_URI`, and `.env` is listed in `.gitignore` so it is never committed. Only `server/.env.example` (with safe local placeholders) is committed; a classmate or production deployment copies it to `.env` or sets `MONGODB_URI` in the environment without modifying source code.

---

## Self-Study Notes

- **Case-insensitive title uniqueness:** Implemented via a compound MongoDB unique index `{ title: 1, author: 1 }` with `collation: { locale: "en", strength: 2 }`. Strength 2 ignores case differences while preserving base characters, and works automatically on writes without storing a redundant `normalizedTitle` field.
- **Statistics with Aggregation Pipeline (`$facet` + `$group`):** Instead of loading every book document into Node.js memory, `GET /api/stats` runs a single `Book.aggregate` pipeline using `$facet` to compute total/read/rating sums alongside per-genre counts directly inside MongoDB.
- **`mongoose.isValidObjectId` vs `mongoose.isObjectIdOrHexString`:** `isValidObjectId` returns `true` for any 12-character arbitrary string (e.g., `"twelvechars!"`) because the BSON `ObjectId` constructor accepts 12-byte strings. `isObjectIdOrHexString` strictly requires an actual `ObjectId` instance or a 24-character hexadecimal string, preventing false positives on URL params.
- **Mongoose query debugging:** Calling `mongoose.set("debug", true)` prints every MongoDB command sent by Mongoose, which verified that `.populate()` batches author lookups via `$in` rather than issuing N+1 queries.
- **Effect of `lean()`:** `.lean()` returns plain JavaScript objects instead of hydrated Mongoose documents. While faster for read-only workloads, it skips document methods, virtuals, and schema `toJSON` transforms—which would leak `_id` and `__v` unless stripped manually—so we intentionally return Mongoose documents so the shared `toJSON` transform always runs.
- **Reading MongoDB logs:** Running `docker compose logs mongo` (or `docker compose logs -f mongo`) streams MongoDB's structured JSON startup, connection, and index logs directly from the container.

---

## Challenges Faced

- **Exposing `X-Total-Count` across CORS:** Browsers hide non-safelisted response headers from `fetch()` unless the server explicitly lists them in `Access-Control-Expose-Headers`. Adding `exposedHeaders: ["X-Total-Count", "Location"]` to Express's `cors()` options made total counts readable by the React pagination controls.
- **Keeping cross-field `rating` validation accurate on partial updates:** Because `findByIdAndUpdate` does not provide the full document context to custom validators, switching both `PUT` and `PATCH` to find → assign → `save()` ensured that attempting to rate an unread book—or marking a rated book unread without clearing `rating`—is consistently caught by the Mongoose schema.
