import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

// "protect" runs before private routes to make sure the caller has a valid JWT token.
export async function protect(req, res, next) {
  // Browsers and Postman send JWTs in the header: "Authorization: Bearer <token>"
  const authHeader = req.headers.authorization || "";

  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required. Please log in.",
    });
  }

  // Remove the 7-character "Bearer " prefix to get the raw token string
  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      error: "Authentication token is missing.",
    });
  }

  // try/catch catches errors from jwt.verify() (expired, tampered, or wrong secret)
  // so the user receives a clean 401 instead of a 500 server crash.
  let decoded;
  try {
    // jwt.verify() checks the signature using JWT_SECRET and restricts the algorithm to HS256
    decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (err) {
    return res.status(401).json({
      error: "Invalid or expired token. Please log in again.",
    });
  }

  if (!decoded.userId || !mongoose.isValidObjectId(decoded.userId)) {
    return res.status(401).json({
      error: "Invalid token payload. Please log in again.",
    });
  }

  // await fetches the latest user record from MongoDB (never trusting stale role data inside the token)
  const user = await User.findById(decoded.userId).select("-password");
  if (!user) {
    return res.status(401).json({
      error: "Account no longer exists. Please log in again.",
    });
  }

  // Attach the verified user document to req.user so route handlers can safely read req.user._id and req.user.role
  req.user = user;
  next();
}

// "requireRole" runs AFTER protect() to restrict routes to specific roles (e.g., "admin" or "student")
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required." });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: "Access denied. You do not have permission for this action.",
      });
    }

    next();
  };
}