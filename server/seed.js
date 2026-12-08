import mongoose from "mongoose";
import { Author } from "./models/Author.js";
import { Book } from "./models/Book.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";

const SEED_AUTHORS = [
  { name: "Ursula K. Le Guin", born: 1929 },
  { name: "Frank Herbert", born: 1920 },
  { name: "Carl Sagan", born: 1934 },
  { name: "Yuval Noah Harari", born: 1976 },
  { name: "Octavia E. Butler", born: 1947 },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await Book.deleteMany({});
    await Author.deleteMany({});
    await Promise.all([Author.init(), Book.init()]);

    const authors = await Author.insertMany(SEED_AUTHORS);
    const byName = Object.fromEntries(authors.map((a) => [a.name, a._id]));

    const books = [
      {
        title: "A Wizard of Earthsea",
        author: byName["Ursula K. Le Guin"],
        year: 1968,
        genre: "fantasy",
        read: true,
        rating: 5,
        tags: ["classic", "magic", "coming-of-age"],
      },
      {
        title: "The Left Hand of Darkness",
        author: byName["Ursula K. Le Guin"],
        year: 1969,
        genre: "fiction",
        read: true,
        rating: 5,
        tags: ["sci-fi", "hugo-winner"],
      },
      {
        title: "The Dispossessed",
        author: byName["Ursula K. Le Guin"],
        year: 1974,
        genre: "fiction",
        read: false,
        rating: null,
        tags: ["sci-fi", "politics"],
      },
      {
        title: "Dune",
        author: byName["Frank Herbert"],
        year: 1965,
        genre: "fantasy",
        read: true,
        rating: 5,
        tags: ["epic", "desert", "classic"],
      },
      {
        title: "Dune Messiah",
        author: byName["Frank Herbert"],
        year: 1969,
        genre: "fantasy",
        read: false,
        rating: null,
        tags: ["sequel"],
      },
      {
        title: "Cosmos",
        author: byName["Carl Sagan"],
        year: 1980,
        genre: "science",
        read: true,
        rating: 5,
        tags: ["astronomy", "popular-science"],
      },
      {
        title: "The Demon-Haunted World",
        author: byName["Carl Sagan"],
        year: 1995,
        genre: "science",
        read: true,
        rating: 4,
        tags: ["skepticism", "science"],
      },
      {
        title: "Sapiens",
        author: byName["Yuval Noah Harari"],
        year: 2011,
        genre: "history",
        read: true,
        rating: 4,
        tags: ["anthropology"],
      },
      {
        title: "Kindred",
        author: byName["Octavia E. Butler"],
        year: 1979,
        genre: "fiction",
        read: false,
        rating: null,
        tags: ["time-travel", "historical"],
      },
      {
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
      `Seeded ${authors.length} authors and ${books.length} books into ${MONGODB_URI}`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch((error) => {
  console.error("Seeding failed:", error.message);
  process.exit(1);
});
