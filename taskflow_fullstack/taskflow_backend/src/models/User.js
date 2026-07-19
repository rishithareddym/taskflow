const mongoose = require("mongoose");

const COLORS = ["#6366f1", "#8b5cf6", "#06b6d4", "#f59e0b", "#ec4899", "#22c55e", "#ef4444", "#0ea5e9"];
const EXPERIENCE_LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },

    title: { type: String, default: "" }, // job role, e.g. "Frontend Engineer"
    bio: { type: String, default: "", maxlength: 500 },
    profilePicture: { type: String, default: "" }, // URL

    skills: { type: [String], default: [] },
    preferredTechnologies: { type: [String], default: [] },
    experienceLevel: { type: String, enum: EXPERIENCE_LEVELS, default: "Intermediate" },
    yearsOfExperience: { type: Number, default: 0, min: 0, max: 60 },
    experience: { type: String, default: "" }, // legacy free-text label, kept for display continuity

    availability: {
      workingHours: { type: String, default: "9:00 AM - 5:00 PM" },
      timezone: { type: String, default: "UTC" },
      status: { type: String, enum: ["available", "busy", "away"], default: "available" },
    },

    initials: { type: String, default: "" },
    color: { type: String, default: () => COLORS[Math.floor(Math.random() * COLORS.length)] },
    profileComplete: { type: Boolean, default: false },
    currentWorkspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null },

    emailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, default: null, select: false },
    passwordResetToken: { type: String, default: null, select: false },
    passwordResetExpires: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    title: this.title,
    bio: this.bio,
    profilePicture: this.profilePicture,
    skills: this.skills,
    preferredTechnologies: this.preferredTechnologies,
    experienceLevel: this.experienceLevel,
    yearsOfExperience: this.yearsOfExperience,
    experience: this.experience,
    availability: this.availability,
    initials: this.initials,
    color: this.color,
    profileComplete: this.profileComplete,
    currentWorkspace: this.currentWorkspace,
    emailVerified: this.emailVerified,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model("User", userSchema);
module.exports.EXPERIENCE_LEVELS = EXPERIENCE_LEVELS;
