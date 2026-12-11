import mongoose from "mongoose";
import { applyToJSON } from "./toJSON.js";

export const GENRES = [
  "fiction",
  "non-fiction",
  "science",
  "history",
  "fantasy",
  "other",
];

const bookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Book title is required."],
      trim: true,
      minLength: [1, "Book title must be between 1 and 100 characters."],
      maxLength: [100, "Book title must be between 1 and 100 characters."],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Author",
      required: [true, "Book author is required."],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Book owner is required."],
    },
    year: {
      type: Number,
      required: [true, "Publication year is required."],
      min: [1000, "Publication year must be at least 1000."],
      validate: {
        validator(value) {
          const currentYear = new Date().getFullYear();
          return Number.isInteger(value) && value >= 1000 && value <= currentYear;
        },
        message: () =>
          `Publication year must be an integer between 1000 and ${new Date().getFullYear()}.`,
      },
    },
    genre: {
      type: String,
      enum: {
        values: GENRES,
        message: `Genre must be one of: ${GENRES.join(", ")}.`,
      },
      default: "other",
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      validate: [
        {
          validator(value) {
            if (value === null || value === undefined) return true;
            return Number.isInteger(value) && value >= 1 && value <= 5;
          },
          message: "Rating must be an integer between 1 and 5.",
        },
        {
          validator(value) {
            if (value === null || value === undefined) return true;
            return this.read === true;
          },
          message: "Rating is only allowed when the book is marked as read.",
        },
      ],
    },
    tags: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minLength: [1, "Each tag must be between 1 and 20 characters."],
          maxLength: [20, "Each tag must be between 1 and 20 characters."],
        },
      ],
      default: [],
      validate: {
        validator(tags) {
          return Array.isArray(tags) && tags.length <= 5;
        },
        message: "A book may have at most 5 tags.",
      },
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: { transform: applyToJSON },
  },
);

bookSchema.index(
  { owner: 1, title: 1, author: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export const Book = mongoose.model("Book", bookSchema);
