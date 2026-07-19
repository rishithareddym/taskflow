const express = require("express");
const Task = require("../models/Task");
const Project = require("../models/Project");
const Workspace = require("../models/Workspace");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");
const { getWorkloadByMember } = require("../services/teamService");

const router = express.Router();
router.use(requireAuth);

// GET /api/dashboard?workspace=<id>
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { workspace: workspaceId } = req.query;
    if (!workspaceId) return res.status(400).json({ message: "workspace is required" });

    const ws = await Workspace.findById(workspaceId).populate("members.user", "name initials color");
    if (!ws) return res.status(404).json({ message: "Workspace not found" });

    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [projectCount, tasks, workload] = await Promise.all([
      Project.countDocuments({ workspace: workspaceId }),
      Task.find({ workspace: workspaceId }).select("status priority dueDate assignee type createdAt updatedAt confidence"),
      getWorkloadByMember(ws._id),
    ]);

    const activeTasks = tasks.filter((t) => t.status !== "done").length;
    const completedTasks = tasks.filter((t) => t.status === "done").length;
    const overdueTasks = tasks.filter((t) => t.dueDate && t.dueDate < now && t.status !== "done").length;
    const upcomingDeadlines = tasks.filter((t) => t.dueDate && t.dueDate >= now && t.dueDate <= in7Days && t.status !== "done").length;

    const priorityDistribution = ["critical", "high", "medium", "low"].map((p) => ({
      priority: p, count: tasks.filter((t) => t.priority === p).length,
    }));

    const statusBreakdown = ["todo", "in-progress", "review", "done"].map((s) => ({
      status: s, count: tasks.filter((t) => t.status === s).length,
    }));

    // Approximate weekly velocity from completion timestamps (updatedAt on done tasks),
    // grouped over the last 6 weeks. This is an approximation since we don't store
    // historical daily snapshots — swap for a dedicated burndown-snapshot collection
    // if you need exact historical accuracy.
    const weeks = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getTime() - (i + 1) * 7 * 24 * 60 * 60 * 1000);
      const end = new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const completed = tasks.filter((t) => t.status === "done" && t.updatedAt >= start && t.updatedAt < end).length;
      const planned = tasks.filter((t) => t.createdAt >= start && t.createdAt < end).length;
      weeks.push({ weekStart: start.toISOString().slice(0, 10), completed, planned });
    }

    const workloadByMember = ws.members
      .filter((m) => m.user)
      .map((m) => ({
        userId: m.user._id, name: m.user.name, initials: m.user.initials, color: m.user.color,
        activeTasks: workload[m.user._id.toString()] || 0,
      }));

    const avgConfidence = tasks.length
      ? Math.round(tasks.reduce((sum, t) => sum + (t.confidence || 0), 0) / tasks.length)
      : 0;

    res.json({
      projectCount,
      taskCount: tasks.length,
      activeTasks,
      completedTasks,
      overdueTasks,
      upcomingDeadlines,
      avgConfidence,
      priorityDistribution,
      statusBreakdown,
      velocity: weeks,
      workloadByMember,
      memberCount: ws.members.length,
    });
  })
);

module.exports = router;
