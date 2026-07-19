export type Priority = "critical" | "high" | "medium" | "low";
export type TaskStatus = "todo" | "in-progress" | "review" | "done";
export type MemberRole = WorkspaceRole;
export type ProjectStatus = "active" | "planning" | "completed" | "paused";

export type ExperienceLevel = "Beginner" | "Intermediate" | "Advanced" | "Expert";
export type WorkspaceRole = "admin" | "manager" | "developer" | "designer" | "qa" | "viewer";
export type TaskType = "epic" | "story" | "task" | "subtask";

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  title: string;
  bio: string;
  profilePicture: string;
  skills: string[];
  preferredTechnologies: string[];
  experienceLevel: ExperienceLevel;
  yearsOfExperience: number;
  experience: string;
  availability: { workingHours: string; timezone: string; status: "available" | "busy" | "away" };
  initials: string;
  color: string;
  profileComplete: boolean;
  currentWorkspace: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface TeamOverviewMember {
  id: string;
  name: string;
  title: string;
  initials: string;
  color: string;
  role: WorkspaceRole;
  skills: string[];
  preferredTechnologies: string[];
  experienceLevel: ExperienceLevel;
  yearsOfExperience: number;
  availability: { workingHours: string; timezone: string; status: string };
  activeTasks: number;
  projectsAssigned: number;
}

export interface DashboardData {
  projectCount: number;
  taskCount: number;
  activeTasks: number;
  completedTasks: number;
  overdueTasks: number;
  upcomingDeadlines: number;
  avgConfidence: number;
  priorityDistribution: { priority: string; count: number }[];
  statusBreakdown: { status: string; count: number }[];
  velocity: { weekStart: string; completed: number; planned: number }[];
  workloadByMember: { userId: string; name: string; initials: string; color: string; activeTasks: number }[];
  memberCount: number;
}

export interface WorkspaceMember {
  user: string | ApiUser;
  role: MemberRole;
  joinedAt: string;
}

export interface ApiWorkspace {
  _id: string;
  name: string;
  description: string;
  plan: "free" | "pro" | "enterprise";
  owner: string | ApiUser;
  members: WorkspaceMember[];
  memberCount: number;
  projectCount: number;
  inviteCode?: string;
  createdAt: string;
}

export interface ApiProject {
  _id: string;
  workspace: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: Priority;
  members: ApiUser[] | string[];
  expectedTeamSize: number;
  taskCount: number;
  completedTasks: number;
  dueDate: string | null;
  budget: number | null;
  technologies: string[];
  repoLink: string;
  createdAt: string;
}

export interface ApiTask {
  _id: string;
  project: string;
  workspace: string;
  type: TaskType;
  parent: string | null;
  dependencies: string[];
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  assignee: ApiUser | string | null;
  dueDate: string | null;
  estimatedHours: number | null;
  confidence: number;
  aiPriorityReason: string;
  aiAssignReason: string;
  labels: string[];
  commentCount?: number;
  createdAt: string;
}

export interface ApiComment {
  _id: string;
  task: string;
  author: ApiUser;
  text: string;
  createdAt: string;
}

export interface ApiNotification {
  _id: string;
  user: string;
  type: "ai" | "task" | "member" | "comment" | "system";
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ApiActivity {
  _id: string;
  workspace: string;
  actor: ApiUser;
  action: string;
  target: string;
  type: "task" | "ai" | "member" | "project" | "comment";
  createdAt: string;
}

export interface AiPlanItem {
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  assignee: string | null;
  dueDate: string;
  confidence: number;
  aiPriorityReason: string;
  aiAssignReason: string;
  labels: string[];
}
