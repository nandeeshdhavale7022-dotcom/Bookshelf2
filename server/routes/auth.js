import { Router } from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import requireAuth from "../middleware/auth.js";

const router = Router();

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    readingGoals: user.readingGoals,
    createdAt: user.createdAt,
  };
}

function createToken(user) {
  return jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

router.post("/register", async (req, res, next) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required." });
    }
    if (name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ message: "Please provide a valid name and email address." });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters." });
    }
    const existing = await User.exists({ email });
    if (existing) return res.status(409).json({ message: "An account with this email already exists." });

    const user = await User.create({
      name,
      email,
      password,
      readingGoals: [{ year: 2026, targetBooks: 12 }],
    });
    return res.status(201).json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "An account with this email already exists." });
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }
    return res.json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(401).json({ message: "Account no longer exists." });
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.put("/goal", requireAuth, async (req, res, next) => {
  try {
    const year = Number(req.body.year);
    const targetBooks = Number(req.body.targetBooks);
    if (!Number.isInteger(year) || year < 1900 || year > 2200 || !Number.isInteger(targetBooks) || targetBooks < 1 || targetBooks > 500) {
      return res.status(400).json({ message: "Provide a valid year and a goal between 1 and 500 books." });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User not found." });
    const goal = user.readingGoals.find((entry) => entry.year === year);
    if (goal) goal.targetBooks = targetBooks;
    else user.readingGoals.push({ year, targetBooks });
    await user.save();
    return res.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

export default router;
