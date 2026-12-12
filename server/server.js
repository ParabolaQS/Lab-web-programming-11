import express from "express";
import cors from "cors";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { Author } from "./models/Author.js";
import { Book, GENRES } from "./models/Book.js";
import { User } from "./models/User.js";
import { requestLogger } from "./middleware/requestLogger.js";
import { validateId } from "./middleware/validateId.js";
import { requireAuth, requireRole } from "./middleware/auth.js";

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1h";
const BCRYPT_COST = 12;
// Pre-generated bcrypt cost-12 hash used when login email is unknown to equalize response timing.
const DUMMY_PASSWORD_HASH =
  "$2b$12$w4vnttdQjgY7/EmPZbD15eYGnJxSawF6ACbTbH.6j8WOb5BrbK88e";

export function assertJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== "string" || secret.length < 32) {
    console.error(
      "FATAL: JWT_SECRET environment variable must be set and at least 32 characters long.",
    );
    process.exit(1);
  }
  return secret;
}

export const app = express();

// 1. Request logger (never logs body or Authorization header)
app.use(requestLogger);

// 2. CORS before requireAuth so browser OPTIONS preflights succeed without a token
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    exposedHeaders: ["X-Total-Count", "Location", "WWW-Authenticate"],
  }),
);

// 3. JSON body parser before routes
app.use(express.json());

export function createHttpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

export function translateDatabaseError(error) {
  if (error?.name === "ValidationError") {
    const details = Object.values(error.errors).map((e) => e.message);
    return {
      status: 400,
      body: { error: "Validation failed.", details },
    };
  }
  if (error?.name === "CastError") {
    return {
      status: 400,
      body: { error: `Invalid value for ${error.path || "id"}.` },
    };
  }
  if (error?.code === 11000) {
    const fields = Object.keys(error.keyPattern || {});
    const label = fields.length ? fields.join(" and ") : "record";
    return {
      status: 409,
      body: { error: `A record with that ${label} already exists.` },
    };
  }
  return null;
}

function requirePlainObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createHttpError(400, "Request body must be a JSON object.");
  }
  return body;
}

// 4. Public auth routes (registered BEFORE requireAuth)
app.post("/api/auth/register", async (req, res) => {
  const body = requirePlainObject(req.body);
  const { email, password } = body;

  if (typeof email !== "string" || typeof password !== "string") {
    throw createHttpError(400, "Email and password must be strings.");
  }
  if (password.length < 8) {
    throw createHttpError(400, "Password must be at least 8 characters long.");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw createHttpError(400, "Password must be at most 72 bytes.");
  }

  // Validate email format before spending CPU on bcrypt hashing.
  const preview = new User({ email, passwordHash: "pending" });
  const validationError = preview.validateSync(["email"]);
  if (validationError) {
    throw validationError;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  // Ignore any role or unexpected field in req.body; registration always creates "user".
  const user = new User({ email, passwordHash, role: "user" });
  await user.save();

  return res.status(201).json(user);
});

app.post("/api/auth/login", async (req, res) => {
  const body = requirePlainObject(req.body);
  const { email, password } = body;

  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password.length
  ) {
    throw createHttpError(400, "Email and password are required strings.");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select(
    "+passwordHash",
  );

  // Always run bcrypt.compare (against a dummy hash when user is missing) to reduce timing differences.
  const passwordOk = await bcrypt.compare(
    password,
    user ? user.passwordHash : DUMMY_PASSWORD_HASH,
  );

  if (!user || !passwordOk) {
    return res
      .status(401)
      .set("WWW-Authenticate", "Bearer")
      .json({ error: "Invalid email or password." });
  }

  const token = jwt.sign(
    { sub: user.id, role: user.role },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: JWT_EXPIRES_IN },
  );

  return res.json({ token, user });
});

// 5. Authentication protection by path prefix
app.use("/api/me", requireAuth);
app.use("/api/books", requireAuth);
app.use("/api/stats", requireAuth);
app.use("/api/authors", requireAuth);

// 6. Authenticated routes
app.get("/api/me", (req, res) => {
  return res.json(req.user);
});

// --- Authors routes ---
app.get("/api/authors", async (_req, res) => {
  const authors = await Author.find().sort({ name: 1 });
  return res.json(authors);
});

app.get("/api/authors/:id", validateId, async (req, res) => {
  const author = await Author.findById(req.params.id);
  if (!author) throw createHttpError(404, "Author not found.");
  return res.json(author);
});

app.post("/api/authors", async (req, res) => {
  const body = requirePlainObject(req.body);
  const data = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.born !== undefined) data.born = body.born;
  const author = new Author(data);
  await author.save();
  return res.status(201).location(`/api/authors/${author.id}`).json(author);
});

app.patch(
  "/api/authors/:id",
  validateId,
  requireRole("admin"),
  async (req, res) => {
    const body = requirePlainObject(req.body);
    const author = await Author.findById(req.params.id);
    if (!author) throw createHttpError(404, "Author not found.");
    if ("name" in body) author.name = body.name;
    if ("born" in body) author.born = body.born;
    await author.save();
    return res.json(author);
  },
);

app.delete(
  "/api/authors/:id",
  validateId,
  requireRole("admin"),
  async (req, res) => {
    const author = await Author.findById(req.params.id);
    if (!author) throw createHttpError(404, "Author not found.");
    // Check books of ANY user before allowing author deletion.
    const hasBooks = await Book.exists({ author: author._id });
    if (hasBooks) {
      throw createHttpError(
        409,
        "Cannot delete author because one or more books still reference them.",
      );
    }
    await author.deleteOne();
    return res.status(204).end();
  },
);

const ALLOWED_SORTS = new Set(["title", "year", "rating", "createdAt"]);

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseBooksQuery(query) {
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      throw createHttpError(400, `Query parameter "${key}" must not be repeated.`);
    }
  }

  const filter = {};

  if (query.genre !== undefined && query.genre !== "") {
    if (!GENRES.includes(query.genre)) {
      throw createHttpError(
        400,
        `Invalid genre. Expected one of: ${GENRES.join(", ")}.`,
      );
    }
    filter.genre = query.genre;
  }

  if (query.read !== undefined && query.read !== "") {
    if (query.read !== "true" && query.read !== "false") {
      throw createHttpError(400, 'Query parameter "read" must be "true" or "false".');
    }
    filter.read = query.read === "true";
  }

  if (query.author !== undefined && query.author !== "") {
    if (!mongoose.isObjectIdOrHexString(query.author)) {
      throw createHttpError(400, 'Query parameter "author" must be a valid id.');
    }
    filter.author = query.author;
  }

  if (query.tag !== undefined && query.tag !== "") {
    const normalizedTag = String(query.tag).trim().toLowerCase();
    if (!normalizedTag || normalizedTag.length > 20) {
      throw createHttpError(400, 'Query parameter "tag" must be 1 to 20 characters.');
    }
    filter.tags = normalizedTag;
  }

  if (query.q !== undefined && query.q !== "") {
    const trimmed = String(query.q).trim();
    if (trimmed) {
      filter.title = { $regex: escapeRegex(trimmed), $options: "i" };
    }
  }

  let sort = "createdAt";
  if (query.sort !== undefined && query.sort !== "") {
    if (!ALLOWED_SORTS.has(query.sort)) {
      throw createHttpError(
        400,
        "Invalid sort field. Expected title, year, rating or createdAt.",
      );
    }
    sort = query.sort;
  }

  let order = "asc";
  if (query.order !== undefined && query.order !== "") {
    if (query.order !== "asc" && query.order !== "desc") {
      throw createHttpError(400, 'Query parameter "order" must be "asc" or "desc".');
    }
    order = query.order;
  }

  let limit = 10;
  if (query.limit !== undefined && query.limit !== "") {
    if (!/^\d+$/.test(String(query.limit))) {
      throw createHttpError(400, 'Query parameter "limit" must be an integer between 1 and 50.');
    }
    limit = Number(query.limit);
    if (limit < 1 || limit > 50) {
      throw createHttpError(400, 'Query parameter "limit" must be between 1 and 50.');
    }
  }

  let page = 1;
  if (query.page !== undefined && query.page !== "") {
    if (!/^\d+$/.test(String(query.page))) {
      throw createHttpError(400, 'Query parameter "page" must be a positive integer.');
    }
    page = Number(query.page);
    if (page < 1) {
      throw createHttpError(400, 'Query parameter "page" must be at least 1.');
    }
  }

  return { filter, sort, dir: order === "desc" ? -1 : 1, limit, page };
}

async function assertAuthorExists(authorId) {
  if (authorId === undefined || authorId === null || authorId === "") {
    return;
  }
  if (!mongoose.isObjectIdOrHexString(authorId)) {
    throw createHttpError(400, "Referenced author id is invalid.");
  }
  const exists = await Author.exists({ _id: authorId });
  if (!exists) {
    throw createHttpError(400, "Referenced author does not exist.");
  }
}

function assertTagsArrayIfProvided(body) {
  if (body.tags !== undefined && !Array.isArray(body.tags)) {
    throw createHttpError(400, "Tags must be an array of strings.");
  }
}

// --- Books routes (owner-only) ---
app.get("/api/books", async (req, res) => {
  const { filter, sort, dir, limit, page } = parseBooksQuery(req.query);
  const ownerFilter = { ...filter, owner: req.user._id };
  const [books, total] = await Promise.all([
    Book.find(ownerFilter)
      .populate("author", "name")
      .sort({ [sort]: dir, _id: dir })
      .skip((page - 1) * limit)
      .limit(limit),
    Book.countDocuments(ownerFilter),
  ]);
  res.set("X-Total-Count", String(total));
  return res.json(books);
});

app.get("/api/books/:id", validateId, async (req, res) => {
  const book = await Book.findOne({
    _id: req.params.id,
    owner: req.user._id,
  }).populate("author", "name");
  if (!book) throw createHttpError(404, "Book not found.");
  return res.json(book);
});

app.post("/api/books", async (req, res) => {
  const body = requirePlainObject(req.body);
  assertTagsArrayIfProvided(body);
  await assertAuthorExists(body.author);

  // Owner is always assigned by the server from the authenticated user; req.body.owner is ignored.
  const book = new Book({
    owner: req.user._id,
    title: body.title,
    author: body.author,
    year: body.year,
    ...(body.genre !== undefined ? { genre: body.genre } : {}),
    ...(body.read !== undefined ? { read: body.read } : {}),
    ...(body.rating !== undefined ? { rating: body.rating } : {}),
    ...(body.tags !== undefined ? { tags: body.tags } : {}),
  });

  await book.save();
  await book.populate("author", "name");
  return res.status(201).location(`/api/books/${book.id}`).json(book);
});

app.put("/api/books/:id", validateId, async (req, res) => {
  const body = requirePlainObject(req.body);
  assertTagsArrayIfProvided(body);

  const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
  if (!book) throw createHttpError(404, "Book not found.");

  await assertAuthorExists(body.author);

  book.title = body.title;
  book.author = body.author;
  book.year = body.year;
  book.genre = body.genre !== undefined ? body.genre : "other";
  book.read = body.read !== undefined ? body.read : false;
  book.rating = body.rating !== undefined ? body.rating : null;
  book.tags = body.tags !== undefined ? body.tags : [];

  await book.save();
  await book.populate("author", "name");
  return res.json(book);
});

app.patch("/api/books/:id", validateId, async (req, res) => {
  const body = requirePlainObject(req.body);
  assertTagsArrayIfProvided(body);

  const book = await Book.findOne({ _id: req.params.id, owner: req.user._id });
  if (!book) throw createHttpError(404, "Book not found.");

  if ("author" in body) {
    await assertAuthorExists(body.author);
  }

  for (const field of ["title", "author", "year", "genre", "read", "rating", "tags"]) {
    if (field in body) {
      book[field] = body[field];
    }
  }

  await book.save();
  await book.populate("author", "name");
  return res.json(book);
});

app.delete("/api/books/:id", validateId, async (req, res) => {
  const deleted = await Book.findOneAndDelete({
    _id: req.params.id,
    owner: req.user._id,
  });
  if (!deleted) throw createHttpError(404, "Book not found.");
  return res.status(204).end();
});

// --- Statistics route (caller's own books only) ---
app.get("/api/stats", async (req, res) => {
  const [result] = await Book.aggregate([
    { $match: { owner: req.user._id } },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              read: { $sum: { $cond: ["$read", 1, 0] } },
              ratingSum: {
                $sum: {
                  $cond: [{ $ne: ["$rating", null] }, "$rating", 0],
                },
              },
              ratingCount: {
                $sum: {
                  $cond: [{ $ne: ["$rating", null] }, 1, 0],
                },
              },
            },
          },
        ],
        byGenre: [
          { $group: { _id: "$genre", count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]);

  const summary = result?.summary?.[0];
  const total = summary?.total ?? 0;
  const read = summary?.read ?? 0;
  const unread = total - read;
  const averageRating =
    summary && summary.ratingCount > 0
      ? Number((summary.ratingSum / summary.ratingCount).toFixed(2))
      : null;

  const byGenre = {};
  for (const entry of result?.byGenre ?? []) {
    if (entry.count > 0) {
      byGenre[entry._id] = entry.count;
    }
  }

  return res.json({ total, read, unread, averageRating, byGenre });
});

// 7. 404 fallback for unknown API routes
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
app.use((_req, res) => res.status(404).json({ error: "Not found" }));

// 8. Central four-parameter error-handling middleware
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON body." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "JSON body is too large." });
  }
  if ([400, 401, 403, 404, 409].includes(error.status)) {
    const payload = { error: error.message };
    if (error.details) payload.details = error.details;
    return res.status(error.status).json(payload);
  }
  const translated = translateDatabaseError(error);
  if (translated) {
    return res.status(translated.status).json(translated.body);
  }
  console.error(error);
  return res.status(500).json({ error: "Something went wrong" });
});

export async function startServer() {
  assertJwtSecret();
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([User.init(), Author.init(), Book.syncIndexes()]);
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error.message);
    process.exit(1);
  }

  return app.listen(PORT, () => {
    console.log(`Reading List API listening on http://localhost:${PORT}`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startServer();
}
