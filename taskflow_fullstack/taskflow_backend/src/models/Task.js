const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    project: { type: mongoose.Schema.Types.ObjectId, ref: "Project", required: true },
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", required: true },

    type: { type: String, enum: ["epic", "story", "task", "subtask"], default: "task" },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: "Task", default: null },
    dependencies: [{ type: mongoose.Schema.Types.ObjectId, ref: "Task" }],

    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    priority: { type: String, enum: ["critical", "high", "medium", "low"], default: "medium" },
    status: { type: String, enum: ["todo", "in-progress", "review", "done"], default: "todo" },

    assignee: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    dueDate: { type: Date, default: null },
    estimatedHours: { type: Number, default: null },

    confidence: { type: Number, default: 0 },
    aiPriorityReason: { type: String, default: "" },
    aiAssignReason: { type: String, default: "" },

    labels: { type: [String], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Task", taskSchema);
