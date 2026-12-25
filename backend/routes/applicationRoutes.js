import express from "express";
import mongoose from "mongoose";
import Application from "../models/Application.js";
import Job from "../models/Job.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();
const ALLOWED_STATUSES = ["Applied", "Shortlisted", "Selected", "Rejected"];

// POST /api/applications -> Student applies ONLY for themselves
router.post("/", protect, requireRole("student"), async (req, res) => {
  const { jobId } = req.body || {};

  // SECURITY RULE: NEVER trust studentId from req.body!
  // Always read the applicant's ID from req.user._id (verified from the JWT token).
  const studentId = req.user._id;

  if (!jobId || !mongoose.isValidObjectId(jobId)) {
    return res.status(400).json({ error: "Valid jobId is required." });
  }

  const job = await Job.findById(jobId);
  if (!job) {
    return res.status(404).json({ error: "Job not found." });
  }

  const studentBranch = String(req.user.branch || "").trim().toUpperCase();
  const studentCgpa = Number(req.user.cgpa ?? 0);

  if (!studentBranch) {
    return res.status(400).json({
      error: "Please save your branch and CGPA in your profile before applying.",
    });
  }

  const allowedBranches = (job.branches || []).map((b) =>
    String(b).trim().toUpperCase()
  );

  // Server-side eligibility enforcement (cannot be bypassed by editing frontend JS)
  if (!allowedBranches.includes(studentBranch)) {
    return res.status(400).json({
      error: `Not eligible: this job is open for ${allowedBranches.join(", ")} only.`,
    });
  }

  if (studentCgpa < Number(job.minCGPA)) {
    return res.status(400).json({
      error: `Not eligible: minimum CGPA required is ${job.minCGPA}.`,
    });
  }

  const duplicate = await Application.findOne({
    student: studentId,
    job: jobId,
  });
  if (duplicate) {
    return res
      .status(409)
      .json({ error: "You have already applied for this job." });
  }

  const application = await Application.create({
    student: studentId,
    job: jobId,
    status: "Applied",
  });

  await application.populate("job", "company role package minCGPA branches");
  res.status(201).json(application);
});

// GET /api/applications/mine -> Student views ONLY their own applications
// Keep "/mine" above any "/:id" route so Express does not treat "mine" as an ID.
router.get("/mine", protect, requireRole("student"), async (req, res) => {
  const applications = await Application.find({ student: req.user._id })
    .populate("job", "company role package minCGPA branches")
    .sort({ createdAt: -1 });

  res.status(200).json(applications);
});

// GET /api/applications -> Admin views all applications (supports ?status=Shortlisted)
router.get("/", protect, requireRole("admin"), async (req, res) => {
  const filter = {};
  if (req.query.status) {
    if (!ALLOWED_STATUSES.includes(req.query.status)) {
      return res.status(400).json({ error: "Invalid status filter." });
    }
    filter.status = req.query.status;
  }

  const applications = await Application.find(filter)
    .populate("student", "name email rollNo branch cgpa skills resumeLink")
    .populate("job", "company role package minCGPA branches")
    .sort({ createdAt: -1 });

  res.status(200).json(applications);
});

// PATCH /api/applications/:id -> Admin updates application status
router.patch("/:id", protect, requireRole("admin"), async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid application ID format." });
  }

  if (!ALLOWED_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `Status must be one of: ${ALLOWED_STATUSES.join(", ")}.`,
    });
  }

  // Mongoose 9: use returnDocument: "after" instead of deprecated new: true
  const updated = await Application.findByIdAndUpdate(
    id,
    { status },
    { returnDocument: "after", runValidators: true }
  )
    .populate("student", "name email rollNo branch cgpa skills resumeLink")
    .populate("job", "company role package minCGPA branches");

  if (!updated) {
    return res.status(404).json({ error: "Application not found." });
  }

  res.status(200).json(updated);
});

export default router;