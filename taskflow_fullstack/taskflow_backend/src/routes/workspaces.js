const express = require("express");
const crypto = require("crypto");
const Workspace = require("../models/Workspace");
const Project = require("../models/Project");
const Activity = require("../models/Activity");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");
const { getWorkloadByMember, getProjectCountByMember } = require("../services/teamService");

const router = express.Router();
router.use(requireAuth);

function genInviteCode() {
  return crypto.randomBytes(4).toString("hex");
}

// GET /api/workspaces  -> all workspaces the user belongs to
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const workspaces = await Workspace.find({ "members.user": req.user._id })
      .populate("owner", "name email initials color")
      .populate("members.user", "name email initials color title skills preferredTechnologies experienceLevel")
      .lean();

    const withCounts = await Promise.all(
      workspaces.map(async (w) => {
        const projectCount = await Project.countDocuments({ workspace: w._id });
        return { ...w, memberCount: w.members.length, projectCount };
      })
    );

    res.json({ workspaces: withCounts });
  })
);

// POST /api/workspaces -> create new workspace, creator becomes admin
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { name, description, plan } = req.body;
    if (!name) return res.status(400).json({ message: "Workspace name is required" });

    const workspace = await Workspace.create({
      name,
      description: description || "",
      plan: plan || "free",
      owner: req.user._id,
      members: [{ user: req.user._id, role: "admin" }],
      inviteCode: genInviteCode(),
    });

    req.user.currentWorkspace = workspace._id;
    await req.user.save();

    await Activity.create({
      workspace: workspace._id,
      actor: req.user._id,
      action: "created workspace",
      target: workspace.name,
      type: "member",
    });

    await workspace.populate("members.user", "name email initials color title skills preferredTechnologies experienceLevel");
    const result = workspace.toObject();
    result.memberCount = workspace.members.length;
    result.projectCount = 0;

    res.status(201).json({ workspace: result });
  })
);

// POST /api/workspaces/join  -> join via invite code
router.post(
  "/join",
  asyncHandler(async (req, res) => {
    const { inviteCode } = req.body;
    const workspace = await Workspace.findOne({ inviteCode });
    if (!workspace) return res.status(404).json({ message: "Invalid invite code" });

    const already = workspace.members.some((m) => m.user.equals(req.user._id));
    if (!already) {
      workspace.members.push({ user: req.user._id, role: "developer" });
      await workspace.save();
      await Activity.create({
        workspace: workspace._id,
        actor: req.user._id,
        action: "joined workspace",
        target: workspace.name,
        type: "member",
      });
    }

    req.user.currentWorkspace = workspace._id;
    await req.user.save();

    await workspace.populate("members.user", "name email initials color title skills preferredTechnologies experienceLevel");
    const projectCount = await Project.countDocuments({ workspace: workspace._id });
    const result = workspace.toObject();
    result.memberCount = workspace.members.length;
    result.projectCount = projectCount;

    res.json({ workspace: result });
  })
);

// GET /api/workspaces/:id
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const workspace = await Workspace.findById(req.params.id).populate(
      "members.user",
      "name email initials color title skills experience"
    );
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    res.json({ workspace });
  })
);

// PUT /api/workspaces/:id
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    const { name, description, plan } = req.body;
    if (name !== undefined) workspace.name = name;
    if (description !== undefined) workspace.description = description;
    if (plan !== undefined) workspace.plan = plan;
    await workspace.save();
    res.json({ workspace });
  })
);

// DELETE /api/workspaces/:id
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    if (!workspace.owner.equals(req.user._id)) {
      return res.status(403).json({ message: "Only the owner can delete this workspace" });
    }
    await Project.deleteMany({ workspace: workspace._id });
    await workspace.deleteOne();
    res.json({ message: "Workspace deleted" });
  })
);

// GET /api/workspaces/:id/team-overview — members with computed workload/availability,
// used by the "select eligible team members" step before AI assignment.
router.get(
  "/:id/team-overview",
  asyncHandler(async (req, res) => {
    const workspace = await Workspace.findById(req.params.id).populate(
      "members.user",
      "name email initials color title skills preferredTechnologies experienceLevel yearsOfExperience availability"
    );
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });

    const [workload, projectCounts] = await Promise.all([
      getWorkloadByMember(workspace._id),
      getProjectCountByMember(workspace._id),
    ]);

    const team = workspace.members
      .filter((m) => m.user)
      .map((m) => ({
        id: m.user._id,
        name: m.user.name,
        title: m.user.title,
        initials: m.user.initials,
        color: m.user.color,
        role: m.role,
        skills: m.user.skills,
        preferredTechnologies: m.user.preferredTechnologies,
        experienceLevel: m.user.experienceLevel,
        yearsOfExperience: m.user.yearsOfExperience,
        availability: m.user.availability,
        activeTasks: workload[m.user._id.toString()] || 0,
        projectsAssigned: projectCounts[m.user._id.toString()] || 0,
      }));

    res.json({ team });
  })
);

// PUT /api/workspaces/:id/members/:userId  -> change member role
router.put(
  "/:id/members/:userId",
  asyncHandler(async (req, res) => {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    const member = workspace.members.find((m) => m.user.equals(req.params.userId));
    if (!member) return res.status(404).json({ message: "Member not found" });
    member.role = req.body.role || member.role;
    await workspace.save();
    res.json({ workspace });
  })
);

// DELETE /api/workspaces/:id/members/:userId
router.delete(
  "/:id/members/:userId",
  asyncHandler(async (req, res) => {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) return res.status(404).json({ message: "Workspace not found" });
    workspace.members = workspace.members.filter((m) => !m.user.equals(req.params.userId));
    await workspace.save();
    res.json({ workspace });
  })
);

module.exports = router;
