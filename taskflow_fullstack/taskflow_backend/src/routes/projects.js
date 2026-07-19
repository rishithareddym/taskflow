const express = require("express");
const Project = require("../models/Project");
const Task = require("../models/Task");
const Activity = require("../models/Activity");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

const router = express.Router();
router.use(requireAuth);

// GET /api/projects?workspace=<id>
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { workspace } = req.query;
    const filter = workspace ? { workspace } : {};
    const projects = await Project.find(filter).populate("members", "name initials color").lean();

    const withCounts = await Promise.all(
      projects.map(async (p) => {
        const taskCount = await Task.countDocuments({ project: p._id });
        const completedTasks = await Task.countDocuments({ project: p._id, status: "done" });
        return { ...p, taskCount, completedTasks };
      })
    );

    res.json({ projects: withCounts });
  })
);

// POST /api/projects
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const {
      workspace, name, description, status, members, dueDate,
      priority, expectedTeamSize, budget, technologies, repoLink, documents,
    } = req.body;
    if (!workspace || !name) {
      return res.status(400).json({ message: "workspace and name are required" });
    }
    const project = await Project.create({
      workspace,
      name,
      description: description || "",
      status: status || "planning",
      priority: priority || "medium",
      members: members || [req.user._id],
      expectedTeamSize: expectedTeamSize || 0,
      dueDate: dueDate || null,
      budget: budget ?? null,
      technologies: technologies || [],
      repoLink: repoLink || "",
      documents: documents || [],
      createdBy: req.user._id,
    });

    await Activity.create({
      workspace,
      actor: req.user._id,
      action: "created project",
      target: project.name,
      type: "project",
    });

    res.status(201).json({ project });
  })
);

// GET /api/projects/:id
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id).populate("members", "name initials color title");
    if (!project) return res.status(404).json({ message: "Project not found" });
    res.json({ project });
  })
);

// PUT /api/projects/:id
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    const { name, description, status, members, dueDate, priority, expectedTeamSize, budget, technologies, repoLink } = req.body;
    if (name !== undefined) project.name = name;
    if (description !== undefined) project.description = description;
    if (status !== undefined) project.status = status;
    if (members !== undefined) project.members = members;
    if (dueDate !== undefined) project.dueDate = dueDate;
    if (priority !== undefined) project.priority = priority;
    if (expectedTeamSize !== undefined) project.expectedTeamSize = expectedTeamSize;
    if (budget !== undefined) project.budget = budget;
    if (technologies !== undefined) project.technologies = technologies;
    if (repoLink !== undefined) project.repoLink = repoLink;
    await project.save();
    res.json({ project });
  })
);

// DELETE /api/projects/:id
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    await Task.deleteMany({ project: project._id });
    await project.deleteOne();
    res.json({ message: "Project deleted" });
  })
);

module.exports = router;
