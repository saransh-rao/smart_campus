import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

// Helper: creates a signed JWT containing only minimal user info (never put passwords inside a JWT!)
function createToken(user) {
  // jwt.sign() locks the payload using JWT_SECRET so nobody can modify userId or role
  return jwt.sign(
    { userId: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
}

// Helper: strips internal or sensitive fields so password is never sent back to the client
function toSafeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    rollNo: user.rollNo,
    role: user.role,
    branch: user.branch,
    cgpa: user.cgpa,
    skills: user.skills,
    resumeLink: user.resumeLink,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

// Helper: accepts either ["HTML", "CSS"] or "HTML, CSS"
function parseSkills(rawSkills) {
  if (Array.isArray(rawSkills)) {
    return rawSkills.map((s) => String(s).trim()).filter(Boolean);
  }
  if (typeof rawSkills === "string") {
    return rawSkills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function isValidResumeLink(url) {
  if (!url) return true;
  return url.startsWith("https://") || url.startsWith("http://");
}

// POST /api/auth/signup -> Public student registration
router.post("/signup", async (req, res) => {
  const { name, email, password, rollNo, branch, cgpa, skills, resumeLink } =
    req.body || {};

  if (!name || !email || !password) {
    return res
      .status(400)
      .json({ error: "Name, email, and password are required." });
  }

  if (typeof password !== "string" || password.length < 6) {
    return res
      .status(400)
      .json({ error: "Password must be at least 6 characters long." });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  // Enforce official DTU college email domain for public signup
  if (!normalizedEmail.endsWith("@dtu.ac.in")) {
    return res.status(400).json({
      error: "Please sign up using your official DTU email (@dtu.ac.in).",
    });
  }

  // Strictly allow only one account per email ID
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return res
      .status(409)
      .json({ error: "An account with this email already exists." });
  }

  let numericCgpa = 0;
  if (cgpa !== undefined && cgpa !== "") {
    numericCgpa = Number(cgpa);
    if (!Number.isFinite(numericCgpa) || numericCgpa < 0 || numericCgpa > 10) {
      return res
        .status(400)
        .json({ error: "CGPA must be a number between 0 and 10." });
    }
  }

  const cleanResumeLink = resumeLink ? String(resumeLink).trim() : "";
  if (!isValidResumeLink(cleanResumeLink)) {
    return res
      .status(400)
      .json({ error: "Resume link must start with http:// or https://." });
  }

  // SECURITY RULE: Always force role to "student" on public signup.
  // Any "role": "admin" sent in req.body is completely ignored.
  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password, // Will be hashed automatically by User pre("save") middleware
    role: "student",
    rollNo: rollNo ? String(rollNo).trim() : "",
    branch: branch ? String(branch).trim().toUpperCase() : "",
    cgpa: numericCgpa,
    skills: skills !== undefined ? parseSkills(skills) : [],
    resumeLink: cleanResumeLink,
  });

  const token = createToken(user);

  res.status(201).json({
    token,
    user: toSafeUser(user),
  });
});

// POST /api/auth/login -> Login for both Student and Admin/TPO
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res
      .status(400)
      .json({ error: "Email and password are required." });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  // .select("+password") explicitly asks Mongoose to include the hidden password hash just for this check
  const user = await User.findOne({ email: normalizedEmail }).select(
    "+password"
  );

  // Use a generic message so attackers cannot guess whether an email exists in the database
  if (!user || !user.password) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  // Compare entered plain password with stored bcrypt hash
  const isMatch = await user.comparePassword(String(password));
  if (!isMatch) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  const token = createToken(user);

  res.status(200).json({
    token,
    user: toSafeUser(user),
  });
});

// GET /api/auth/me -> Return the currently logged-in user's profile
router.get("/me", protect, async (req, res) => {
  res.status(200).json({ user: toSafeUser(req.user) });
});

// PATCH /api/auth/me -> Update ONLY whitelisted profile fields for the logged-in user
router.patch("/me", protect, async (req, res) => {
  const { name, rollNo, branch, cgpa, skills, resumeLink } = req.body || {};
  const updates = {};

  // Whitelist approach: email, role, and password are ignored even if sent in req.body
  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (!cleanName) {
      return res.status(400).json({ error: "Name cannot be empty." });
    }
    updates.name = cleanName;
  }

  if (rollNo !== undefined) {
    updates.rollNo = String(rollNo).trim();
  }

  if (branch !== undefined) {
    updates.branch = String(branch).trim().toUpperCase();
  }

  if (cgpa !== undefined) {
    const numericCgpa = Number(cgpa);
    if (!Number.isFinite(numericCgpa) || numericCgpa < 0 || numericCgpa > 10) {
      return res
        .status(400)
        .json({ error: "CGPA must be a number between 0 and 10." });
    }
    updates.cgpa = numericCgpa;
  }

  if (skills !== undefined) {
    updates.skills = parseSkills(skills);
  }

  if (resumeLink !== undefined) {
    const cleanLink = String(resumeLink).trim();
    if (!isValidResumeLink(cleanLink)) {
      return res
        .status(400)
        .json({ error: "Resume link must start with http:// or https://." });
    }
    updates.resumeLink = cleanLink;
  }

  // Mongoose 9: use returnDocument: "after" instead of deprecated new: true
  const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
    returnDocument: "after",
    runValidators: true,
  });

  res.status(200).json({ user: toSafeUser(updatedUser) });
});

export default router;