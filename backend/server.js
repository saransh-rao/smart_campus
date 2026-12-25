import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import jobRoutes from "./routes/jobRoutes.js";
import applicationRoutes from "./routes/applicationRoutes.js";

const app = express();
const PORT = process.env.PORT || 5001;

// Fail fast with a clear message if required secrets are missing
if (!process.env.MONGO_URI) {
  console.error("Missing MONGO_URI environment variable.");
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error("Missing JWT_SECRET environment variable.");
  process.exit(1);
}

// Always allow local Live Server and live Vercel frontend, plus anything in CLIENT_ORIGINS
const envOrigins = (process.env.CLIENT_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    ...envOrigins,
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "https://smart-campus-three.vercel.app",
  ])
);

// CORS middleware: tells browsers which frontend origins are allowed to read API responses
app.use(
  cors({
    origin(origin, callback) {
      // Allow requests with no Origin header (such as Postman, curl, or health checks)
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.trim().replace(/\/+$/, "");
      if (allowedOrigins.includes(cleanOrigin)) return callback(null, true);

      const err = new Error(`Not allowed by CORS: ${origin}`);
      err.status = 403;
      return callback(err);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

// Parse incoming JSON request bodies into req.body
app.use(express.json());

// Health-check endpoint
app.get("/", (req, res) => {
  res.status(200).json({ message: "Smart Campus API is running" });
});

// Mount API route groups
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/applications", applicationRoutes);

// 404 fallback for unknown routes
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Express 5 global error handler (4 parameters).
// Rejected promises from async routes arrive here automatically without try/catch in every route.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON in request body." });
  }
  if (err.name === "ValidationError") {
    return res.status(400).json({ error: err.message });
  }
  if (err.code === 11000) {
    return res.status(409).json({ error: "Duplicate value already exists." });
  }
  if (err.status === 403) {
    return res.status(403).json({ error: err.message });
  }

  console.error("Server error:", err.message);
  // Never leak stack traces or secret details to clients
  res.status(500).json({ error: "Something went wrong on the server." });
});

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB Atlas successfully");

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
      console.log("Allowed CORS origins:", allowedOrigins);
    });
  } catch (err) {
    console.error("Failed to start server:", err.message);
    process.exit(1);
  }
}

startServer();