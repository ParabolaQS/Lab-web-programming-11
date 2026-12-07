import mongoose from "mongoose";
import { applyToJSON } from "./toJSON.js";

const authorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Author name is required."],
      trim: true,
      minLength: [1, "Author name must be between 1 and 100 characters."],
      maxLength: [100, "Author name must be between 1 and 100 characters."],
    },
    born: {
      type: Number,
      default: null,
      validate: {
        validator(value) {
          if (value === null || value === undefined) return true;
          const currentYear = new Date().getFullYear();
          return Number.isInteger(value) && value >= 1000 && value <= currentYear;
        },
        message: () =>
          `Birth year must be an integer between 1000 and ${new Date().getFullYear()}.`,
      },
    },
  },
  {
    timestamps: true,
    strict: true,
    toJSON: { transform: applyToJSON },
  },
);

authorSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);

export const Author = mongoose.model("Author", authorSchema);
