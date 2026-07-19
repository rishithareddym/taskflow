const mongoose = require("mongoose");

const activitySchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, required: true }, // e.g. "created task", "moved card to Done"
    target: { type: String, required: true }, // e.g. task/project name
    type: { type: String, enum: ["task", "ai", "member", "project", "comment"], default: "task" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Activity", activitySchema);
