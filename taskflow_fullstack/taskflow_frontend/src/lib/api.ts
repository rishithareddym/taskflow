import type {
  ApiUser,
  ApiWorkspace,
  ApiProject,
  ApiTask,
  ApiComment,
  ApiNotification,
  ApiActivity,
  AiPlanItem,
  TeamOverviewMember,
  DashboardData,
} from "./types";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "taskflow_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...options, headers });
  } catch (err) {
    throw new ApiError(
      "Could not reach the server. Is the backend running on the configured VITE_API_URL?",
      0
    );
  }

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json().catch(() => ({})) : null;

  if (!res.ok) {
    throw new ApiError(body?.message || `Request failed (${res.status})`, res.status);
  }
  return body as T;
}

// ── Auth ────────────────────────────────────────────────
export const authApi = {
  signup: (data: { name: string; email: string; password: string }) =>
    request<{ token: string; user: ApiUser }>("/auth/signup", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: ApiUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  me: () => request<{ user: ApiUser }>("/auth/me"),
  updateProfile: (data: {
    title?: string; skills?: string[]; experience?: string; bio?: string;
    preferredTechnologies?: string[]; experienceLevel?: string; yearsOfExperience?: number;
    availability?: { workingHours?: string; timezone?: string; status?: string };
  }) =>
    request<{ user: ApiUser }>("/auth/profile", {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  forgotPassword: (email: string) =>
    request<{ message: string; devToken?: string }>("/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),
  resetPassword: (token: string, password: string) =>
    request<{ message: string }>("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),
};

// ── Workspaces ──────────────────────────────────────────
export const workspaceApi = {
  list: () => request<{ workspaces: ApiWorkspace[] }>("/workspaces"),
  create: (data: { name: string; description?: string; plan?: string }) =>
    request<{ workspace: ApiWorkspace }>("/workspaces", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  join: (inviteCode: string) =>
    request<{ workspace: ApiWorkspace }>("/workspaces/join", {
      method: "POST",
      body: JSON.stringify({ inviteCode }),
    }),
  get: (id: string) => request<{ workspace: ApiWorkspace }>(`/workspaces/${id}`),
  teamOverview: (id: string) => request<{ team: TeamOverviewMember[] }>(`/workspaces/${id}/team-overview`),
};

// ── Projects ────────────────────────────────────────────
export const projectApi = {
  list: (workspaceId: string) =>
    request<{ projects: ApiProject[] }>(`/projects?workspace=${workspaceId}`),
  create: (data: {
    workspace: string;
    name: string;
    description?: string;
    status?: string;
    members?: string[];
    dueDate?: string;
    priority?: string;
    expectedTeamSize?: number;
    budget?: number;
    technologies?: string[];
    repoLink?: string;
  }) =>
    request<{ project: ApiProject }>("/projects", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  get: (id: string) => request<{ project: ApiProject }>(`/projects/${id}`),
};

// ── Tasks ───────────────────────────────────────────────
export const taskApi = {
  list: (params: { project?: string; workspace?: string }) => {
    const qs = new URLSearchParams(params as Record<string, string>).toString();
    return request<{ tasks: ApiTask[] }>(`/tasks?${qs}`);
  },
  create: (data: Partial<ApiTask> & { project: string; workspace: string; title: string }) =>
    request<{ task: ApiTask }>("/tasks", { method: "POST", body: JSON.stringify(data) }),
  update: (id: string, data: Partial<ApiTask>) =>
    request<{ task: ApiTask }>(`/tasks/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  remove: (id: string) => request<{ message: string }>(`/tasks/${id}`, { method: "DELETE" }),
  get: (id: string) => request<{ task: ApiTask; comments: ApiComment[] }>(`/tasks/${id}`),
  addComment: (id: string, text: string) =>
    request<{ comment: ApiComment }>(`/tasks/${id}/comments`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
};

// ── AI Planner ──────────────────────────────────────────
export const aiApi = {
  generatePlan: (workspace: string, description: string, memberIds?: string[]) =>
    request<{ plan: AiPlanItem[] }>("/ai/generate-plan", {
      method: "POST",
      body: JSON.stringify({ workspace, description, memberIds }),
    }),
};

// ── Dashboard ───────────────────────────────────────────
export const dashboardApi = {
  get: (workspaceId: string) => request<DashboardData>(`/dashboard?workspace=${workspaceId}`),
};

// ── Notifications ───────────────────────────────────────
export const notificationApi = {
  list: () => request<{ notifications: ApiNotification[] }>("/notifications"),
  markRead: (id: string) =>
    request<{ notification: ApiNotification }>(`/notifications/${id}/read`, { method: "PUT" }),
  markAllRead: () => request<{ message: string }>("/notifications/read-all", { method: "PUT" }),
};

// ── Activity ────────────────────────────────────────────
export const activityApi = {
  list: (workspaceId: string) =>
    request<{ activity: ApiActivity[] }>(`/activity?workspace=${workspaceId}`),
};

export { ApiError };
