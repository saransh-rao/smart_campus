import mongoose from "mongoose";

const ALLOWED_BRANCHES = ["CSE", "IT", "ECE", "ME", "Civil"];

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      required: [true, "Company name is required"],
      trim: true
    },
    role: {
      type: String,
      required: [true, "Job role is required"],
      trim: true
    },
    package: {
      type: String,
      required: [true, "Package or stipend is required"],
      trim: true
    },
    minCGPA: {
      type: Number,
      required: [true, "Minimum CGPA is required"],
      min: [0, "Minimum CGPA cannot be less than 0"],
      max: [10, "Minimum CGPA cannot be greater than 10"]
    },
    branches: {
      type: [String],
      required: [true, "At least one eligible branch is required"],
      enum: ALLOWED_BRANCHES,
      // Custom validator ensures the array is not empty
      validate: {
        validator: function (branchList) {
          return Array.isArray(branchList) && branchList.length > 0;
        },
        message: "Please select at least one eligible branch"
      }
    }
  },
  {
    timestamps: true
  }
);

// Maps model "Job" to the "jobs" collection in MongoDB
const Job = mongoose.model("Job", jobSchema);
export default Job;