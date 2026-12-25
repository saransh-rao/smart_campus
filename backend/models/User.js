import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      // select: false prevents MongoDB queries from returning the password hash by default
      select: false,
    },
    rollNo: {
      type: String,
      trim: true,
      default: "",
    },
    role: {
      type: String,
      enum: ["student", "admin"],
      default: "student",
    },
    branch: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    cgpa: {
      type: Number,
      min: 0,
      max: 10,
      default: 0,
    },
    skills: {
      type: [String],
      default: [],
    },
    resumeLink: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

// Mongoose 9 pre("save") hook: use an async function with NO next() parameter.
// Must be a regular "function" (not an arrow function) so "this" points to the user document.
userSchema.pre("save", async function () {
  // Skip re-hashing if the password field was not changed (e.g., when updating role or profile)
  if (!this.isModified("password")) return;

  // bcrypt.hash() scrambles the plain-text password with a random salt (cost factor 10).
  // Note: bcrypt only inspects the first 72 bytes of a password string.
  // await pauses until hashing finishes before MongoDB saves the document.
  this.password = await bcrypt.hash(this.password, 10);
});

// Helper method to verify a login password against the stored bcrypt hash.
// bcrypt.compare() safely extracts the salt from the stored hash and returns true or false.
userSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;