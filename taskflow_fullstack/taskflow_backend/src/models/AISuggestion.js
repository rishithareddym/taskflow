const mongoose = require("mongoose");

const aiSuggestionSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", default: null },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    kind: { type: String, enum: ["analysis", "roadmap", "task-generation", "team-assignment"], required: true },
    provider: { type: String, default: "local" }, // "local" | "openai" | "anthropic" | "gemini" | "mistral"

    input: { type: mongoose.Schema.Types.Mixed }, // whatever was sent to the AI (description, task list, etc.)
    output: { type: mongoose.Schema.Types.Mixed }, // the structured result returned to the client

    status: { type: String, enum: ["success", "error"], default: "success" },
    errorMessage: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AISuggestion", aiSuggestionSchema);
