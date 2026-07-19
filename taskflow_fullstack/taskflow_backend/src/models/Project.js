const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true },
    name: { type: String, required: true, trim: true }, // aka "title"
    description: { type: String, default: "" },
    status: { type: String, enum: ["active", "planning", "completed", "paused"], default: "planning" },
    priority: { type: String, enum: ["critical", "high", "medium", "low"], default: "medium" },

    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    expectedTeamSize: { type: Number, default: 0 },

    dueDate: { type: Date, default: null }, // deadline
    budget: { type: Number, default: null },
    technologies: { type: [String], default: [] },
    repoLink: { type: String, default: "" },

    documents: [
      {
        name: { type: String, required: true },
        url: { type: String, required: true },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],

    // Populated once the AI has analysed the project description
    aiAnalysis: {
      summary: { type: String, default: "" },
      estimatedComplexity: { type: String, enum: ["low", "medium", "high", "very-high"], default: null },
      estimatedDurationWeeks: { type: Number, default: null },
      requiredSkills: { type: [String], default: [] },
      milestones: [{ title: String, description: String, weekOffset: Number }],
    },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Project", projectSchema);
