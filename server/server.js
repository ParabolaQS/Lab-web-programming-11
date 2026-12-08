import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { Author } from "./models/Author.js";
import { Book, GENRES } from "./models/Book.js";

const PORT = Number(process.env.PORT) || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

export const app = express();

app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  next();
});

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    exposedHeaders: ["X-Total-Count", "Location"],
  }),
);
app.use(express.json());

export function createHttpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details) error.details = details;
  return error;
}

export function assertValidObjectId(id, label = "id") {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw createHttpError(400, `Invalid ${label} format.`);
  }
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

// Routes will be mounted here.

app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
app.use((_req, res) => res.status(404).json({ error: "Not found" }));

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Malformed JSON body." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "JSON body is too large." });
  }
  if ([400, 404, 409].includes(error.status)) {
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
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await Promise.all([Author.init(), Book.init()]);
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
