import mongoose from "mongoose";

export const ALLOWED_STATUSES = ["Applied", "Shortlisted", "Selected", "Rejected"];

const applicationSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // Connects this ID to the User model for .populate()
    required: [true, "Student ID is required"]
  },
  job: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Job", // Connects this ID to the Job model for .populate()
    required: [true, "Job ID is required"]
  },
  status: {
    type: String,
    enum: ALLOWED_STATUSES,
    default: "Applied"
  },
  appliedDate: {
    type: Date,
    default: Date.now
  }
});

// Database-level rule: one student cannot apply to the same job twice
applicationSchema.index({ student: 1, job: 1 }, { unique: true });

// Maps model "Application" to the "applications" collection in MongoDB
const Application = mongoose.model("Application", applicationSchema);
export default Application;