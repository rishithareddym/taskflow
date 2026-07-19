const express = require("express");
const Task = require("../models/Task");
const Comment = require("../models/Comment");
const Activity = require("../models/Activity");
const Notification = require("../models/Notification");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

const router = express.Router();
router.use(requireAuth);

// GET /api/tasks?project=<id>
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { project, workspace } = req.query;
    const filter = {};
    if (project) filter.project = project;
    if (workspace) filter.workspace = workspace;
    const tasks = await Task.find(filter).populate("assignee", "name initials color title").lean();

    const withCommentCounts = await Promise.all(
      tasks.map(async (t) => ({
        ...t,
        commentCount: await Comment.countDocuments({ task: t._id }),
      }))
    );

    res.json({ tasks: withCommentCounts });
  })
);

// POST /api/tasks
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { project, workspace, title, description, priority, status, assignee, dueDate, labels, type, parent, dependencies, estimatedHours } = req.body;
    if (!project || !workspace || !title) {
      return res.status(400).json({ message: "project, workspace and title are required" });
    }
    const task = await Task.create({
      project,
      workspace,
      title,
      description: description || "",
      priority: priority || "medium",
      status: status || "todo",
      assignee: assignee || null,
      dueDate: dueDate || null,
      labels: labels || [],
      type: type || "task",
      parent: parent || null,
      dependencies: dependencies || [],
      estimatedHours: estimatedHours ?? null,
      createdBy: req.user._id,
    });

    await Activity.create({
      workspace,
      actor: req.user._id,
      action: "created task",
      target: task.title,
      type: "task",
    });

    if (assignee) {
      await Notification.create({
        user: assignee,
        type: "task",
        title: "New task assigned",
        body: `You were assigned: ${task.title}`,
      });
    }

    res.status(201).json({ task });
  })
);

// GET /api/tasks/:id
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id).populate("assignee", "name initials color title");
    if (!task) return res.status(404).json({ message: "Task not found" });
    const comments = await Comment.find({ task: task._id }).populate("author", "name initials color").sort("createdAt");
    res.json({ task, comments });
  })
);

// PUT /api/tasks/:id  (also used for kanban drag-and-drop status changes)
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const { title, description, priority, status, assignee, dueDate, labels, type, parent, dependencies, estimatedHours } = req.body;
    const statusChanged = status !== undefined && status !== task.status;

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (status !== undefined) task.status = status;
    if (assignee !== undefined) task.assignee = assignee;
    if (dueDate !== undefined) task.dueDate = dueDate;
    if (labels !== undefined) task.labels = labels;
    if (type !== undefined) task.type = type;
    if (parent !== undefined) task.parent = parent;
    if (dependencies !== undefined) task.dependencies = dependencies;
    if (estimatedHours !== undefined) task.estimatedHours = estimatedHours;
    await task.save();

    if (statusChanged) {
      await Activity.create({
        workspace: task.workspace,
        actor: req.user._id,
        action: `moved task to ${status}`,
        target: task.title,
        type: "task",
      });
    }

    res.json({ task });
  })
);

// DELETE /api/tasks/:id
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });
    await Comment.deleteMany({ task: task._id });
    await task.deleteOne();
    res.json({ message: "Task deleted" });
  })
);

// POST /api/tasks/bulk-create-hierarchy
// Persists the flat epic/story/task array produced by /api/ai/assign-team,
// wiring up parent references from each item's parentIndex.
router.post(
  "/bulk-create-hierarchy",
  asyncHandler(async (req, res) => {
    const { project, workspace, items } = req.body;
    if (!project || !workspace || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "project, workspace and a non-empty items array are required" });
    }

    const createdIds = [];
    const createdTasks = [];
    for (const item of items) {
      const parentId = item.parentIndex != null ? createdIds[item.parentIndex] : null;
      // eslint-disable-next-line no-await-in-loop
      const task = await Task.create({
        project, workspace,
        type: item.type || "task",
        parent: parentId,
        title: item.title,
        description: item.description || "",
        priority: item.priority || "medium",
        status: "todo",
        assignee: item.assignee || null,
        dueDate: item.dueDate || null,
        estimatedHours: item.estimatedHours ?? null,
        confidence: item.confidence || 0,
        aiAssignReason: item.aiAssignReason || "",
        labels: item.labels || [],
        createdBy: req.user._id,
      });
      createdIds.push(task._id);
      createdTasks.push(task);
    }

    await Activity.create({
      workspace, actor: req.user._id,
      action: `generated ${createdTasks.length} tasks via AI for`,
      target: "project", type: "ai",
    });

    res.status(201).json({ tasks: createdTasks });
  })
);

// POST /api/tasks/:id/split — break a task into subtasks
router.post(
  "/:id/split",
  asyncHandler(async (req, res) => {
    const parent = await Task.findById(req.params.id);
    if (!parent) return res.status(404).json({ message: "Task not found" });
    const { subtasks } = req.body;
    if (!Array.isArray(subtasks) || subtasks.length === 0) {
      return res.status(400).json({ message: "subtasks array is required" });
    }

    const created = await Task.insertMany(
      subtasks.map((s) => ({
        project: parent.project, workspace: parent.workspace,
        type: "subtask", parent: parent._id,
        title: s.title, description: s.description || "",
        priority: parent.priority, status: "todo",
        assignee: s.assignee || null, estimatedHours: s.estimatedHours ?? null,
        createdBy: req.user._id,
      }))
    );

    await Activity.create({ workspace: parent.workspace, actor: req.user._id, action: "split task into subtasks", target: parent.title, type: "task" });
    res.status(201).json({ subtasks: created });
  })
);

// POST /api/tasks/merge — combine multiple tasks into one
router.post(
  "/merge",
  asyncHandler(async (req, res) => {
    const { taskIds, title, description } = req.body;
    if (!Array.isArray(taskIds) || taskIds.length < 2) {
      return res.status(400).json({ message: "At least two taskIds are required to merge" });
    }
    const originals = await Task.find({ _id: { $in: taskIds } });
    if (originals.length < 2) return res.status(404).json({ message: "Could not find the tasks to merge" });

    const combinedDescription = description || originals.map((t) => `• ${t.title}`).join("\n");
    const highestPriority = ["critical", "high", "medium", "low"].find((p) => originals.some((t) => t.priority === p));
    const totalHours = originals.reduce((sum, t) => sum + (t.estimatedHours || 0), 0);

    const merged = await Task.create({
      project: originals[0].project, workspace: originals[0].workspace,
      type: originals[0].type, title: title || `Merged: ${originals[0].title}`,
      description: combinedDescription, priority: highestPriority || "medium",
      status: "todo", assignee: originals[0].assignee,
      estimatedHours: totalHours || null, labels: Array.from(new Set(originals.flatMap((t) => t.labels))),
      createdBy: req.user._id,
    });

    await Task.deleteMany({ _id: { $in: taskIds } });
    await Activity.create({ workspace: merged.workspace, actor: req.user._id, action: "merged tasks into", target: merged.title, type: "task" });

    res.status(201).json({ task: merged });
  })
);

// POST /api/tasks/:id/comments
router.post(
  "/:id/comments",
  asyncHandler(async (req, res) => {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });
    const { text } = req.body;
    if (!text) return res.status(400).json({ message: "Comment text is required" });

    const comment = await Comment.create({ task: task._id, author: req.user._id, text });
    await comment.populate("author", "name initials color");

    await Activity.create({
      workspace: task.workspace,
      actor: req.user._id,
      action: "commented on",
      target: task.title,
      type: "comment",
    });

    res.status(201).json({ comment });
  })
);

module.exports = router;
