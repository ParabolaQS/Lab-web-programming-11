import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { User } from "./models/User.js";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/readinglist";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@example.com")
  .trim()
  .toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const BCRYPT_COST = 12;

if (
  typeof ADMIN_PASSWORD !== "string" ||
  ADMIN_PASSWORD.length < 8 ||
  Buffer.byteLength(ADMIN_PASSWORD, "utf8") > 72
) {
  console.error(
    "ERROR: ADMIN_PASSWORD environment variable is required (8 characters to 72 bytes).",
  );
  process.exit(1);
}

async function seedAdmin() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await User.init();
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, BCRYPT_COST);
    const admin = await User.findOneAndUpdate(
      { email: ADMIN_EMAIL },
      { email: ADMIN_EMAIL, passwordHash, role: "admin" },
      { upsert: true, returnDocument: "after", runValidators: true },
    );
    console.log(`Administrator account ready: ${admin.email} (${admin.id})`);
  } finally {
    await mongoose.disconnect();
  }
}

seedAdmin().catch((error) => {
  console.error("Admin seeding failed:", error.message);
  process.exit(1);
});
