import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { Author } from "./models/Author.js";
import { Book } from "./models/Book.js";
import { User } from "./models/User.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";
const SEED_PASSWORD = process.env.SEED_PASSWORD;
const BCRYPT_COST = 12;

if (
  typeof SEED_PASSWORD !== "string" ||
  SEED_PASSWORD.length < 8 ||
  Buffer.byteLength(SEED_PASSWORD, "utf8") > 72
) {
  console.error(
    "ERROR: SEED_PASSWORD environment variable must be set (8 characters to 72 bytes).",
  );
  process.exit(1);
}

const SEED_AUTHORS = [
  { name: "Ursula K. Le Guin", born: 1929 },
  { name: "Frank Herbert", born: 1920 },
  { name: "Carl Sagan", born: 1934 },
  { name: "Yuval Noah Harari", born: 1976 },
  { name: "Octavia E. Butler", born: 1947 },
  { name: "Stanislaw Lem", born: 1921 },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await Book.deleteMany({});
    await Author.deleteMany({});
    await User.deleteMany({});
    await Promise.all([User.init(), Author.init(), Book.syncIndexes()]);

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, BCRYPT_COST);

    const [alice, bob, admin] = await User.insertMany([
      { email: "alice@example.com", passwordHash, role: "user" },
      { email: "bob@example.com", passwordHash, role: "user" },
      { email: "admin@example.com", passwordHash, role: "admin" },
    ]);

    const authors = await Author.insertMany(SEED_AUTHORS);
    const byName = Object.fromEntries(authors.map((a) => [a.name, a._id]));

    const books = [
      // Alice's books (6 books)
      {
        owner: alice._id,
        title: "A Wizard of Earthsea",
        author: byName["Ursula K. Le Guin"],
        year: 1968,
        genre: "fantasy",
        read: true,
        rating: 5,
        tags: ["classic", "magic", "coming-of-age"],
      },
      {
        owner: alice._id,
        title: "The Left Hand of Darkness",
        author: byName["Ursula K. Le Guin"],
        year: 1969,
        genre: "fiction",
        read: true,
        rating: 5,
        tags: ["sci-fi", "hugo-winner"],
      },
      {
        owner: alice._id,
        title: "The Dispossessed",
        author: byName["Ursula K. Le Guin"],
        year: 1974,
        genre: "fiction",
        read: false,
        rating: null,
        tags: ["sci-fi", "politics"],
      },
      {
        owner: alice._id,
        title: "Cosmos",
        author: byName["Carl Sagan"],
        year: 1980,
        genre: "science",
        read: true,
        rating: 5,
        tags: ["astronomy", "popular-science"],
      },
      {
        owner: alice._id,
        title: "Sapiens",
        author: byName["Yuval Noah Harari"],
        year: 2011,
        genre: "history",
        read: true,
        rating: 4,
        tags: ["anthropology"],
      },
      {
        owner: alice._id,
        title: "Kindred",
        author: byName["Octavia E. Butler"],
        year: 1979,
        genre: "fiction",
        read: false,
        rating: null,
        tags: ["time-travel"],
      },
      // Bob's books (4 books)
      {
        owner: bob._id,
        title: "Dune",
        author: byName["Frank Herbert"],
        year: 1965,
        genre: "fantasy",
        read: true,
        rating: 4,
        tags: ["epic", "desert", "classic"],
      },
      {
        owner: bob._id,
        title: "Dune Messiah",
        author: byName["Frank Herbert"],
        year: 1969,
        genre: "fantasy",
        read: false,
        rating: null,
        tags: ["sequel"],
      },
      {
        owner: bob._id,
        title: "The Demon-Haunted World",
        author: byName["Carl Sagan"],
        year: 1995,
        genre: "science",
        read: true,
        rating: 3,
        tags: ["skepticism", "science"],
      },
      {
        owner: bob._id,
        title: "Parable of the Sower",
        author: byName["Octavia E. Butler"],
        year: 1993,
        genre: "non-fiction",
        read: false,
        rating: null,
        tags: [],
      },
    ];

    await Book.insertMany(books);
    console.log(
      `Seeded 3 users (${alice.email}, ${bob.email}, ${admin.email}), ${authors.length} authors and ${books.length} books.`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch((error) => {
  console.error("Seeding failed:", error.message);
  process.exit(1);
});
