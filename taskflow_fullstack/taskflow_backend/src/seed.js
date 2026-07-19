// Seeds the database with a demo user, workspace, project, and a few tasks.
// Run with: npm run seed
require("dotenv").config();
const bcrypt = require("bcryptjs");
const { connectDB } = require("./utils/db");
const mongoose = require("mongoose");

const User = require("./models/User");
const Workspace = require("./models/Workspace");
const Project = require("./models/Project");
const Task = require("./models/Task");
const Notification = require("./models/Notification");
const Activity = require("./models/Activity");

async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Workspace.deleteMany({}),
    Project.deleteMany({}),
    Task.deleteMany({}),
    Notification.deleteMany({}),
    Activity.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash("password123", 10);

  const [alex, sarah, marcus, priya, jordan] = await User.create([
    { name: "Alex Chen", email: "alex@taskflow.ai", passwordHash, title: "Lead Frontend Engineer", skills: ["React", "TypeScript", "Next.js", "GraphQL"], preferredTechnologies: ["React", "TypeScript"], experienceLevel: "Advanced", yearsOfExperience: 5, experience: "Senior · 5+ yrs", bio: "Frontend lead who loves clean component architecture.", initials: "AC", color: "#6366f1", profileComplete: true, emailVerified: true },
    { name: "Sarah Kim", email: "sarah@taskflow.ai", passwordHash, title: "Backend Engineer", skills: ["Node.js", "PostgreSQL", "Redis", "Express"], preferredTechnologies: ["Node.js", "PostgreSQL"], experienceLevel: "Intermediate", yearsOfExperience: 3, experience: "Mid-level · 3 yrs", bio: "Backend engineer focused on reliable, well-tested APIs.", initials: "SK", color: "#8b5cf6", profileComplete: true, emailVerified: true },
    { name: "Marcus Torres", email: "marcus@taskflow.ai", passwordHash, title: "DevOps Engineer", skills: ["Docker", "Kubernetes", "AWS", "Terraform"], preferredTechnologies: ["Docker", "Kubernetes", "AWS"], experienceLevel: "Advanced", yearsOfExperience: 6, experience: "Senior · 6 yrs", bio: "Keeps everything deployed, monitored and scaling smoothly.", initials: "MT", color: "#06b6d4", profileComplete: true, emailVerified: true },
    { name: "Priya Patel", email: "priya@taskflow.ai", passwordHash, title: "Full Stack Engineer", skills: ["Python", "FastAPI", "ML/AI", "React"], preferredTechnologies: ["Python", "ML/AI"], experienceLevel: "Intermediate", yearsOfExperience: 2, experience: "Mid-level · 2 yrs", bio: "Full-stack engineer with a growing focus on applied ML.", initials: "PP", color: "#f59e0b", profileComplete: true, emailVerified: true },
    { name: "Jordan Lee", email: "jordan@taskflow.ai", passwordHash, title: "UI/UX Designer", skills: ["Figma", "CSS", "Accessibility", "Prototyping"], preferredTechnologies: ["Figma"], experienceLevel: "Beginner", yearsOfExperience: 1, experience: "Junior · 1 yr", bio: "Designer who cares deeply about accessible, usable interfaces.", initials: "JL", color: "#ec4899", profileComplete: true, emailVerified: true },
  ]);

  const workspace = await Workspace.create({
    name: "TaskFlow HQ",
    description: "Main workspace for the TaskFlow AI product team",
    plan: "pro",
    owner: alex._id,
    inviteCode: "demo1234",
    members: [
      { user: alex._id, role: "admin" },
      { user: sarah._id, role: "developer" },
      { user: marcus._id, role: "developer" },
      { user: priya._id, role: "developer" },
      { user: jordan._id, role: "designer" },
    ],
  });

  await User.updateMany({ _id: { $in: [alex._id, sarah._id, marcus._id, priya._id, jordan._id] } }, { currentWorkspace: workspace._id });

  const project = await Project.create({
    workspace: workspace._id,
    name: "TaskFlow AI Platform",
    description: "Core AI-powered task management platform for software teams",
    status: "active",
    priority: "high",
    members: [alex._id, sarah._id, marcus._id, priya._id, jordan._id],
    expectedTeamSize: 5,
    technologies: ["React", "Node.js", "MongoDB", "AI"],
    repoLink: "https://github.com/taskflow-ai/platform",
    dueDate: new Date("2026-09-01"),
    createdBy: alex._id,
  });

  await Task.create([
    { project: project._id, workspace: workspace._id, title: "Design and implement authentication system", description: "JWT-based auth with refresh token rotation and OAuth2.", priority: "critical", status: "todo", assignee: sarah._id, dueDate: new Date("2026-07-20"), confidence: 94, aiPriorityReason: "Authentication is the critical-path blocker for every other feature.", aiAssignReason: "Sarah has direct Node.js experience matching JWT and session management.", labels: ["backend", "security"], createdBy: alex._id },
    { project: project._id, workspace: workspace._id, title: "Set up CI/CD pipeline and cloud infrastructure", description: "GitHub Actions, Docker, Kubernetes manifests.", priority: "critical", status: "todo", assignee: marcus._id, dueDate: new Date("2026-07-18"), confidence: 91, aiPriorityReason: "Infrastructure must be stable before features can be deployed.", aiAssignReason: "Marcus specialises in Docker, Kubernetes and AWS.", labels: ["devops", "infra"], createdBy: alex._id },
    { project: project._id, workspace: workspace._id, title: "Build project dashboard and analytics views", description: "Real-time metrics, velocity charts, burndown views.", priority: "high", status: "todo", assignee: alex._id, dueDate: new Date("2026-07-25"), confidence: 88, aiPriorityReason: "The dashboard is the primary daily touchpoint for every user.", aiAssignReason: "Alex leads frontend with deep React and charting experience.", labels: ["frontend", "analytics"], createdBy: alex._id },
    { project: project._id, workspace: workspace._id, title: "Implement AI task-generation engine", description: "Parses descriptions and produces structured task plans.", priority: "high", status: "in-progress", assignee: priya._id, dueDate: new Date("2026-07-28"), confidence: 86, aiPriorityReason: "The AI engine is the product's core differentiator.", aiAssignReason: "Priya has hands-on ML/AI and full-stack experience.", labels: ["ai", "backend", "core"], createdBy: alex._id },
  ]);

  await Notification.create([
    { user: alex._id, type: "ai", title: "AI plan ready", body: "Your project plan for 'TaskFlow AI Platform' has been generated.", read: false },
    { user: alex._id, type: "task", title: "Task assigned to you", body: "You were assigned: Build project dashboard and analytics views", read: false },
  ]);

  await Activity.create([
    { workspace: workspace._id, actor: alex._id, action: "created workspace", target: workspace.name, type: "member" },
    { workspace: workspace._id, actor: alex._id, action: "created project", target: project.name, type: "project" },
  ]);

  console.log("Seed complete.");
  console.log("Demo login -> email: alex@taskflow.ai  password: password123");
  console.log("Workspace invite code -> demo1234");

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
