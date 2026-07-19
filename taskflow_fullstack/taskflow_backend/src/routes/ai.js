const express = require("express");
const Workspace = require("../models/Workspace");
const AISuggestion = require("../models/AISuggestion");
const { getAIProvider } = require("../services/aiService");
const { getWorkloadByMember } = require("../services/teamService");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

const router = express.Router();
router.use(requireAuth);

async function logSuggestion({ project, workspace, user, kind, provider, input, output, status = "success", errorMessage = "" }) {
  try {
    await AISuggestion.create({ project: project || null, workspace, requestedBy: user, kind, provider, input, output, status, errorMessage });
  } catch (err) {
    // logging failures should never break the actual AI response
    console.warn("[ai] failed to log suggestion:", err.message);
  }
}

// POST /api/ai/analyze-project { workspace, description, technologies }
router.post(
  "/analyze-project",
  asyncHandler(async (req, res) => {
    const { workspace, description, technologies = [], project } = req.body;
    if (!workspace || !description) {
      return res.status(400).json({ message: "workspace and description are required" });
    }
    const provider = getAIProvider();
    const analysis = await provider.analyzeProject({ description, technologies });

    await logSuggestion({ project, workspace, user: req.user._id, kind: "analysis", provider: provider.name, input: { description, technologies }, output: analysis });

    // matchedTemplates is an internal detail used to drive later steps — keep it out of the API response
    const { matchedTemplates, ...publicAnalysis } = analysis;
    res.json({ analysis: publicAnalysis, _internal: { matchedTemplates } });
  })
);

// POST /api/ai/generate-roadmap { workspace, analysis }
router.post(
  "/generate-roadmap",
  asyncHandler(async (req, res) => {
    const { workspace, analysis, project } = req.body;
    if (!workspace || !analysis) {
      return res.status(400).json({ message: "workspace and analysis are required" });
    }
    const provider = getAIProvider();
    const roadmap = await provider.generateRoadmap({ analysis });

    await logSuggestion({ project, workspace, user: req.user._id, kind: "roadmap", provider: provider.name, input: { analysis }, output: roadmap });
    res.json({ roadmap });
  })
);

// POST /api/ai/generate-tasks { workspace, analysis, matchedTemplates, dueDate }
router.post(
  "/generate-tasks",
  asyncHandler(async (req, res) => {
    const { workspace, analysis, matchedTemplates, dueDate, project } = req.body;
    if (!workspace || !analysis) {
      return res.status(400).json({ message: "workspace and analysis are required" });
    }
    const provider = getAIProvider();
    const fullAnalysis = matchedTemplates ? { ...analysis, matchedTemplates } : analysis;
    const items = await provider.generateTaskHierarchy({ analysis: fullAnalysis, dueDate });

    await logSuggestion({ project, workspace, user: req.user._id, kind: "task-generation", provider: provider.name, input: { analysis, dueDate }, output: items });
    res.json({ items });
  })
);

// POST /api/ai/assign-team { workspace, items, memberIds }
router.post(
  "/assign-team",
  asyncHandler(async (req, res) => {
    const { workspace: workspaceId, items, memberIds, project } = req.body;
    if (!workspaceId || !Array.isArray(items)) {
      return res.status(400).json({ message: "workspace and items are required" });
    }
    const ws = await Workspace.findById(workspaceId).populate(
      "members.user",
      "name skills preferredTechnologies experienceLevel initials color title"
    );
    if (!ws) return res.status(404).json({ message: "Workspace not found" });

    let eligible = ws.members.map((m) => m.user).filter(Boolean);
    if (Array.isArray(memberIds) && memberIds.length) {
      const idSet = new Set(memberIds.map(String));
      eligible = eligible.filter((u) => idSet.has(u._id.toString()));
    }
    const members = eligible.map((u) => ({
      id: u._id.toString(), name: u.name, skills: u.skills,
      preferredTechnologies: u.preferredTechnologies, experienceLevel: u.experienceLevel,
    }));

    const workloadByMember = await getWorkloadByMember(ws._id);

    const provider = getAIProvider();
    const assigned = await provider.assignTeam({ items, members, workloadByMember });

    await logSuggestion({ project, workspace: ws._id, user: req.user._id, kind: "team-assignment", provider: provider.name, input: { itemCount: items.length, memberIds }, output: { assignedCount: assigned.length } });
    res.json({ items: assigned });
  })
);

// ── Legacy combined endpoint (kept for backward compatibility) ────────────
// Runs analyze -> generate-tasks -> assign-team and flattens the result into
// the flat { title, priority, ... } shape the original AI Planner screen expects.
router.post(
  "/generate-plan",
  asyncHandler(async (req, res) => {
    const { workspace: workspaceId, description, memberIds } = req.body;
    if (!workspaceId || !description) {
      return res.status(400).json({ message: "workspace and description are required" });
    }
    const ws = await Workspace.findById(workspaceId).populate(
      "members.user",
      "name skills preferredTechnologies experienceLevel initials color title"
    );
    if (!ws) return res.status(404).json({ message: "Workspace not found" });

    let eligible = ws.members.map((m) => m.user).filter(Boolean);
    if (Array.isArray(memberIds) && memberIds.length) {
      const idSet = new Set(memberIds.map(String));
      eligible = eligible.filter((u) => idSet.has(u._id.toString()));
    }
    const members = eligible.map((u) => ({
      id: u._id.toString(), name: u.name, skills: u.skills,
      preferredTechnologies: u.preferredTechnologies, experienceLevel: u.experienceLevel,
    }));

    const provider = getAIProvider();
    const analysis = await provider.analyzeProject({ description, technologies: [] });
    const hierarchy = await provider.generateTaskHierarchy({ analysis });
    const workloadByMember = await getWorkloadByMember(ws._id);
    const assigned = await provider.assignTeam({ items: hierarchy, members, workloadByMember });

    // flatten to "task"-type leaves only, matching the shape the existing draft-review UI expects
    const plan = assigned
      .filter((item) => item.type === "task")
      .slice(0, 10)
      .map((item) => ({
        title: item.title,
        description: item.description,
        priority: item.priority,
        status: "todo",
        assignee: item.assignee,
        dueDate: item.dueDate || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        confidence: item.confidence,
        aiPriorityReason: `Identified as ${item.priority} priority based on your project description and typical dependency ordering for this type of feature.`,
        aiAssignReason: item.aiAssignReason,
        labels: item.labels || [],
      }));

    await logSuggestion({ workspace: ws._id, user: req.user._id, kind: "task-generation", provider: provider.name, input: { description, memberIds }, output: { taskCount: plan.length } });
    res.json({ plan });
  })
);

module.exports = router;
