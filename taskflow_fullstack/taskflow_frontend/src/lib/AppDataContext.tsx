import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  authApi,
  workspaceApi,
  projectApi,
  taskApi,
  aiApi,
  notificationApi,
  activityApi,
  dashboardApi,
  getToken,
  setToken,
  clearToken,
  ApiError,
} from "./api";
import type {
  ApiUser,
  ApiWorkspace,
  ApiProject,
  ApiTask,
  ApiNotification,
  ApiActivity,
  AiPlanItem,
  TeamOverviewMember,
  DashboardData,
} from "./types";

interface AppDataContextValue {
  // auth
  user: ApiUser | null;
  authLoading: boolean; // true while checking an existing session on first load
  authBusy: boolean; // true while a login/signup request is in flight
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  updateProfile: (data: {
    title?: string; skills?: string[]; experience?: string; bio?: string;
    preferredTechnologies?: string[]; experienceLevel?: string; yearsOfExperience?: number;
    availability?: { workingHours?: string; timezone?: string; status?: string };
  }) => Promise<void>;
  clearAuthError: () => void;
  forgotPassword: (email: string) => Promise<string | undefined>;
  resetPassword: (token: string, password: string) => Promise<void>;

  // workspaces
  workspaces: ApiWorkspace[];
  currentWorkspace: ApiWorkspace | null;
  setCurrentWorkspaceId: (id: string) => void;
  createWorkspace: (name: string, description?: string) => Promise<ApiWorkspace>;
  joinWorkspace: (inviteCode: string) => Promise<ApiWorkspace>;
  refreshWorkspaces: () => Promise<ApiWorkspace[]>;

  // projects
  projects: ApiProject[];
  currentProject: ApiProject | null;
  setCurrentProjectId: (id: string) => void;
  refreshProjects: () => Promise<ApiProject[]>;

  // tasks
  tasks: ApiTask[];
  refreshTasks: (projectId?: string) => Promise<ApiTask[]>;
  updateTaskStatus: (taskId: string, status: ApiTask["status"]) => Promise<void>;

  // notifications
  notifications: ApiNotification[];
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  // activity
  activity: ApiActivity[];
  refreshActivity: () => Promise<void>;

  // AI planner draft flow
  draftPlan: AiPlanItem[] | null;
  draftProjectName: string;
  draftProjectDescription: string;
  draftProjectFields: DraftProjectFields;
  setDraftProjectFields: (fields: DraftProjectFields) => void;
  generatePlan: (projectName: string, description: string, memberIds?: string[]) => Promise<void>;
  setDraftPlan: (plan: AiPlanItem[] | null) => void;
  approvePlan: (items?: AiPlanItem[]) => Promise<void>;

  // team selection (for the "choose eligible members" step before AI assignment)
  teamOverview: TeamOverviewMember[];
  refreshTeamOverview: () => Promise<void>;

  // dashboard
  dashboard: DashboardData | null;
  refreshDashboard: () => Promise<void>;

  loading: {
    workspaces: boolean;
    projects: boolean;
    tasks: boolean;
  };
}

export interface DraftProjectFields {
  priority: "critical" | "high" | "medium" | "low";
  expectedTeamSize: number;
  budget: string;
  technologies: string[];
  repoLink: string;
  dueDate: string;
}

const DEFAULT_DRAFT_FIELDS: DraftProjectFields = {
  priority: "medium", expectedTeamSize: 0, budget: "", technologies: [], repoLink: "", dueDate: "",
};

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<ApiWorkspace[]>([]);
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState<string | null>(null);

  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);

  const [tasks, setTasks] = useState<ApiTask[]>([]);
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [activity, setActivity] = useState<ApiActivity[]>([]);

  const [draftPlan, setDraftPlan] = useState<AiPlanItem[] | null>(null);
  const [draftProjectName, setDraftProjectName] = useState("");
  const [draftProjectDescription, setDraftProjectDescription] = useState("");
  const [draftProjectFields, setDraftProjectFields] = useState<DraftProjectFields>(DEFAULT_DRAFT_FIELDS);

  const [teamOverview, setTeamOverviewState] = useState<TeamOverviewMember[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => w._id === currentWorkspaceId) || workspaces[0] || null,
    [workspaces, currentWorkspaceId]
  );
  const currentProject = useMemo(
    () => projects.find((p) => p._id === currentProjectId) || projects[0] || null,
    [projects, currentProjectId]
  );

  // ── bootstrap: check for an existing session ───────────
  useEffect(() => {
    const token = getToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }
    authApi
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => clearToken())
      .finally(() => setAuthLoading(false));
  }, []);

  // ── auth actions ────────────────────────────────────────
  const login = useCallback(async (email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { token, user } = await authApi.login({ email, password });
      setToken(token);
      setUser(user);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { token, user } = await authApi.signup({ name, email, password });
      setToken(token);
      setUser(user);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      throw err;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setWorkspaces([]);
    setProjects([]);
    setTasks([]);
    setNotifications([]);
    setActivity([]);
    setCurrentWorkspaceId(null);
    setCurrentProjectId(null);
    setDraftPlan(null);
  }, []);

  const updateProfile = useCallback(
    async (data: {
      title?: string; skills?: string[]; experience?: string; bio?: string;
      preferredTechnologies?: string[]; experienceLevel?: string; yearsOfExperience?: number;
      availability?: { workingHours?: string; timezone?: string; status?: string };
    }) => {
      const { user } = await authApi.updateProfile(data);
      setUser(user);
    },
    []
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const forgotPassword = useCallback(async (email: string) => {
    const { devToken } = await authApi.forgotPassword(email);
    return devToken;
  }, []);

  const resetPassword = useCallback(async (token: string, password: string) => {
    await authApi.resetPassword(token, password);
  }, []);

  // ── workspaces ──────────────────────────────────────────
  const refreshWorkspaces = useCallback(async () => {
    setLoadingWorkspaces(true);
    try {
      const { workspaces } = await workspaceApi.list();
      setWorkspaces(workspaces);
      return workspaces;
    } finally {
      setLoadingWorkspaces(false);
    }
  }, []);

  const createWorkspace = useCallback(async (name: string, description?: string) => {
    const { workspace } = await workspaceApi.create({ name, description });
    setWorkspaces((prev) => [...prev, workspace]);
    setCurrentWorkspaceId(workspace._id);
    return workspace;
  }, []);

  const joinWorkspace = useCallback(async (inviteCode: string) => {
    const { workspace } = await workspaceApi.join(inviteCode);
    setWorkspaces((prev) => {
      const exists = prev.some((w) => w._id === workspace._id);
      return exists ? prev.map((w) => (w._id === workspace._id ? workspace : w)) : [...prev, workspace];
    });
    setCurrentWorkspaceId(workspace._id);
    return workspace;
  }, []);

  // load workspaces once the user is known
  useEffect(() => {
    if (!user) return;
    refreshWorkspaces();
  }, [user, refreshWorkspaces]);

  // ── projects ────────────────────────────────────────────
  const refreshProjects = useCallback(async () => {
    if (!currentWorkspace) {
      setProjects([]);
      return [];
    }
    setLoadingProjects(true);
    try {
      const { projects } = await projectApi.list(currentWorkspace._id);
      setProjects(projects);
      return projects;
    } finally {
      setLoadingProjects(false);
    }
  }, [currentWorkspace]);

  useEffect(() => {
    if (currentWorkspace) refreshProjects();
    else setProjects([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWorkspace?._id]);

  // ── tasks ───────────────────────────────────────────────
  const refreshTasks = useCallback(
    async (projectId?: string) => {
      const pid = projectId || currentProject?._id;
      if (!pid) {
        setTasks([]);
        return [];
      }
      setLoadingTasks(true);
      try {
        const { tasks } = await taskApi.list({ project: pid });
        setTasks(tasks);
        return tasks;
      } finally {
        setLoadingTasks(false);
      }
    },
    [currentProject]
  );

  useEffect(() => {
    if (currentProject) refreshTasks(currentProject._id);
    else setTasks([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProject?._id]);

  const updateTaskStatus = useCallback(async (taskId: string, status: ApiTask["status"]) => {
    setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status } : t)));
    try {
      await taskApi.update(taskId, { status });
    } catch (err) {
      // revert on failure by refetching
      refreshTasks();
      throw err;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── notifications ───────────────────────────────────────
  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    const { notifications } = await notificationApi.list();
    setNotifications(notifications);
  }, [user]);

  useEffect(() => {
    if (user) refreshNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    await notificationApi.markRead(id);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await notificationApi.markAllRead();
  }, []);

  // ── activity ────────────────────────────────────────────
  const refreshActivity = useCallback(async () => {
    if (!currentWorkspace) {
      setActivity([]);
      return;
    }
    const { activity } = await activityApi.list(currentWorkspace._id);
    setActivity(activity);
  }, [currentWorkspace]);

  useEffect(() => {
    refreshActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWorkspace?._id]);

  // ── AI planner draft flow ───────────────────────────────
  const generatePlan = useCallback(
    async (projectName: string, description: string, memberIds?: string[]) => {
      let workspace = currentWorkspace;
      if (!workspace) {
        workspace = await createWorkspace("My Workspace", "Default workspace");
      }
      const { plan } = await aiApi.generatePlan(workspace._id, description, memberIds);
      setDraftPlan(plan);
      setDraftProjectName(projectName);
      setDraftProjectDescription(description);
    },
    [currentWorkspace, createWorkspace]
  );

  const approvePlan = useCallback(async (items?: AiPlanItem[]) => {
    const plan = items || draftPlan;
    if (!plan || !currentWorkspace) return;

    const { project } = await projectApi.create({
      workspace: currentWorkspace._id,
      name: draftProjectName || "New Project",
      description: draftProjectDescription,
      status: "active",
      priority: draftProjectFields.priority,
      expectedTeamSize: draftProjectFields.expectedTeamSize || undefined,
      budget: draftProjectFields.budget ? Number(draftProjectFields.budget) : undefined,
      technologies: draftProjectFields.technologies,
      repoLink: draftProjectFields.repoLink,
      dueDate: draftProjectFields.dueDate || undefined,
    });

    for (const item of plan) {
      await taskApi.create({
        project: project._id,
        workspace: currentWorkspace._id,
        title: item.title,
        description: item.description,
        priority: item.priority,
        status: item.status,
        assignee: item.assignee || undefined,
        dueDate: item.dueDate,
        confidence: item.confidence,
        aiPriorityReason: item.aiPriorityReason,
        aiAssignReason: item.aiAssignReason,
        labels: item.labels,
      });
    }

    setDraftPlan(null);
    setDraftProjectFields(DEFAULT_DRAFT_FIELDS);
    await refreshProjects();
    setCurrentProjectId(project._id);
    await refreshTasks(project._id);
    await refreshActivity();
  }, [draftPlan, currentWorkspace, draftProjectName, draftProjectDescription, draftProjectFields, refreshProjects, refreshTasks, refreshActivity]);

  // ── team overview (eligible members for AI assignment) ─
  const refreshTeamOverview = useCallback(async () => {
    if (!currentWorkspace) { setTeamOverviewState([]); return; }
    const { team } = await workspaceApi.teamOverview(currentWorkspace._id);
    setTeamOverviewState(team);
  }, [currentWorkspace]);

  useEffect(() => {
    if (currentWorkspace) refreshTeamOverview();
    else setTeamOverviewState([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWorkspace?._id]);

  // ── dashboard ───────────────────────────────────────────
  const refreshDashboard = useCallback(async () => {
    if (!currentWorkspace) { setDashboard(null); return; }
    const data = await dashboardApi.get(currentWorkspace._id);
    setDashboard(data);
  }, [currentWorkspace]);

  useEffect(() => {
    if (currentWorkspace) refreshDashboard();
    else setDashboard(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWorkspace?._id, tasks.length]);

  const value: AppDataContextValue = {
    user,
    authLoading,
    authBusy,
    authError,
    login,
    signup,
    logout,
    updateProfile,
    clearAuthError,
    forgotPassword,
    resetPassword,

    workspaces,
    currentWorkspace,
    setCurrentWorkspaceId,
    createWorkspace,
    joinWorkspace,
    refreshWorkspaces,

    projects,
    currentProject,
    setCurrentProjectId,
    refreshProjects,

    tasks,
    refreshTasks,
    updateTaskStatus,

    notifications,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,

    activity,
    refreshActivity,

    draftPlan,
    draftProjectName,
    draftProjectDescription,
    draftProjectFields,
    setDraftProjectFields,
    generatePlan,
    setDraftPlan,
    approvePlan,

    teamOverview,
    refreshTeamOverview,

    dashboard,
    refreshDashboard,

    loading: {
      workspaces: loadingWorkspaces,
      projects: loadingProjects,
      tasks: loadingTasks,
    },
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used within an AppDataProvider");
  return ctx;
}
