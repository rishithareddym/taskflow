const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { body, validationResult } = require("express-validator");
const User = require("../models/User");
const { signToken } = require("../utils/jwt");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

const router = express.Router();

function initialsFromName(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function checkValidation(req) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const err = new Error(errors.array()[0].msg);
    err.status = 400;
    throw err;
  }
}

// POST /api/auth/signup
router.post(
  "/signup",
  [
    body("name").trim().notEmpty().withMessage("Name is required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),
  ],
  asyncHandler(async (req, res) => {
    checkValidation(req);
    const { name, email, password, profilePicture, skills, experienceLevel, title, bio } = req.body;

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const emailVerificationToken = crypto.randomBytes(24).toString("hex");

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      initials: initialsFromName(name),
      profilePicture: profilePicture || "",
      skills: Array.isArray(skills) ? skills : [],
      experienceLevel: experienceLevel || "Intermediate",
      title: title || "",
      bio: bio || "",
      emailVerificationToken,
    });

    // No email service is configured in this project yet — the verification
    // link is logged here instead of sent. Wire up a real mailer (e.g.
    // Nodemailer + SendGrid/SES) and call it with this token to go live.
    console.log(`[auth] email verification token for ${user.email}: ${emailVerificationToken}`);

    const token = signToken({ id: user._id });
    res.status(201).json({ token, user: user.toSafeJSON() });
  })
);

// POST /api/auth/login
router.post(
  "/login",
  [body("email").isEmail(), body("password").notEmpty()],
  asyncHandler(async (req, res) => {
    checkValidation(req);
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(401).json({ message: "Invalid email or password" });

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return res.status(401).json({ message: "Invalid email or password" });

    const token = signToken({ id: user._id });
    res.json({ token, user: user.toSafeJSON() });
  })
);

// GET /api/auth/me
router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ user: req.user.toSafeJSON() });
  })
);

// PUT /api/auth/profile — profile-setup wizard + later edits
router.put(
  "/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const {
      title, skills, experience, bio, profilePicture,
      preferredTechnologies, experienceLevel, yearsOfExperience, availability,
    } = req.body;

    if (title !== undefined) req.user.title = title;
    if (skills !== undefined) req.user.skills = skills;
    if (experience !== undefined) req.user.experience = experience;
    if (bio !== undefined) req.user.bio = bio;
    if (profilePicture !== undefined) req.user.profilePicture = profilePicture;
    if (preferredTechnologies !== undefined) req.user.preferredTechnologies = preferredTechnologies;
    if (experienceLevel !== undefined) req.user.experienceLevel = experienceLevel;
    if (yearsOfExperience !== undefined) req.user.yearsOfExperience = yearsOfExperience;
    if (availability !== undefined) req.user.availability = { ...req.user.availability, ...availability };

    req.user.profileComplete = true;
    await req.user.save();
    res.json({ user: req.user.toSafeJSON() });
  })
);

// POST /api/auth/forgot-password { email }
// Generates a reset token. No email service is wired up yet, so the token is
// returned in the response AND logged server-side — swap this for a real
// mailer before shipping to production (never return the token to the client
// once you have one).
router.post(
  "/forgot-password",
  [body("email").isEmail()],
  asyncHandler(async (req, res) => {
    checkValidation(req);
    const user = await User.findOne({ email: req.body.email.toLowerCase() });

    // Always respond the same way whether or not the account exists, so we
    // don't leak which emails are registered.
    if (!user) {
      return res.json({ message: "If an account exists for that email, a reset link has been generated." });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    console.log(`[auth] password reset token for ${user.email}: ${rawToken} (expires in 1h)`);

    res.json({
      message: "If an account exists for that email, a reset link has been generated.",
      devToken: process.env.NODE_ENV === "production" ? undefined : rawToken,
    });
  })
);

// POST /api/auth/reset-password { token, password }
router.post(
  "/reset-password",
  [body("token").notEmpty(), body("password").isLength({ min: 6 })],
  asyncHandler(async (req, res) => {
    checkValidation(req);
    const { token, password } = req.body;
    const hashed = crypto.createHash("sha256").update(token).digest("hex");

    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: new Date() },
    }).select("+passwordResetToken +passwordResetExpires");

    if (!user) return res.status(400).json({ message: "Reset link is invalid or has expired" });

    user.passwordHash = await bcrypt.hash(password, 10);
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    await user.save();

    res.json({ message: "Password updated. You can now sign in." });
  })
);

// GET /api/auth/verify-email/:token — architecture only (no email is actually sent yet)
router.get(
  "/verify-email/:token",
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ emailVerificationToken: req.params.token }).select("+emailVerificationToken");
    if (!user) return res.status(400).json({ message: "Invalid or expired verification link" });

    user.emailVerified = true;
    user.emailVerificationToken = null;
    await user.save();
    res.json({ message: "Email verified" });
  })
);

module.exports = router;
