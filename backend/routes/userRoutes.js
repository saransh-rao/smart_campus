import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import { protect, requireRole } from "../middleware/authMiddleware.js";

const router = express.Router();

// Every route in this file requires a valid JWT AND role === "admin"
router.use(protect, requireRole("admin"));

// GET /api/users -> Admin lists all users (supports optional ?role=student filter)
router.get("/", async (req, res) => {
  const filter = {};
  if (req.query.role === "student" || req.query.role === "admin") {
    filter.role = req.query.role;
  }

  const users = await User.find(filter)
    .select("-password")
    .sort({ createdAt: -1 });

  res.status(200).json(users);
});

// GET /api/users/:id -> Admin views a single user
router.get("/:id", async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid user ID format." });
  }

  const user = await User.findById(id).select("-password");
  if (!user) {
    return res.status(404).json({ error: "User not found." });
  }

  res.status(200).json(user);
});

// DELETE /api/users/:id -> Admin deletes a user account
router.delete("/:id", async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid user ID format." });
  }

  if (id === req.user._id.toString()) {
    return res
      .status(400)
      .json({ error: "You cannot delete your own admin account." });
  }

  const deletedUser = await User.findByIdAndDelete(id);
  if (!deletedUser) {
    return res.status(404).json({ error: "User not found." });
  }

  res.status(200).json({
    message: "User deleted successfully",
    deletedUserId: deletedUser._id,
  });
});

export default router;