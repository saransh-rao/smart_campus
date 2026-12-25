import express from "express";
import mongoose from "mongoose";
import Job from "../models/Job.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// Helper: accepts ["CSE", "IT"] or "CSE, IT" and normalizes to uppercase codes
function parseBranches(rawBranches) {
  if (Array.isArray(rawBranches)) {
    return rawBranches
      .map((b) => String(b).trim().toUpperCase())
      .filter(Boolean);
  }
  if (typeof rawBranches === "string") {
    return rawBranches
      .split(",")
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean);
  }
  return [];
}

// GET /api/jobs -> Logged-in users (student or admin) can read all jobs
router.get("/", protect, async (req, res) => {
  const jobs = await Job.find().sort({ createdAt: -1 });
  res.status(200).json(jobs);
});

// GET /api/jobs/:id -> Logged-in users can read one job
router.get("/:id", protect, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid job ID format." });
  }

  const job = await Job.findById(id);
  if (!job) {
    return res.status(404).json({ error: "Job not found." });
  }

  res.status(200).json(job);
});

// POST /api/jobs -> Admin-only: create a new job opening
router.post("/", protect, requireRole("admin"), async (req, res) => {
  const { company, role, package: salaryPackage, minCGPA, branches } =
    req.body || {};

  if (!company || !role || !salaryPackage) {
    return res
      .status(400)
      .json({ error: "Company, role, and package are required." });
  }

  const numericMinCgpa = Number(minCGPA ?? 0);
  if (
    !Number.isFinite(numericMinCgpa) ||
    numericMinCgpa < 0 ||
    numericMinCgpa > 10
  ) {
    return res
      .status(400)
      .json({ error: "Minimum CGPA must be a number between 0 and 10." });
  }

  const normalizedBranches = parseBranches(branches);
  if (normalizedBranches.length === 0) {
    return res
      .status(400)
      .json({ error: "At least one eligible branch is required." });
  }

  const job = await Job.create({
    company: String(company).trim(),
    role: String(role).trim(),
    package: String(salaryPackage).trim(),
    minCGPA: numericMinCgpa,
    branches: normalizedBranches,
  });

  res.status(201).json(job);
});

// DELETE /api/jobs/:id -> Admin-only: delete a job posting
router.delete("/:id", protect, requireRole("admin"), async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid job ID format." });
  }

  const deletedJob = await Job.findByIdAndDelete(id);
  if (!deletedJob) {
    return res.status(404).json({ error: "Job not found." });
  }

  res.status(200).json({
    message: "Job deleted successfully",
    deletedJobId: deletedJob._id,
  });
});

export default router;