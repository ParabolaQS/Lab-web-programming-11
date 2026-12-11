import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/User.js";

function sendUnauthorized(res) {
  return res
    .status(401)
    .set("WWW-Authenticate", "Bearer")
    .json({ error: "Authentication required." });
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) {
    return sendUnauthorized(res);
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return sendUnauthorized(res);
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (err) {
    if (
      err?.name === "TokenExpiredError" ||
      err?.name === "JsonWebTokenError" ||
      err?.name === "NotBeforeError"
    ) {
      return sendUnauthorized(res);
    }
    return next(err);
  }

  if (
    !payload ||
    typeof payload.sub !== "string" ||
    !mongoose.isObjectIdOrHexString(payload.sub)
  ) {
    return sendUnauthorized(res);
  }

  // Let any database failure propagate to the Express 5 error handler (500), not 401.
  const user = await User.findById(payload.sub);
  if (!user) {
    return sendUnauthorized(res);
  }

  req.user = user;
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: "Forbidden: insufficient permissions." });
    }
    return next();
  };
}
