import React, { useEffect, useState } from "react";
import {
  LayoutDashboard, Building2, FolderKanban, Bell, User, Settings,
  ChevronRight, ChevronDown, Plus, Search, Filter, MoreHorizontal,
  Sparkles, Zap, Check, X, Edit2, Trash2, ArrowRight, LogOut,
  MessageSquare, Calendar, Flag, Clock, Activity, Users, Shield,
  TrendingUp, CheckCircle, ArrowUpRight, Brain, Layers, PlayCircle,
  RefreshCw, Copy, Key, CreditCard, Send, Monitor, Server,
  Cloud, Smartphone, Globe, Star, GitBranch, Lock, Hash, AlertCircle,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";
import { useAppData } from "../lib/AppDataContext";
import { taskApi } from "../lib/api";
import type {
  ApiTask, ApiUser, ApiProject, ApiWorkspace, AiPlanItem,
  Priority as ApiPriority, TaskStatus as ApiTaskStatus,
  TeamOverviewMember, DashboardData,
} from "../lib/types";

function fmtDate(d: string | null | undefined): string {
  if (!d) return "No due date";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "No due date";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function fmtDateTime(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function resolveUser(u: ApiUser | string | null | undefined): ApiUser | null {
  if (!u || typeof u === "string") return null;
  return u;
}

// ─── TYPES ────────────────────────────────────────────────────
type Screen =
  | "landing" | "login" | "signup" | "profile-setup"
  | "dashboard" | "workspaces" | "projects" | "ai-planner"
  | "ai-draft" | "kanban" | "notifications" | "activity"
  | "profile" | "settings";

type Priority = "critical" | "high" | "medium" | "low";
type TaskStatus = "todo" | "in-progress" | "review" | "done";
type MemberRole = "admin" | "manager" | "developer" | "designer" | "qa" | "viewer";

interface Member {
  id: string; name: string; email: string; role: MemberRole;
  skills: string[]; experience: string; initials: string;
  color: string; title: string;
}
interface Task {
  id: string; title: string; description: string;
  priority: Priority; status: TaskStatus; assigneeId: string | null;
  dueDate: string; confidence: number; aiPriorityReason: string;
  aiAssignReason: string; comments: number; labels: string[];
  type: "epic" | "story" | "task" | "subtask";
}
interface Project {
  id: string; name: string; description: string;
  status: "active" | "planning" | "completed" | "paused";
  memberIds: string[]; taskCount: number; completedTasks: number; dueDate: string;
}
interface Workspace {
  id: string; name: string; description: string;
  plan: "free" | "pro" | "enterprise";
  memberCount: number; projectCount: number; createdAt: string;
}
interface NotifItem {
  id: string; type: "ai" | "task" | "member" | "comment" | "system";
  title: string; body: string; timestamp: string; read: boolean;
}
interface ActivityItem {
  id: string; actor: string; initials: string; color: string;
  action: string; target: string; timestamp: string;
  type: "task" | "ai" | "member" | "project" | "comment";
}

// ─── MAPPERS: real API data -> the UI shapes above ─────────────
function mapMember(u: ApiUser, role: MemberRole = "developer"): Member {
  return {
    id: u.id, name: u.name, email: u.email, role,
    skills: u.skills || [], experience: u.experience || "—",
    initials: u.initials || u.name.slice(0, 2).toUpperCase(),
    color: u.color || "#6366f1", title: u.title || "Team member",
  };
}
function mapTask(t: ApiTask): Task {
  const assignee = resolveUser(t.assignee);
  return {
    id: t._id, title: t.title, description: t.description,
    priority: t.priority, status: t.status,
    assigneeId: assignee ? assignee.id : (typeof t.assignee === "string" ? t.assignee : null),
    dueDate: fmtDate(t.dueDate), confidence: t.confidence,
    aiPriorityReason: t.aiPriorityReason, aiAssignReason: t.aiAssignReason,
    comments: t.commentCount ?? 0, labels: t.labels || [], type: t.type || "task",
  };
}
function mapProject(p: ApiProject): Project {
  const memberIds = (p.members || []).map((m) => (typeof m === "string" ? m : m.id));
  return {
    id: p._id, name: p.name, description: p.description, status: p.status,
    memberIds, taskCount: p.taskCount, completedTasks: p.completedTasks,
    dueDate: fmtDate(p.dueDate),
  };
}
function mapWorkspace(w: ApiWorkspace): Workspace {
  return {
    id: w._id, name: w.name, description: w.description, plan: w.plan,
    memberCount: w.memberCount ?? w.members?.length ?? 0,
    projectCount: w.projectCount ?? 0,
    createdAt: fmtDate(w.createdAt),
  };
}
function mapNotif(n: import("../lib/types").ApiNotification): NotifItem {
  return { id: n._id, type: n.type, title: n.title, body: n.body, timestamp: fmtDateTime(n.createdAt), read: n.read };
}
function mapActivity(a: import("../lib/types").ApiActivity): ActivityItem {
  const actor = resolveUser(a.actor);
  return {
    id: a._id, actor: actor?.name || "Someone",
    initials: actor?.initials || "?", color: actor?.color || "#6366f1",
    action: a.action, target: a.target, timestamp: fmtDateTime(a.createdAt), type: a.type,
  };
}
function draftItemToTask(item: AiPlanItem, index: number): Task {
  return {
    id: `draft-${index}`, title: item.title, description: item.description,
    priority: item.priority, status: item.status, assigneeId: item.assignee,
    dueDate: fmtDate(item.dueDate), confidence: item.confidence,
    aiPriorityReason: item.aiPriorityReason, aiAssignReason: item.aiAssignReason,
    comments: 0, labels: item.labels, type: "task",
  };
}

// ─── PRIORITY / STATUS CONFIGS ────────────────────────────────
const PC: Record<Priority, { label: string; textCls: string; bgCls: string; dot: string }> = {
  critical: { label: "Critical", textCls: "text-red-400",    bgCls: "bg-red-500/10 border-red-500/20",     dot: "bg-red-400" },
  high:     { label: "High",     textCls: "text-amber-400",  bgCls: "bg-amber-500/10 border-amber-500/20",  dot: "bg-amber-400" },
  medium:   { label: "Medium",   textCls: "text-indigo-400", bgCls: "bg-indigo-500/10 border-indigo-500/20", dot: "bg-indigo-400" },
  low:      { label: "Low",      textCls: "text-emerald-400",bgCls: "bg-emerald-500/10 border-emerald-500/20",dot: "bg-emerald-400" },
};
const SC: Record<TaskStatus, { label: string; textCls: string; bgCls: string; dot: string }> = {
  "todo":        { label: "To Do",       textCls: "text-slate-400",  bgCls: "bg-slate-500/10 border-slate-500/20",  dot: "bg-slate-400" },
  "in-progress": { label: "In Progress", textCls: "text-blue-400",   bgCls: "bg-blue-500/10 border-blue-500/20",    dot: "bg-blue-400" },
  "review":      { label: "Review",      textCls: "text-violet-400", bgCls: "bg-violet-500/10 border-violet-500/20", dot: "bg-violet-400" },
  "done":        { label: "Done",        textCls: "text-emerald-400",bgCls: "bg-emerald-500/10 border-emerald-500/20",dot: "bg-emerald-400" },
};

// ─── SHARED SMALL COMPONENTS ──────────────────────────────────
function Avatar({ initials, color, size = "md" }: { initials: string; color: string; size?: "xs" | "sm" | "md" | "lg" | "xl" }) {
  const s = { xs: "w-6 h-6 text-[10px]", sm: "w-7 h-7 text-xs", md: "w-8 h-8 text-sm", lg: "w-10 h-10 text-base", xl: "w-16 h-16 text-xl" }[size];
  return (
    <div className={`${s} rounded-full flex items-center justify-center font-semibold text-white flex-shrink-0`}
      style={{ background: `linear-gradient(135deg,${color}cc,${color}77)` }}>
      {initials}
    </div>
  );
}

function PriorityBadge({ priority }: { priority: Priority }) {
  const c = PC[priority];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${c.bgCls} ${c.textCls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />{c.label}
    </span>
  );
}

function StatusBadge({ status }: { status: TaskStatus }) {
  const c = SC[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${c.bgCls} ${c.textCls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />{c.label}
    </span>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  const col = value >= 90 ? "#22c55e" : value >= 75 ? "#6366f1" : "#f59e0b";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${value}%`, backgroundColor: col }} />
      </div>
      <span className="text-xs font-mono font-semibold w-8 text-right" style={{ color: col }}>{value}%</span>
    </div>
  );
}

function Card({ children, className = "", onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick}
      className={`rounded-xl border border-white/[0.07] bg-card ${onClick ? "cursor-pointer hover:border-white/[0.14] hover:bg-white/[0.03]" : ""} transition-all duration-200 ${className}`}>
      {children}
    </div>
  );
}

function GlassInput({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input {...props}
      className={`w-full px-3 py-2.5 bg-white/[0.04] border border-white/[0.1] rounded-xl text-foreground text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all ${className}`} />
  );
}

function PrimaryBtn({ children, onClick, disabled, className = "" }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-medium rounded-xl transition-all duration-200 shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 disabled:opacity-40 disabled:cursor-not-allowed text-sm ${className}`}>
      {children}
    </button>
  );
}

function GhostBtn({ children, onClick, className = "" }: { children: React.ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 text-sm border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] text-muted-foreground hover:text-foreground rounded-xl transition-all ${className}`}>
      {children}
    </button>
  );
}

function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

// ─── LANDING PAGE ─────────────────────────────────────────────
function LandingPage({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-5 border-b border-white/[0.06] sticky top-0 z-30 backdrop-blur-xl bg-background/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <span className="text-base font-semibold">TaskFlow AI</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
          {["Features","Pricing","Docs","Changelog"].map(l => (
            <a key={l} className="hover:text-foreground transition-colors cursor-pointer">{l}</a>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button onClick={onLogin} className="text-sm text-muted-foreground hover:text-foreground transition-colors px-3 py-2">Sign in</button>
          <PrimaryBtn onClick={onSignup} className="!py-2 !px-4">Get started</PrimaryBtn>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative text-center px-6 pt-24 pb-20 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-indigo-600/20 rounded-full blur-[140px]" />
          <div className="absolute top-20 left-1/4 w-[300px] h-[300px] bg-violet-600/10 rounded-full blur-[100px]" />
          <div className="absolute top-20 right-1/4 w-[300px] h-[300px] bg-blue-600/10 rounded-full blur-[100px]" />
        </div>
        <div className="relative z-10 max-w-4xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-400 text-xs font-semibold mb-8 uppercase tracking-wider">
            <Sparkles className="w-3 h-3" />
            Powered by GPT-4 &amp; Claude AI
          </div>
          <h1 className="text-5xl md:text-7xl font-bold leading-[1.08] mb-6 tracking-tight">
            <span className="text-foreground">Plan Smarter,</span><br />
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-purple-400 bg-clip-text text-transparent">
              Ship Faster
            </span>
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-10 leading-relaxed">
            Describe your project once. TaskFlow AI analyses your team&apos;s skills, generates an
            execution plan, assigns tasks intelligently, and keeps everyone aligned in real time.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <PrimaryBtn onClick={onSignup} className="!py-3.5 !px-8 !text-base">
              <Sparkles className="w-4 h-4" />Get Started<ArrowRight className="w-4 h-4" />
            </PrimaryBtn>
            <GhostBtn className="!py-3.5 !px-8 !text-base">
              <PlayCircle className="w-4 h-4 text-indigo-400" />Watch Demo
            </GhostBtn>
          </div>
        </div>
      </section>

      {/* Feature grid */}
      <section className="max-w-6xl mx-auto px-8 py-16">
        <p className="text-center text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-12">Everything your team needs</p>
        <div className="grid md:grid-cols-3 gap-5">
          {[
            { icon: Brain, color: "#6366f1", title: "AI-Powered Planning", desc: "Describe your project in plain English. The AI reads your team's skills, estimates complexity, sets priorities, and assigns tasks with confidence scores." },
            { icon: Users, color: "#8b5cf6", title: "Smart Team Matching", desc: "Each task is matched to the best-fit team member based on skills, workload, and experience — eliminating manual coordination overhead." },
            { icon: Zap, color: "#06b6d4", title: "Real-Time Kanban", desc: "Approved tasks flow into a live Kanban board. Teams move cards, log updates, and stay in sync with Socket.io notifications." },
            { icon: Shield, color: "#f59e0b", title: "Role-Based Access", desc: "Admin, Member and Viewer roles ensure the right people have the right access across every workspace and project." },
            { icon: TrendingUp, color: "#22c55e", title: "Velocity Analytics", desc: "Track sprint velocity, completion rates and team throughput with beautiful charts that update automatically as work moves." },
            { icon: GitBranch, color: "#ec4899", title: "Activity Feed", desc: "Every action — task moves, comments, AI generations — is logged in a real-time activity feed that keeps the whole team in the loop." },
          ].map(f => (
            <Card key={f.title} className="p-6">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4" style={{ background: `${f.color}22` }}>
                <f.icon className="w-5 h-5" style={{ color: f.color }} />
              </div>
              <h3 className="font-semibold text-foreground mb-2 text-sm">{f.title}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-4xl mx-auto px-8 py-16 text-center">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-3">How it works</p>
        <h2 className="text-3xl font-bold text-foreground mb-12">From description to sprint in seconds</h2>
        <div className="grid md:grid-cols-4 gap-6">
          {[
            { step: "01", title: "Describe project", desc: "Write a plain-English description of what you want to build." },
            { step: "02", title: "AI analyses team", desc: "The AI reads every team member's skills and experience." },
            { step: "03", title: "Review draft plan", desc: "Get a complete task list with priorities, assignees and confidence scores." },
            { step: "04", title: "Ship with Kanban", desc: "Approved tasks go live in a real-time collaborative board." },
          ].map(s => (
            <div key={s.step} className="text-center">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-400 font-bold text-sm flex items-center justify-center mx-auto mb-4">{s.step}</div>
              <div className="font-semibold text-foreground text-sm mb-1.5">{s.title}</div>
              <div className="text-xs text-muted-foreground leading-relaxed">{s.desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA bottom */}
      <section className="px-8 py-20 text-center">
        <div className="relative max-w-2xl mx-auto">
          <div className="absolute inset-0 bg-indigo-600/10 rounded-3xl blur-3xl" />
          <Card className="relative p-12">
            <h2 className="text-3xl font-bold text-foreground mb-3">Ready to transform planning?</h2>
            <p className="text-muted-foreground mb-8">Give your team an AI-powered way to plan, assign, and ship projects.</p>
            <PrimaryBtn onClick={onSignup} className="!py-3.5 !px-10 !text-base mx-auto">
              <Sparkles className="w-4 h-4" />Get Started
            </PrimaryBtn>
          </Card>
        </div>
      </section>
    </div>
  );
}

// ─── AUTH SCREEN ──────────────────────────────────────────────
function AuthScreen({ mode, onSwitch, onAuth, doLogin, doSignup, authError, clearAuthError, forgotPassword }: {
  mode: "login" | "signup"; onSwitch: () => void; onAuth: () => void;
  doLogin: (email: string, password: string) => Promise<void>;
  doSignup: (name: string, email: string, password: string) => Promise<void>;
  authError: string | null; clearAuthError: () => void;
  forgotPassword: (email: string) => Promise<string | undefined>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState<string | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") await doSignup(name, email, password);
      else await doLogin(email, password);
      onAuth();
    } catch {
      // authError is already set by the context; nothing further to do here
    } finally {
      setLoading(false);
    }
  };

  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotMsg(null);
    try {
      const devToken = await forgotPassword(forgotEmail);
      setForgotMsg(
        devToken
          ? `Reset link generated. Since no email service is configured yet, here's your dev token: ${devToken}`
          : "If an account exists for that email, a reset link has been generated."
      );
    } catch (err) {
      setForgotMsg(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setForgotLoading(false);
    }
  };

  if (showForgot) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="relative z-10 w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center mx-auto mb-4">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-foreground">Reset your password</h2>
            <p className="text-sm text-muted-foreground mt-1">We'll generate a reset link for your account</p>
          </div>
          <Card className="p-6">
            {forgotMsg && (
              <div className="flex items-start gap-2 px-3 py-2.5 mb-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs break-words">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />{forgotMsg}
              </div>
            )}
            <form onSubmit={submitForgot} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">Email</label>
                <GlassInput type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} placeholder="you@company.com" required />
              </div>
              <PrimaryBtn disabled={forgotLoading} className="w-full !py-3">
                {forgotLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Send reset link
              </PrimaryBtn>
            </form>
          </Card>
          <p className="text-center text-sm text-muted-foreground mt-5">
            <button onClick={() => { setShowForgot(false); setForgotMsg(null); }} className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors">
              Back to sign in
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[500px] h-[350px] bg-indigo-600/15 rounded-full blur-[120px] pointer-events-none" />
      <div className="relative z-10 w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center mx-auto mb-4">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-foreground">{mode === "login" ? "Welcome back" : "Create account"}</h2>
          <p className="text-sm text-muted-foreground mt-1">{mode === "login" ? "Sign in to your TaskFlow workspace" : "Start your free 14-day trial"}</p>
        </div>

        <Card className="p-6">
          {authError && (
            <div className="flex items-center gap-2 px-3 py-2.5 mb-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{authError}
            </div>
          )}
          <form onSubmit={submit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">Full Name</label>
                <GlassInput value={name} onChange={e => { setName(e.target.value); clearAuthError(); }} placeholder="Alex Chen" required />
              </div>
            )}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">Email</label>
              <GlassInput type="email" value={email} onChange={e => { setEmail(e.target.value); clearAuthError(); }} placeholder="you@company.com" required />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Password</label>
                {mode === "login" && (
                  <button type="button" onClick={() => { setShowForgot(true); setForgotEmail(email); }} className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
                    Forgot?
                  </button>
                )}
              </div>
              <GlassInput type="password" value={password} onChange={e => { setPassword(e.target.value); clearAuthError(); }} placeholder="••••••••" required minLength={6} />
            </div>
            <PrimaryBtn disabled={loading} className="w-full !py-3 mt-1">
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              {mode === "login" ? "Sign in" : "Create account"}
            </PrimaryBtn>
          </form>
        </Card>

        <p className="text-center text-sm text-muted-foreground mt-5">
          {mode === "login" ? "No account? " : "Already registered? "}
          <button onClick={() => { clearAuthError(); onSwitch(); }} className="text-indigo-400 hover:text-indigo-300 font-semibold transition-colors">
            {mode === "login" ? "Sign up free" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}

// ─── PROFILE SETUP ────────────────────────────────────────────
const ALL_SKILLS = ["React","TypeScript","Next.js","Vue.js","Angular","Node.js","Python","FastAPI","Django","Express","PostgreSQL","MongoDB","Redis","MySQL","Docker","Kubernetes","AWS","GCP","Terraform","GraphQL","REST APIs","React Native","Flutter","ML/AI","PyTorch","CI/CD","Figma","CSS","Accessibility"];

function ProfileSetupScreen({ onComplete, updateProfile }: {
  onComplete: () => void;
  updateProfile: (data: {
    title?: string; skills?: string[]; experience?: string; bio?: string;
    preferredTechnologies?: string[]; experienceLevel?: string; yearsOfExperience?: number;
  }) => Promise<void>;
}) {
  const [step, setStep] = useState(1);
  const [skills, setSkills] = useState<string[]>(["React","TypeScript"]);
  const [exp, setExp] = useState("mid");
  const [role, setRole] = useState("frontend");
  const [bio, setBio] = useState("");
  const [years, setYears] = useState(2);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (s: string) => setSkills(p => p.includes(s) ? p.filter(x => x !== s) : [...p, s]);

  const expLabels: Record<string, string> = {
    junior: "Junior · 0–2 years", mid: "Mid-level · 2–5 years",
    senior: "Senior · 5+ years", staff: "Staff / Principal",
  };
  const expLevelMap: Record<string, string> = {
    junior: "Beginner", mid: "Intermediate", senior: "Advanced", staff: "Expert",
  };
  const roleLabels: Record<string, string> = {
    frontend: "Frontend Engineer", backend: "Backend Engineer", fullstack: "Full Stack Engineer",
    devops: "DevOps Engineer", mobile: "Mobile Engineer", ai: "AI / ML Engineer",
  };

  const finish = async () => {
    setLoading(true);
    setError(null);
    try {
      await updateProfile({
        title: roleLabels[role], skills, experience: expLabels[exp],
        experienceLevel: expLevelMap[exp], yearsOfExperience: years,
        bio, preferredTechnologies: skills,
      });
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save your profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-violet-600/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="relative z-10 w-full max-w-lg">
        {/* Progress */}
        <div className="text-center mb-8">
          <p className="text-xs text-muted-foreground mb-3 uppercase tracking-wider font-semibold">Step {step} of 4</p>
          <div className="flex items-center justify-center gap-2 mb-5">
            {[1,2,3,4].map(s => (
              <div key={s} className={`h-1.5 rounded-full transition-all duration-500 ${s <= step ? "bg-indigo-500 w-14" : "bg-white/10 w-8"}`} />
            ))}
          </div>
          <h2 className="text-2xl font-bold text-foreground">
            {step === 1 && "What are your skills?"}
            {step === 2 && "Your experience level"}
            {step === 3 && "Primary role"}
            {step === 4 && "A little about you"}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {step === 1 && "Select all technologies you work with"}
            {step === 2 && "Helps AI accurately scope task effort"}
            {step === 3 && "Influences how tasks get routed to you"}
            {step === 4 && "Shown on your profile and used for availability"}
          </p>
        </div>

        <Card className="p-6">
          {step === 1 && (
            <div>
              <div className="flex flex-wrap gap-2 mb-4">
                {ALL_SKILLS.map(s => (
                  <button key={s} onClick={() => toggle(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all border ${skills.includes(s) ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300" : "bg-white/[0.04] border-white/[0.08] text-muted-foreground hover:bg-white/[0.07] hover:text-foreground"}`}>
                    {s}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground"><span className="text-indigo-400 font-semibold">{skills.length}</span> skills selected</p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2.5">
              {[
                { v: "junior", label: "Junior", desc: "0–2 years · Learning the craft", color: "#22c55e" },
                { v: "mid",    label: "Mid-level", desc: "2–5 years · Working independently", color: "#6366f1" },
                { v: "senior", label: "Senior", desc: "5+ years · Leading and architecting", color: "#f59e0b" },
                { v: "staff",  label: "Staff / Principal", desc: "Cross-team technical leader", color: "#ef4444" },
              ].map(l => (
                <button key={l.v} onClick={() => setExp(l.v)}
                  className={`w-full flex items-center gap-4 p-4 rounded-xl border text-left transition-all ${exp === l.v ? "border-indigo-500/40 bg-indigo-500/10" : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05]"}`}>
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: l.color }} />
                  <div className="flex-1">
                    <div className="text-sm font-semibold text-foreground">{l.label}</div>
                    <div className="text-xs text-muted-foreground">{l.desc}</div>
                  </div>
                  {exp === l.v && <Check className="w-4 h-4 text-indigo-400" />}
                </button>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-3 gap-3">
              {[
                { v: "frontend", label: "Frontend", icon: Monitor, color: "#6366f1" },
                { v: "backend",  label: "Backend",  icon: Server,  color: "#8b5cf6" },
                { v: "fullstack",label: "Full Stack",icon: Globe,   color: "#06b6d4" },
                { v: "devops",   label: "DevOps",   icon: Cloud,   color: "#f59e0b" },
                { v: "mobile",   label: "Mobile",   icon: Smartphone,color:"#ec4899"},
                { v: "ai",       label: "AI / ML",  icon: Brain,   color: "#22c55e" },
              ].map(r => (
                <button key={r.v} onClick={() => setRole(r.v)}
                  className={`flex flex-col items-center gap-3 p-4 rounded-xl border transition-all ${role === r.v ? "border-indigo-500/40 bg-indigo-500/10" : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.06]"}`}>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${r.color}22` }}>
                    <r.icon className="w-5 h-5" style={{ color: r.color }} />
                  </div>
                  <span className="text-xs font-semibold text-foreground">{r.label}</span>
                </button>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">Bio</label>
                <textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={500}
                  placeholder="A couple of sentences about your background and what you like working on…"
                  className="w-full h-24 px-3 py-2.5 bg-white/[0.04] border border-white/[0.1] rounded-xl text-foreground text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all resize-none" />
                <p className="text-[11px] text-muted-foreground/60 mt-1 text-right">{bio.length}/500</p>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">Years of Experience</label>
                <GlassInput type="number" min={0} max={60} value={years} onChange={e => setYears(Number(e.target.value) || 0)} />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 px-3 py-2.5 mt-5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}
            </div>
          )}

          <div className="flex items-center justify-between mt-6 pt-5 border-t border-white/[0.07]">
            <button onClick={() => setStep(s => s - 1)} disabled={step === 1}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-30 px-2">
              Back
            </button>
            <PrimaryBtn onClick={step < 4 ? () => setStep(s => s + 1) : finish} disabled={loading}>
              {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              {step < 4 ? <>Continue <ArrowRight className="w-3.5 h-3.5" /></> : "Complete Setup"}
            </PrimaryBtn>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── SIDEBAR ──────────────────────────────────────────────────
const NAV = [
  { id: "dashboard",      label: "Dashboard",  icon: LayoutDashboard },
  { id: "workspaces",     label: "Workspaces", icon: Building2 },
  { id: "projects",       label: "Projects",   icon: FolderKanban },
  { id: "kanban",         label: "Kanban",     icon: Layers },
  { id: "notifications",  label: "Notifications", icon: Bell, badge: true },
  { id: "activity",       label: "Activity",   icon: Activity },
];

function Sidebar({ active, onNav, notifCount, workspaceName, userName, userInitials, userColor, userRole, onSignOut }: {
  active: Screen; onNav: (s: Screen) => void; notifCount: number;
  workspaceName: string; userName: string; userInitials: string; userColor: string;
  userRole: string; onSignOut: () => void;
}) {
  return (
    <aside className="w-[220px] flex-shrink-0 flex flex-col h-screen sticky top-0 border-r bg-sidebar border-sidebar-border">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 py-4 border-b border-white/[0.06]">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center flex-shrink-0">
          <Zap className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="font-semibold text-foreground text-sm">TaskFlow AI</span>
      </div>

      {/* Workspace picker */}
      <div className="mx-3 mt-3">
        <button onClick={() => onNav("workspaces")} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-500/40 to-violet-500/40 flex items-center justify-center flex-shrink-0">
            <span className="text-[10px] font-bold text-white">{workspaceName.slice(0, 2).toUpperCase()}</span>
          </div>
          <span className="text-xs text-foreground font-medium truncate flex-1 text-left">{workspaceName}</span>
          <ChevronDown className="w-3 h-3 text-muted-foreground flex-shrink-0" />
        </button>
      </div>

      {/* AI Planner CTA */}
      <div className="mx-3 mt-3">
        <button onClick={() => onNav("ai-planner")}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600/20 to-violet-600/20 border border-indigo-500/20 hover:from-indigo-600/30 hover:to-violet-600/30 transition-all">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          <span className="text-xs font-semibold text-indigo-300">New AI Plan</span>
          <span className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 mt-5 space-y-0.5 overflow-y-auto">
        <p className="text-[10px] font-semibold text-muted-foreground/50 uppercase tracking-widest px-3 pb-2">Navigation</p>
        {NAV.map(item => (
          <button key={item.id} onClick={() => onNav(item.id as Screen)}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${active === item.id ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/20" : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"}`}>
            <item.icon className="w-4 h-4 flex-shrink-0" />
            <span className="flex-1 text-left">{item.label}</span>
            {item.badge && notifCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center">{notifCount}</span>
            )}
          </button>
        ))}
      </nav>

      {/* Bottom */}
      <div className="px-3 pb-4 pt-3 border-t border-white/[0.06] space-y-0.5">
        {[
          { id: "profile" as Screen, label: "Profile", icon: User },
          { id: "settings" as Screen, label: "Settings", icon: Settings },
        ].map(item => (
          <button key={item.id} onClick={() => onNav(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${active === item.id ? "bg-indigo-500/15 text-indigo-300" : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"}`}>
            <item.icon className="w-4 h-4 flex-shrink-0" />{item.label}
          </button>
        ))}
        <button onClick={onSignOut} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-muted-foreground hover:bg-red-500/10 hover:text-red-400 transition-all">
          <LogOut className="w-4 h-4 flex-shrink-0" />Sign out
        </button>
        {/* Avatar row */}
        <div className="flex items-center gap-2.5 px-3 pt-3 mt-1 border-t border-white/[0.06]">
          <Avatar initials={userInitials} color={userColor} size="sm" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-foreground truncate">{userName}</div>
            <div className="text-[10px] text-muted-foreground capitalize">{userRole}</div>
          </div>
        </div>
      </div>
    </aside>
  );
}

// ─── DASHBOARD ────────────────────────────────────────────────
function DashboardScreen({ onNav, tasks, members, activity, userName, dashboard }: {
  onNav: (s: Screen) => void; tasks: Task[]; members: Member[]; activity: ActivityItem[]; userName: string;
  dashboard: DashboardData | null;
}) {
  const activeTasks = dashboard?.activeTasks ?? tasks.filter(t => t.status !== "done").length;
  const avgConfidence = dashboard?.avgConfidence ?? (tasks.length ? Math.round(tasks.reduce((a, t) => a + t.confidence, 0) / tasks.length) : 0);
  const doneCount = dashboard?.completedTasks ?? tasks.filter(t => t.status === "done").length;
  const totalTasks = dashboard?.taskCount ?? tasks.length;
  const onTimeRate = totalTasks ? Math.round((doneCount / totalTasks) * 100) : 0;
  const overdueTasks = dashboard?.overdueTasks ?? 0;
  const upcomingDeadlines = dashboard?.upcomingDeadlines ?? 0;

  const stats = [
    { label: "Active Tasks",  value: String(activeTasks), delta: `${totalTasks} total`,        icon: CheckCircle, color: "#6366f1", up: true },
    { label: "Overdue",       value: String(overdueTasks), delta: `${upcomingDeadlines} due this week`, icon: AlertCircle, color: overdueTasks > 0 ? "#ef4444" : "#22c55e", up: overdueTasks === 0 },
    { label: "AI Confidence", value: `${avgConfidence}%`, delta: "avg across tasks",         icon: Brain,      color: "#06b6d4", up: true },
    { label: "Completion Rate", value: `${onTimeRate}%`, delta: `${doneCount}/${totalTasks} done`, icon: TrendingUp, color: "#f59e0b", up: onTimeRate >= 50 },
  ];

  const priorityDist = (["critical","high","medium","low"] as Priority[]).map(p => ({
    name: PC[p].label, value: tasks.filter(t => t.priority === p).length,
    fill: p === "critical" ? "#ef4444" : p === "high" ? "#f59e0b" : p === "medium" ? "#6366f1" : "#22c55e",
  })).filter(d => d.value > 0);

  const statusOrder: TaskStatus[] = ["todo", "in-progress", "review", "done"];
  const velocityData = statusOrder.map(s => ({
    week: SC[s].label, completed: tasks.filter(t => t.status === s).length, planned: tasks.length,
  }));

  return (
    <div className="flex-1 overflow-auto p-8">
      <SectionHeader
        title={`Good to see you, ${userName.split(" ")[0]} 👋`}
        subtitle="Here's what's happening with your team today."
        action={
          <PrimaryBtn onClick={() => onNav("ai-planner")}>
            <Sparkles className="w-4 h-4" />New AI Plan
          </PrimaryBtn>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map(s => (
          <Card key={s.label} className="p-5">
            <div className="flex items-start justify-between mb-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${s.color}22` }}>
                <s.icon className="w-4 h-4" style={{ color: s.color }} />
              </div>
              <ArrowUpRight className={`w-4 h-4 ${s.up ? "text-emerald-400" : "text-red-400 rotate-90"}`} />
            </div>
            <div className="text-2xl font-bold text-foreground">{s.value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
            <div className={`text-xs mt-1.5 font-medium ${s.up ? "text-emerald-400" : "text-red-400"}`}>{s.delta}</div>
          </Card>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid lg:grid-cols-3 gap-5 mb-8">
        {/* Velocity chart */}
        <Card className="lg:col-span-2 p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-semibold text-foreground text-sm">Task Breakdown</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Tasks by column · current project</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-indigo-500" />In this column</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-violet-500" />Total tasks</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={190}>
            <AreaChart data={velocityData}>
              <defs>
                <linearGradient id="gC" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gP" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="week" tick={{ fill: "#6b6b8a", fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: "#6b6b8a", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: "#13131e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px", color: "#e8e8f4", fontSize: 12 }} />
              <Area key="completed" type="monotone" dataKey="completed" stroke="#6366f1" strokeWidth={2} fill="url(#gC)" name="Completed" />
              <Area key="planned" type="monotone" dataKey="planned" stroke="#8b5cf6" strokeWidth={2} fill="url(#gP)" name="Planned" strokeDasharray="4 3" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* Priority distribution */}
        <Card className="p-6">
          <div className="mb-4">
            <h3 className="font-semibold text-foreground text-sm">Priority Split</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Current sprint</p>
          </div>
          <ResponsiveContainer width="100%" height={150}>
            <PieChart>
              <Pie data={priorityDist} cx="50%" cy="50%" innerRadius={45} outerRadius={65} paddingAngle={3} dataKey="value">
                {priorityDist.map((e, i) => <Cell key={`cell-${i}`} fill={e.fill} />)}
              </Pie>
              <Tooltip contentStyle={{ background: "#13131e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px", color: "#e8e8f4", fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-2 mt-2">
            {priorityDist.map(d => (
              <div key={d.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ background: d.fill }} />
                  <span className="text-muted-foreground">{d.name}</span>
                </span>
                <span className="font-semibold text-foreground">{d.value}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom row */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Recent tasks */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground text-sm">Recent Tasks</h3>
            <button onClick={() => onNav("kanban")} className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors">
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-0.5">
            {tasks.length === 0 && (
              <p className="text-xs text-muted-foreground/60 py-4 text-center">No tasks yet — generate an AI plan to get started.</p>
            )}
            {tasks.slice(0, 5).map(t => {
              const m = members.find(x => x.id === t.assigneeId);
              return (
                <div key={t.id} className="flex items-center gap-3 py-2.5 border-b border-white/[0.04] last:border-0">
                  <div className={`w-2 h-2 rounded-full flex-shrink-0 ${PC[t.priority].dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-foreground truncate">{t.title}</div>
                    <div className="text-[11px] text-muted-foreground">{t.dueDate}</div>
                  </div>
                  {m && <Avatar initials={m.initials} color={m.color} size="xs" />}
                  <StatusBadge status={t.status} />
                </div>
              );
            })}
          </div>
        </Card>

        {/* Team activity */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground text-sm">Team Activity</h3>
            <button onClick={() => onNav("activity")} className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors">
              View all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="space-y-0.5">
            {activity.length === 0 && (
              <p className="text-xs text-muted-foreground/60 py-4 text-center">No activity yet.</p>
            )}
            {activity.slice(0, 5).map(a => (
              <div key={a.id} className="flex items-start gap-3 py-2.5 border-b border-white/[0.04] last:border-0">
                <Avatar initials={a.initials} color={a.color} size="xs" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-foreground leading-snug">
                    <span className="font-semibold">{a.actor}</span>
                    <span className="text-muted-foreground"> {a.action} </span>
                    <span className="text-indigo-400">{a.target}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground/50 mt-0.5">{a.timestamp}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── WORKSPACES ───────────────────────────────────────────────
function WorkspacesScreen({ onNav, workspaces, members, currentWorkspaceId, onSelect, onCreate, onJoin, inviteCode }: {
  onNav: (s: Screen) => void; workspaces: Workspace[]; members: Member[];
  currentWorkspaceId: string | null; onSelect: (id: string) => void;
  onCreate: (name: string, description: string) => Promise<void>;
  onJoin: (inviteCode: string) => Promise<void>; inviteCode?: string;
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const [showJoinForm, setShowJoinForm] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const submitCreate = async () => {
    if (!name.trim()) return;
    setCreating(true);
    try {
      await onCreate(name.trim(), desc.trim());
      setName(""); setDesc(""); setShowForm(false);
    } finally {
      setCreating(false);
    }
  };

  const submitJoin = async () => {
    if (!joinCode.trim()) return;
    setJoining(true);
    setJoinError(null);
    try {
      await onJoin(joinCode.trim());
      setJoinCode(""); setShowJoinForm(false);
      onNav("projects");
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Couldn't join that workspace. Check the code and try again.");
    } finally {
      setJoining(false);
    }
  };

  const copyInvite = () => {
    if (!inviteCode) return;
    navigator.clipboard?.writeText(inviteCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className="flex-1 overflow-auto p-8">
      <SectionHeader
        title="Workspaces"
        subtitle="Manage your team workspaces and organisation settings."
        action={
          <div className="flex items-center gap-3">
            <GhostBtn onClick={() => { setShowJoinForm(s => !s); setShowForm(false); }}>
              <Key className="w-4 h-4" />Join Workspace
            </GhostBtn>
            <PrimaryBtn onClick={() => { setShowForm(s => !s); setShowJoinForm(false); }}>
              <Plus className="w-4 h-4" />New Workspace
            </PrimaryBtn>
          </div>
        }
      />

      {showJoinForm && (
        <Card className="p-5 mb-5">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-2">Have an invite code?</label>
          {joinError && (
            <div className="flex items-center gap-2 px-3 py-2.5 mb-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{joinError}
            </div>
          )}
          <div className="flex gap-3">
            <GlassInput value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="e.g. f1fedf5f" className="flex-1" />
            <GhostBtn onClick={() => setShowJoinForm(false)}>Cancel</GhostBtn>
            <PrimaryBtn onClick={submitJoin} disabled={!joinCode.trim() || joining}>
              {joining ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ArrowRight className="w-3.5 h-3.5" />}Join
            </PrimaryBtn>
          </div>
        </Card>
      )}

      {showForm && (
        <Card className="p-5 mb-5">
          <div className="grid md:grid-cols-2 gap-3 mb-3">
            <GlassInput value={name} onChange={e => setName(e.target.value)} placeholder="Workspace name" />
            <GlassInput value={desc} onChange={e => setDesc(e.target.value)} placeholder="Description (optional)" />
          </div>
          <div className="flex gap-2 justify-end">
            <GhostBtn onClick={() => setShowForm(false)}>Cancel</GhostBtn>
            <PrimaryBtn onClick={submitCreate} disabled={!name.trim() || creating}>
              {creating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}Create
            </PrimaryBtn>
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {workspaces.map(ws => (
          <Card key={ws.id} className={`p-5 ${ws.id === currentWorkspaceId ? "border-indigo-500/40" : ""}`} onClick={() => { onSelect(ws.id); onNav("projects"); }}>
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-indigo-500/25 to-violet-500/25 border border-indigo-500/20 flex items-center justify-center text-base font-bold text-indigo-300">
                  {ws.name[0]}
                </div>
                <div>
                  <div className="font-semibold text-foreground text-sm">{ws.name}</div>
                  <span className="text-xs text-muted-foreground">Free workspace</span>
                </div>
              </div>
              {ws.id === currentWorkspaceId && (
                <span className="text-[10px] font-semibold text-indigo-400 uppercase tracking-wider">Active</span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed">{ws.description || "No description"}</p>
            <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-white/[0.06] pt-4">
              <span className="flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />{ws.memberCount} members</span>
              <span className="flex items-center gap-1.5"><FolderKanban className="w-3.5 h-3.5" />{ws.projectCount} projects</span>
              <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />{ws.createdAt}</span>
            </div>
          </Card>
        ))}

        {/* Create new */}
        <button onClick={() => setShowForm(true)} className="group border-2 border-dashed border-white/[0.07] hover:border-indigo-500/30 rounded-xl p-5 flex flex-col items-center justify-center gap-3 min-h-[180px] transition-all">
          <div className="w-11 h-11 rounded-xl bg-white/[0.03] group-hover:bg-indigo-500/10 border border-white/[0.07] group-hover:border-indigo-500/20 flex items-center justify-center transition-all">
            <Plus className="w-5 h-5 text-muted-foreground group-hover:text-indigo-400 transition-colors" />
          </div>
          <span className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">Create workspace</span>
        </button>
      </div>

      {/* Team members panel */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-foreground">Team Members</h2>
          <button onClick={copyInvite} disabled={!inviteCode}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 disabled:opacity-50">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : <>Share invite code <span className="text-indigo-400 font-mono">{inviteCode || "—"}</span> to invite teammates</>}
          </button>
        </div>
        <Card className="overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/[0.06]">
                {["Member","Role","Experience","Skills","Status"].map(c => (
                  <th key={c} className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3.5">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {members.length === 0 && (
                <tr><td colSpan={5} className="text-center text-xs text-muted-foreground/60 py-8">No members yet.</td></tr>
              )}
              {members.map(m => (
                <tr key={m.id} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02] transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar initials={m.initials} color={m.color} size="sm" />
                      <div>
                        <div className="text-sm font-medium text-foreground">{m.name}</div>
                        <div className="text-xs text-muted-foreground">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-semibold capitalize px-2 py-1 rounded-full ${m.role === "admin" ? "bg-indigo-500/15 text-indigo-400 border border-indigo-500/20" : m.role === "developer" ? "bg-white/[0.06] text-muted-foreground border border-white/[0.08]" : "bg-white/[0.04] text-muted-foreground/60 border border-white/[0.05]"}`}>
                      {m.role}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-muted-foreground">{m.experience}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-1">
                      {m.skills.slice(0, 3).map(s => (
                        <span key={s} className="px-1.5 py-0.5 text-xs bg-white/[0.04] border border-white/[0.07] text-muted-foreground rounded-md">{s}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="flex items-center gap-1.5 text-xs text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

// ─── PROJECTS ─────────────────────────────────────────────────
function ProjectsScreen({ onNav, projects, members, workspaceName, onSelect }: {
  onNav: (s: Screen) => void; projects: Project[]; members: Member[];
  workspaceName: string; onSelect: (id: string) => void;
}) {
  const statusCfg: Record<string, { text: string; bg: string; dot: string }> = {
    active:    { text: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20",  dot: "#22c55e" },
    planning:  { text: "text-blue-400",    bg: "bg-blue-500/10 border-blue-500/20",        dot: "#3b82f6" },
    completed: { text: "text-violet-400",  bg: "bg-violet-500/10 border-violet-500/20",    dot: "#8b5cf6" },
    paused:    { text: "text-amber-400",   bg: "bg-amber-500/10 border-amber-500/20",      dot: "#f59e0b" },
  };
  const [search, setSearch] = useState("");
  const filtered = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="flex-1 overflow-auto p-8">
      <SectionHeader
        title="Projects"
        subtitle={`${workspaceName} workspace · ${projects.length} project${projects.length === 1 ? "" : "s"}`}
        action={
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-3 py-2 bg-white/[0.04] border border-white/[0.08] rounded-xl">
              <Search className="w-4 h-4 text-muted-foreground" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search projects…" className="bg-transparent text-sm text-foreground placeholder:text-muted-foreground/40 outline-none w-32" />
            </div>
            <PrimaryBtn onClick={() => onNav("ai-planner")}>
              <Sparkles className="w-4 h-4" />New Project
            </PrimaryBtn>
          </div>
        }
      />

      {filtered.length === 0 ? (
        <Card className="p-12 text-center">
          <FolderKanban className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground mb-4">{projects.length === 0 ? "No projects yet in this workspace." : "No projects match your search."}</p>
          {projects.length === 0 && (
            <PrimaryBtn onClick={() => onNav("ai-planner")} className="mx-auto"><Sparkles className="w-4 h-4" />Create your first project</PrimaryBtn>
          )}
        </Card>
      ) : (
      <Card className="overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/[0.06]">
              {["Project","Status","Progress","Team","Due Date",""].map(c => (
                <th key={c} className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3.5">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(p => {
              const sc = statusCfg[p.status];
              const pct = p.taskCount > 0 ? Math.round((p.completedTasks / p.taskCount) * 100) : 0;
              const mems = members.filter(m => p.memberIds.includes(m.id));
              return (
                <tr key={p.id} onClick={() => { onSelect(p.id); onNav("kanban"); }}
                  className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.02] transition-colors cursor-pointer">
                  <td className="px-5 py-4">
                    <div className="font-medium text-foreground text-sm">{p.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5 max-w-[260px] truncate">{p.description}</div>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-semibold border capitalize ${sc.bg} ${sc.text}`}>
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: sc.dot }} />{p.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 min-w-[130px]">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="flex-1 h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs font-mono text-muted-foreground">{pct}%</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground">{p.completedTasks}/{p.taskCount} tasks</div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex -space-x-2">
                      {mems.slice(0,4).map(m => (
                        <div key={m.id} title={m.name}
                          className="w-7 h-7 rounded-full border-2 border-card flex items-center justify-center text-[10px] font-bold text-white"
                          style={{ background: `linear-gradient(135deg,${m.color}cc,${m.color}77)` }}>
                          {m.initials}
                        </div>
                      ))}
                      {mems.length > 4 && (
                        <div className="w-7 h-7 rounded-full border-2 border-card bg-white/10 flex items-center justify-center text-[10px] text-muted-foreground">+{mems.length-4}</div>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4 text-xs text-muted-foreground">{p.dueDate}</td>
                  <td className="px-5 py-4">
                    <button onClick={e => { e.stopPropagation(); onNav("ai-planner"); }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-400 border border-indigo-500/20 bg-indigo-500/10 hover:bg-indigo-500/20 rounded-lg transition-colors">
                      <Sparkles className="w-3 h-3" />AI Plan
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      )}
    </div>
  );
}

// ─── AI PLANNER ───────────────────────────────────────────────
const EXAMPLE_DESC = `Build a real-time collaborative document editor like Notion. The app needs:
• User authentication and team workspaces
• Rich text editing with block-based content (headings, lists, code blocks, embeds)
• Real-time multiplayer editing via WebSocket — multiple users can edit simultaneously
• Nested pages and document hierarchy with search
• Inline comments and threaded discussions
• Permission-based sharing (view / comment / edit)
• Mobile-responsive design with offline support
• Image and file uploads with drag-and-drop`;

function AIPlannerScreen({ onGenerate, members, teamOverview, generatePlan, draftProjectFields, setDraftProjectFields }: {
  onGenerate: () => void; members: Member[]; teamOverview: TeamOverviewMember[];
  generatePlan: (name: string, description: string, memberIds?: string[]) => Promise<void>;
  draftProjectFields: import("../lib/AppDataContext").DraftProjectFields;
  setDraftProjectFields: (f: import("../lib/AppDataContext").DraftProjectFields) => void;
}) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [techInput, setTechInput] = useState("");
  const roster = teamOverview.length ? teamOverview : null;
  const [selected, setSelected] = useState<Set<string>>(() => new Set(members.map(m => m.id)));

  const toggleMember = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const addTech = () => {
    const t = techInput.trim();
    if (t && !draftProjectFields.technologies.includes(t)) {
      setDraftProjectFields({ ...draftProjectFields, technologies: [...draftProjectFields.technologies, t] });
    }
    setTechInput("");
  };
  const removeTech = (t: string) => setDraftProjectFields({ ...draftProjectFields, technologies: draftProjectFields.technologies.filter(x => x !== t) });

  const steps = ["Parsing project description…","Analysing team skill profiles…","Estimating task complexity…","Computing priority scores…","Generating assignment suggestions…","Finalising confidence metrics…"];

  const generate = async () => {
    if (!name.trim() || !desc.trim()) return;
    setLoading(true);
    setError(null);
    setProgress(0);
    setAnalysisStep(0);
    let p = 0;
    const iv = setInterval(() => {
      p += Math.random() * 12 + 3;
      if (p >= 96) p = 96; // hold near-complete until the real API call resolves
      setProgress(p);
      setAnalysisStep(Math.min(Math.floor(p / 18), steps.length - 1));
    }, 220);

    try {
      await generatePlan(name.trim(), desc.trim(), Array.from(selected));
      clearInterval(iv);
      setProgress(100);
      setTimeout(onGenerate, 400);
    } catch (err) {
      clearInterval(iv);
      setLoading(false);
      setProgress(0);
      setError(err instanceof Error ? err.message : "Failed to generate plan. Please try again.");
    }
  };

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-10">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-500/20 flex items-center justify-center mx-auto mb-4">
            <Brain className="w-7 h-7 text-indigo-400" />
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">AI Project Planner</h1>
          <p className="text-muted-foreground text-sm max-w-md mx-auto leading-relaxed">
            Describe your project. The AI will analyse your team&apos;s skills and generate a full execution plan with priorities and assignments.
          </p>
        </div>

        {!loading ? (
          <div className="space-y-4">
            <Card className="p-5">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-2">Project Name</label>
              <GlassInput value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Collaborative Document Editor v2" />
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Project Description</label>
                <button onClick={() => setDesc(EXAMPLE_DESC)} className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">Use example ↗</button>
              </div>
              <textarea value={desc} onChange={e => setDesc(e.target.value)}
                placeholder={"Describe your project in detail — goals, key features, technical requirements and constraints.\nThe more context you provide, the more accurate the plan.\n\nExample: Build a SaaS billing system with Stripe integration, subscription tiers…"}
                className="w-full h-44 px-3 py-2.5 bg-white/[0.04] border border-white/[0.1] rounded-xl text-foreground text-sm placeholder:text-muted-foreground/40 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all resize-none" />
              <div className="flex items-center justify-between mt-2">
                <span className="text-xs text-muted-foreground">{desc.length} chars</span>
                <span className={`text-xs font-medium ${desc.length > 80 ? "text-emerald-400" : "text-muted-foreground"}`}>
                  {desc.length > 80 ? "✓ Good detail" : "Add more detail for best results"}
                </span>
              </div>
            </Card>

            <Card className="p-5">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-3">Project Details</label>
              <div className="grid grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Priority</label>
                  <select value={draftProjectFields.priority}
                    onChange={e => setDraftProjectFields({ ...draftProjectFields, priority: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white/[0.04] border border-white/[0.1] rounded-xl text-sm text-foreground outline-none focus:border-indigo-500/50">
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Deadline</label>
                  <GlassInput type="date" value={draftProjectFields.dueDate}
                    onChange={e => setDraftProjectFields({ ...draftProjectFields, dueDate: e.target.value })} />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Expected Team Size</label>
                  <GlassInput type="number" min={0} value={draftProjectFields.expectedTeamSize || ""}
                    onChange={e => setDraftProjectFields({ ...draftProjectFields, expectedTeamSize: Number(e.target.value) || 0 })} placeholder="e.g. 5" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Budget (optional)</label>
                  <GlassInput type="number" min={0} value={draftProjectFields.budget}
                    onChange={e => setDraftProjectFields({ ...draftProjectFields, budget: e.target.value })} placeholder="e.g. 20000" />
                </div>
              </div>
              <div className="mb-3">
                <label className="text-[11px] text-muted-foreground block mb-1">Repository Link (optional)</label>
                <GlassInput value={draftProjectFields.repoLink}
                  onChange={e => setDraftProjectFields({ ...draftProjectFields, repoLink: e.target.value })} placeholder="https://github.com/your-org/your-repo" />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground block mb-1">Technologies</label>
                <div className="flex gap-2 mb-2">
                  <GlassInput value={techInput} onChange={e => setTechInput(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTech(); } }}
                    placeholder="Type a technology and press Enter" className="flex-1" />
                  <GhostBtn onClick={addTech} className="!px-3"><Plus className="w-3.5 h-3.5" /></GhostBtn>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draftProjectFields.technologies.map(t => (
                    <span key={t} className="flex items-center gap-1 px-2 py-1 text-xs bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 rounded-lg">
                      {t}
                      <button onClick={() => removeTech(t)}><X className="w-3 h-3" /></button>
                    </span>
                  ))}
                </div>
              </div>
            </Card>

            {/* Team selection */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Select Eligible Team Members</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Only checked members will be considered for AI assignment</p>
                </div>
                <span className="text-xs text-indigo-400 font-semibold">{selected.size} / {members.length} selected</span>
              </div>
              <div className="space-y-0.5">
                {members.length === 0 && (
                  <p className="text-xs text-muted-foreground/60 py-2">No teammates yet — the AI will generate tasks unassigned. You can invite people from the Workspaces page.</p>
                )}
                {members.map(m => {
                  const overview = roster?.find(r => r.id === m.id);
                  const checked = selected.has(m.id);
                  return (
                    <label key={m.id} className="flex items-center gap-3 py-2.5 border-b border-white/[0.04] last:border-0 cursor-pointer">
                      <input type="checkbox" checked={checked} onChange={() => toggleMember(m.id)}
                        className="w-4 h-4 rounded accent-indigo-600 flex-shrink-0" />
                      <Avatar initials={m.initials} color={m.color} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-foreground">{m.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {m.title} · {m.experience}
                          {overview && <> · {overview.activeTasks} active task{overview.activeTasks === 1 ? "" : "s"} · {overview.projectsAssigned} project{overview.projectsAssigned === 1 ? "" : "s"}</>}
                        </div>
                      </div>
                      <div className="flex gap-1 flex-wrap justify-end max-w-[180px]">
                        {m.skills.slice(0,3).map(s => (
                          <span key={s} className="px-1.5 py-0.5 text-[11px] bg-white/[0.05] border border-white/[0.07] text-muted-foreground rounded-md">{s}</span>
                        ))}
                      </div>
                    </label>
                  );
                })}
              </div>
            </Card>

            {error && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
              </div>
            )}

            <PrimaryBtn onClick={generate} disabled={!name.trim() || !desc.trim()} className="w-full !py-4 !text-base">
              <Sparkles className="w-5 h-5" />Generate AI Plan<ArrowRight className="w-4 h-4" />
            </PrimaryBtn>
          </div>
        ) : (
          <Card className="p-10 text-center">
            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/20 border border-indigo-500/20 flex items-center justify-center mx-auto mb-6 ${progress < 100 ? "animate-pulse" : ""}`}>
              {progress < 100 ? <Brain className="w-8 h-8 text-indigo-400" /> : <CheckCircle className="w-8 h-8 text-emerald-400" />}
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">{progress < 100 ? "Analysing Project…" : "Plan Ready!"}</h3>
            <p className="text-sm text-muted-foreground mb-8 h-5">{steps[analysisStep]}</p>
            <div className="w-full bg-white/[0.06] rounded-full h-2 mb-3">
              <div className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-200"
                style={{ width: `${Math.min(progress, 100)}%` }} />
            </div>
            <p className="text-sm font-mono font-semibold text-indigo-400">{Math.min(Math.round(progress), 100)}%</p>
          </Card>
        )}
      </div>
    </div>
  );
}

// ─── AI DRAFT REVIEW ──────────────────────────────────────────
function AIDraftReviewScreen({ onApprove, onNav, draftPlan, draftProjectName, members, approvePlan }: {
  onApprove: () => void; onNav: (s: Screen) => void; draftPlan: AiPlanItem[];
  draftProjectName: string; members: Member[]; approvePlan: (items: AiPlanItem[]) => Promise<void>;
}) {
  const [items, setItems] = useState<{ item: AiPlanItem; uiTask: Task }[]>(
    () => draftPlan.map((item, i) => ({ item, uiTask: draftItemToTask(item, i) }))
  );
  const [expanded, setExpanded] = useState<string | null>(items[0]?.uiTask.id ?? null);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tasks = items.map(x => x.uiTask);
  const remove = (id: string) => setItems(p => p.filter(x => x.uiTask.id !== id));
  const avg = Math.round(tasks.reduce((a, t) => a + t.confidence, 0) / (tasks.length || 1));

  const doApprove = async () => {
    setApproving(true);
    setError(null);
    try {
      await approvePlan(items.map(x => x.item));
      onApprove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the plan. Please try again.");
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <div className="flex items-center gap-2 text-xs text-indigo-400 mb-2 font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />AI Generated Plan · {draftProjectName || "New Project"}
            </div>
            <h1 className="text-2xl font-bold text-foreground">Review Draft Tasks</h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-lg">
              Review AI-generated tasks, edit assignments, adjust priorities, then approve to launch the sprint.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <GhostBtn onClick={() => onNav("ai-planner")}>
              <RefreshCw className="w-3.5 h-3.5" />Regenerate
            </GhostBtn>
            <PrimaryBtn onClick={doApprove} disabled={approving || tasks.length === 0}>
              {approving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Approve All ({tasks.length})
            </PrimaryBtn>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        {/* Stats banner */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            { label: "Tasks", value: tasks.length, color: "#6366f1" },
            { label: "Avg Confidence", value: `${avg}%`, color: avg >= 85 ? "#22c55e" : "#f59e0b" },
            { label: "Critical", value: tasks.filter(t => t.priority === "critical").length, color: "#ef4444" },
            { label: "High Priority", value: tasks.filter(t => t.priority === "high").length, color: "#f59e0b" },
          ].map(s => (
            <Card key={s.label} className="p-4 text-center">
              <div className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
            </Card>
          ))}
        </div>

        {/* Task cards */}
        <div className="space-y-3">
          {tasks.map(task => {
            const m = members.find(x => x.id === task.assigneeId);
            const open = expanded === task.id;
            return (
              <Card key={task.id} className="overflow-hidden">
                {/* Card header — always visible */}
                <div className="flex items-start gap-4 p-4 cursor-pointer hover:bg-white/[0.02] transition-colors"
                  onClick={() => setExpanded(open ? null : task.id)}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      <PriorityBadge priority={task.priority} />
                      {task.labels.map(l => (
                        <span key={l} className="text-[11px] text-muted-foreground/60 bg-white/[0.04] px-1.5 py-0.5 rounded-md border border-white/[0.05] uppercase tracking-wider">{l}</span>
                      ))}
                    </div>
                    <div className="font-semibold text-foreground text-sm">{task.title}</div>
                    {!open && <div className="text-xs text-muted-foreground mt-1 line-clamp-1 overflow-hidden">{task.description}</div>}
                  </div>
                  <div className="flex items-center gap-4 flex-shrink-0">
                    {/* Confidence */}
                    <div className="w-28">
                      <div className="text-[10px] text-muted-foreground mb-1 text-right">Confidence</div>
                      <ConfidenceBar value={task.confidence} />
                    </div>
                    {/* Assignee */}
                    {m && (
                      <div className="flex items-center gap-2">
                        <Avatar initials={m.initials} color={m.color} size="sm" />
                        <div className="text-xs">
                          <div className="text-foreground font-medium leading-tight">{m.name.split(" ")[0]}</div>
                          <div className="text-muted-foreground leading-tight">{m.title.split(" ")[0]}</div>
                        </div>
                      </div>
                    )}
                    {/* Due */}
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Calendar className="w-3.5 h-3.5" />{task.dueDate}
                    </div>
                    <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
                  </div>
                </div>

                {/* Expanded AI reasoning */}
                {open && (
                  <div className="px-4 pb-4 border-t border-white/[0.06] pt-4 space-y-3">
                    <p className="text-sm text-muted-foreground leading-relaxed">{task.description}</p>
                    <div className="grid md:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/15">
                        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400 mb-2">
                          <Flag className="w-3.5 h-3.5" />Priority Reasoning
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{task.aiPriorityReason}</p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-violet-500/5 border border-violet-500/15">
                        <div className="flex items-center gap-2 text-xs font-semibold text-violet-400 mb-2">
                          <User className="w-3.5 h-3.5" />Assignment Reasoning
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{task.aiAssignReason}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <GhostBtn className="!py-1.5 !px-3 !text-xs !gap-1.5">
                        <Edit2 className="w-3 h-3" />Edit
                      </GhostBtn>
                      <GhostBtn className="!py-1.5 !px-3 !text-xs !gap-1.5">
                        <Users className="w-3 h-3" />Reassign
                      </GhostBtn>
                      <button onClick={() => remove(task.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 border border-red-500/20 bg-red-500/5 hover:bg-red-500/10 rounded-xl transition-colors ml-auto">
                        <Trash2 className="w-3 h-3" />Remove
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end">
          <PrimaryBtn onClick={doApprove} disabled={approving || tasks.length === 0} className="!py-3.5 !px-10">
            {approving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}Approve &amp; Launch Sprint
          </PrimaryBtn>
        </div>
      </div>
    </div>
  );
}

// ─── KANBAN BOARD ─────────────────────────────────────────────
const COLS: { id: TaskStatus; label: string; dotCls: string; headerBg: string }[] = [
  { id: "todo",        label: "To Do",       dotCls: "bg-slate-400",  headerBg: "border-slate-500/20 bg-slate-500/5" },
  { id: "in-progress", label: "In Progress", dotCls: "bg-blue-400",   headerBg: "border-blue-500/20 bg-blue-500/5" },
  { id: "review",      label: "Review",      dotCls: "bg-violet-400", headerBg: "border-violet-500/20 bg-violet-500/5" },
  { id: "done",        label: "Done",        dotCls: "bg-emerald-400",headerBg: "border-emerald-500/20 bg-emerald-500/5" },
];

function KanbanScreen({ onTask, tasks, members, projectName, moveTask }: {
  onTask: (t: Task) => void; tasks: Task[]; members: Member[]; projectName: string;
  moveTask: (taskId: string, status: TaskStatus) => void;
}) {
  const move = moveTask;

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Kanban Board</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{projectName || "No project selected"}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {members.map(m => (
              <div key={m.id} title={m.name}
                className="w-7 h-7 rounded-full border-2 border-background text-[10px] font-bold text-white flex items-center justify-center"
                style={{ background: `linear-gradient(135deg,${m.color}cc,${m.color}77)` }}>
                {m.initials}
              </div>
            ))}
          </div>
          <GhostBtn><Filter className="w-4 h-4" />Filter</GhostBtn>
        </div>
      </div>

      <div className="flex gap-4 min-w-max pb-4">
        {COLS.map(col => {
          const colTasks = tasks.filter(t => t.status === col.id);
          return (
            <div key={col.id} className="w-72 flex-shrink-0">
              {/* Column header */}
              <div className={`flex items-center justify-between px-3 py-2.5 rounded-t-xl border ${col.headerBg} mb-2`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${col.dotCls}`} />
                  <span className="text-sm font-semibold text-foreground">{col.label}</span>
                  <span className="text-xs text-muted-foreground bg-white/[0.06] px-1.5 py-0.5 rounded-full">{colTasks.length}</span>
                </div>
                <button className="w-6 h-6 rounded-lg hover:bg-white/[0.07] flex items-center justify-center">
                  <Plus className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
              </div>

              {/* Cards */}
              <div className="space-y-2.5">
                {colTasks.map(task => {
                  const m = members.find(x => x.id === task.assigneeId);
                  return (
                    <div key={task.id}
                      className="bg-card border border-white/[0.07] rounded-xl p-3.5 hover:border-white/[0.14] hover:shadow-lg hover:shadow-black/20 transition-all cursor-pointer group"
                      onClick={() => onTask(task)}>
                      {/* Priority + labels */}
                      <div className="flex items-center gap-1.5 mb-2">
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${PC[task.priority].dot}`} />
                        {task.type !== "task" && (
                          <span className="text-[10px] font-semibold text-violet-300 bg-violet-500/10 px-1.5 py-0.5 rounded-md border border-violet-500/20 uppercase tracking-wider">{task.type}</span>
                        )}
                        {task.labels.map(l => (
                          <span key={l} className="text-[10px] text-muted-foreground/60 bg-white/[0.04] px-1.5 py-0.5 rounded-md border border-white/[0.05] uppercase tracking-wider">{l}</span>
                        ))}
                        <MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>

                      {/* Title */}
                      <p className="text-sm font-semibold text-foreground mb-1.5 line-clamp-2 overflow-hidden leading-snug">{task.title}</p>

                      {/* Description preview */}
                      <p className="text-xs text-muted-foreground mb-3 line-clamp-2 overflow-hidden leading-relaxed">{task.description}</p>

                      {/* Confidence */}
                      <div className="mb-3"><ConfidenceBar value={task.confidence} /></div>

                      {/* Footer */}
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Calendar className="w-3 h-3" />{task.dueDate}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <MessageSquare className="w-3 h-3" />{task.comments}
                          </span>
                          {m && <Avatar initials={m.initials} color={m.color} size="xs" />}
                        </div>
                      </div>

                      {/* Move buttons — hover only */}
                      <div className="mt-2.5 pt-2.5 border-t border-white/[0.05] opacity-0 group-hover:opacity-100 transition-all">
                        <div className="flex flex-wrap gap-1">
                          {COLS.filter(c => c.id !== col.id).map(c => (
                            <button key={c.id}
                              onClick={e => { e.stopPropagation(); move(task.id, c.id); }}
                              className="text-[11px] px-2 py-1 rounded-lg bg-white/[0.04] border border-white/[0.07] text-muted-foreground hover:text-foreground hover:bg-white/[0.07] transition-colors">
                              → {c.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Empty column */}
                {colTasks.length === 0 && (
                  <div className="border-2 border-dashed border-white/[0.05] rounded-xl p-8 text-center">
                    <p className="text-xs text-muted-foreground/50">No tasks</p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── TASK DETAIL DRAWER ───────────────────────────────────────
interface DrawerComment { id: string; author: string; initials: string; color: string; text: string; time: string; }

function TaskDrawer({ task, onClose, members, userInitials, userColor, fetchComments, postComment }: {
  task: Task | null; onClose: () => void; members: Member[];
  userInitials: string; userColor: string;
  fetchComments: (taskId: string) => Promise<DrawerComment[]>;
  postComment: (taskId: string, text: string) => Promise<DrawerComment>;
}) {
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState<DrawerComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!task || task.id.startsWith("draft-")) { setComments([]); return; }
    setLoadingComments(true);
    fetchComments(task.id)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setLoadingComments(false));
  }, [task?.id]);

  if (!task) return null;
  const m = members.find(x => x.id === task.assigneeId);

  const submitComment = async () => {
    if (!comment.trim() || sending) return;
    setSending(true);
    try {
      const created = await postComment(task.id, comment.trim());
      setComments(prev => [...prev, created]);
      setComment("");
    } catch {
      // silently ignore — comment box keeps its text so the user can retry
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" onClick={onClose} />
      <div className="fixed right-0 top-0 bottom-0 w-[480px] z-50 flex flex-col bg-[#0f0f18] border-l border-white/[0.08] shadow-2xl shadow-black/50">
        {/* Header */}
        <div className="flex items-start gap-4 p-5 border-b border-white/[0.07]">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <PriorityBadge priority={task.priority} />
              <StatusBadge status={task.status} />
              <span className="text-[11px] font-mono text-muted-foreground/50 uppercase">#{task.id}</span>
            </div>
            <h2 className="text-base font-bold text-foreground leading-snug">{task.title}</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl hover:bg-white/[0.07] flex items-center justify-center transition-colors flex-shrink-0 mt-0.5">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Meta grid */}
          <div className="p-5 grid grid-cols-2 gap-5 border-b border-white/[0.07]">
            <div>
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2 font-semibold">Assignee</p>
              {m ? (
                <div className="flex items-center gap-2">
                  <Avatar initials={m.initials} color={m.color} size="sm" />
                  <div>
                    <div className="text-sm font-medium text-foreground">{m.name}</div>
                    <div className="text-xs text-muted-foreground">{m.title}</div>
                  </div>
                </div>
              ) : <span className="text-sm text-muted-foreground">Unassigned</span>}
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2 font-semibold">Due Date</p>
              <div className="flex items-center gap-1.5 text-sm text-foreground">
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />{task.dueDate}
              </div>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2 font-semibold">AI Confidence</p>
              <div className="w-full"><ConfidenceBar value={task.confidence} /></div>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-2 font-semibold">Labels</p>
              <div className="flex gap-1 flex-wrap">
                {task.labels.map(l => (
                  <span key={l} className="px-1.5 py-0.5 text-xs bg-white/[0.05] border border-white/[0.08] text-muted-foreground rounded-md">{l}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="p-5 border-b border-white/[0.07]">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider mb-3 font-semibold">Description</p>
            <p className="text-sm text-muted-foreground leading-relaxed">{task.description}</p>
          </div>

          {/* AI Reasoning */}
          <div className="p-5 space-y-3 border-b border-white/[0.07]">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-indigo-400" />AI Reasoning
            </p>
            <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/15">
              <p className="text-[11px] font-semibold text-indigo-400 mb-1.5 flex items-center gap-1.5"><Flag className="w-3 h-3" />Priority Rationale</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{task.aiPriorityReason}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-violet-500/5 border border-violet-500/15">
              <p className="text-[11px] font-semibold text-violet-400 mb-1.5 flex items-center gap-1.5"><User className="w-3 h-3" />Assignment Rationale</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{task.aiAssignReason}</p>
            </div>
          </div>

          {/* Actions */}
          <div className="p-5 flex gap-2 border-b border-white/[0.07]">
            <GhostBtn className="!py-1.5 !px-3 !text-xs !gap-1.5 flex-1 justify-center">
              <Edit2 className="w-3.5 h-3.5" />Edit
            </GhostBtn>
            <GhostBtn className="!py-1.5 !px-3 !text-xs !gap-1.5 flex-1 justify-center">
              <Users className="w-3.5 h-3.5" />Reassign
            </GhostBtn>
            <GhostBtn className="!py-1.5 !px-3 !text-xs !gap-1.5 flex-1 justify-center">
              <Copy className="w-3.5 h-3.5" />Copy
            </GhostBtn>
          </div>

          {/* Comments */}
          <div className="p-5">
            <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-semibold mb-4">
              Comments ({comments.length})
            </p>
            <div className="space-y-4">
              {loadingComments && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground/60 py-4 justify-center">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />Loading comments…
                </div>
              )}
              {!loadingComments && comments.map((c) => (
                <div key={c.id} className="flex gap-3">
                  <Avatar initials={c.initials} color={c.color} size="sm" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-semibold text-foreground">{c.author}</span>
                      <span className="text-[11px] text-muted-foreground/50">{c.time}</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{c.text}</p>
                  </div>
                </div>
              ))}
              {!loadingComments && comments.length === 0 && (
                <div className="text-center py-6">
                  <MessageSquare className="w-8 h-8 text-muted-foreground/20 mx-auto mb-2" />
                  <p className="text-xs text-muted-foreground/50">No comments yet</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Comment input */}
        <div className="p-4 border-t border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <Avatar initials={userInitials} color={userColor} size="sm" />
            <div className="flex-1 flex items-center gap-2 bg-white/[0.04] border border-white/[0.1] rounded-xl px-3 py-2.5 focus-within:border-indigo-500/40 transition-all">
              <input value={comment} onChange={e => setComment(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") submitComment(); }}
                placeholder="Add a comment…"
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/40 outline-none" />
              <button onClick={submitComment} disabled={sending || !comment.trim()}
                className="w-7 h-7 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 flex items-center justify-center transition-colors flex-shrink-0">
                {sending ? <RefreshCw className="w-3.5 h-3.5 text-white animate-spin" /> : <Send className="w-3.5 h-3.5 text-white" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ─── NOTIFICATIONS ────────────────────────────────────────────
const NOTIF_ICONS: Record<string, { icon: React.ElementType; color: string }> = {
  ai:      { icon: Brain,        color: "#6366f1" },
  task:    { icon: CheckCircle,  color: "#22c55e" },
  member:  { icon: Users,        color: "#8b5cf6" },
  comment: { icon: MessageSquare,color: "#06b6d4" },
  system:  { icon: Zap,          color: "#f59e0b" },
};

function NotificationsScreen({ notifs, markAll, markOne }: {
  notifs: NotifItem[]; markAll: () => void; markOne: (id: string) => void;
}) {
  const unread = notifs.filter(n => !n.read).length;

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-2xl mx-auto">
        <SectionHeader
          title="Notifications"
          subtitle={unread > 0 ? `${unread} unread` : "All caught up!"}
          action={unread > 0 ? (
            <button onClick={markAll} className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors">Mark all read</button>
          ) : undefined}
        />

        {notifs.length === 0 ? (
          <Card className="p-16 text-center">
            <Bell className="w-12 h-12 text-muted-foreground/20 mx-auto mb-4" />
            <h3 className="font-semibold text-foreground mb-1">All clear!</h3>
            <p className="text-sm text-muted-foreground">No notifications right now.</p>
          </Card>
        ) : (
          <div className="space-y-2">
            {notifs.map(n => {
              const ic = NOTIF_ICONS[n.type];
              return (
                <Card key={n.id} className={`p-4 cursor-pointer ${!n.read ? "border-indigo-500/25 bg-indigo-500/[0.03]" : ""}`} onClick={() => markOne(n.id)}>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${ic.color}22` }}>
                      <ic.icon className="w-4 h-4" style={{ color: ic.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-foreground">{n.title}</p>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-xs text-muted-foreground/50 whitespace-nowrap">{n.timestamp}</span>
                          {!n.read && <span className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0" />}
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-2 overflow-hidden">{n.body}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── ACTIVITY FEED ────────────────────────────────────────────
const ACT_ICONS: Record<string, { icon: React.ElementType; color: string }> = {
  task:    { icon: CheckCircle,  color: "#22c55e" },
  ai:      { icon: Brain,        color: "#6366f1" },
  member:  { icon: Users,        color: "#8b5cf6" },
  project: { icon: FolderKanban, color: "#06b6d4" },
  comment: { icon: MessageSquare,color: "#f59e0b" },
};

function ActivityScreen({ activity }: { activity: ActivityItem[] }) {
  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-2xl mx-auto">
        <SectionHeader title="Activity Feed" subtitle="All workspace actions across teams and projects." />
        {activity.length === 0 && (
          <Card className="p-16 text-center">
            <Activity className="w-10 h-10 text-muted-foreground/20 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No activity yet in this workspace.</p>
          </Card>
        )}
        <div className="relative">
          <div className="absolute left-4 top-0 bottom-0 w-px bg-white/[0.06]" />
          <div className="space-y-1">
            {activity.map(item => {
              const ic = ACT_ICONS[item.type];
              return (
                <div key={item.id} className="flex items-start gap-4 pb-6 relative">
                  <div className="w-8 h-8 rounded-xl border border-white/[0.08] flex items-center justify-center flex-shrink-0 z-10" style={{ background: `${ic.color}22` }}>
                    <ic.icon className="w-3.5 h-3.5" style={{ color: ic.color }} />
                  </div>
                  <div className="flex-1 pt-1 min-w-0">
                    <p className="text-sm text-foreground leading-snug">
                      <span className="font-semibold">{item.actor}</span>
                      <span className="text-muted-foreground"> {item.action} </span>
                      <span className="text-indigo-400 font-medium">{item.target}</span>
                    </p>
                    <p className="text-xs text-muted-foreground/50 mt-0.5">{item.timestamp}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── PROFILE ──────────────────────────────────────────────────
function ProfileScreen({ me, tasks, projects, activity }: {
  me: Member; tasks: Task[]; projects: Project[]; activity: ActivityItem[];
}) {
  const tasksCompleted = tasks.filter(t => t.status === "done" && t.assigneeId === me.id).length;
  const myActivity = activity.filter(a => a.actor === me.name);
  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-2xl mx-auto">
        <SectionHeader title="Profile" />

        {/* Profile card */}
        <Card className="p-6 mb-5">
          <div className="flex items-start gap-5">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-xl font-bold text-white flex-shrink-0"
              style={{ background: `linear-gradient(135deg,${me.color}cc,${me.color}66)` }}>
              {me.initials}
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-bold text-foreground">{me.name}</h2>
              <p className="text-sm text-muted-foreground">{me.title}</p>
              <p className="text-sm text-muted-foreground">{me.email}</p>
              <div className="flex items-center gap-2 mt-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/15 border border-indigo-500/25 text-indigo-400 capitalize">
                  <Shield className="w-3 h-3" />{me.role}
                </span>
                <span className="text-xs text-muted-foreground">{me.experience}</span>
              </div>
            </div>
            <GhostBtn className="!py-1.5 !px-3 !text-xs !gap-1.5">
              <Edit2 className="w-3.5 h-3.5" />Edit
            </GhostBtn>
          </div>
        </Card>

        {/* Skills */}
        <Card className="p-5 mb-5">
          <h3 className="font-semibold text-foreground text-sm mb-4">Skills</h3>
          <div className="flex flex-wrap gap-2">
            {me.skills.length === 0 && <p className="text-xs text-muted-foreground/60">No skills added yet.</p>}
            {me.skills.map(s => (
              <span key={s} className="px-3 py-1.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium rounded-xl">{s}</span>
            ))}
          </div>
        </Card>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-5">
          {[
            { label: "Tasks Completed", value: String(tasksCompleted), icon: CheckCircle, color: "#22c55e" },
            { label: "Projects", value: String(projects.length), icon: FolderKanban, color: "#6366f1" },
            { label: "AI Plans", value: String(projects.length), icon: Brain, color: "#8b5cf6" },
          ].map(s => (
            <Card key={s.label} className="p-4 text-center">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto mb-2.5" style={{ background: `${s.color}22` }}>
                <s.icon className="w-4 h-4" style={{ color: s.color }} />
              </div>
              <div className="text-xl font-bold text-foreground">{s.value}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
            </Card>
          ))}
        </div>

        {/* Recent activity */}
        <Card className="p-5">
          <h3 className="font-semibold text-foreground text-sm mb-4">Recent Activity</h3>
          <div className="space-y-0.5">
            {myActivity.length === 0 && <p className="text-xs text-muted-foreground/60 py-3">No recent activity.</p>}
            {myActivity.map(a => (
              <div key={a.id} className="flex items-center gap-3 py-2.5 border-b border-white/[0.04] last:border-0 text-sm">
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 flex-shrink-0" />
                <span className="text-muted-foreground flex-1 text-xs">
                  {a.action} <span className="text-indigo-400">{a.target}</span>
                </span>
                <span className="text-[11px] text-muted-foreground/40 flex-shrink-0">{a.timestamp}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── SETTINGS ─────────────────────────────────────────────────
function SettingsScreen({ workspace, members, inviteCode }: {
  workspace: Workspace | null; members: Member[]; inviteCode?: string;
}) {
  const [tab, setTab] = useState<"general"|"team"|"notifications">("general");
  const [emailNotif, setEmailNotif] = useState(true);
  const [pushNotif, setPushNotif] = useState(true);
  const [weeklyDigest, setWeeklyDigest] = useState(false);

  const Toggle = ({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) => (
    <button onClick={() => onChange(!on)}
      className={`w-10 h-5 rounded-full transition-all duration-200 relative flex-shrink-0 ${on ? "bg-indigo-600" : "bg-white/10"}`}>
      <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all duration-200 ${on ? "left-5" : "left-0.5"} shadow-sm`} />
    </button>
  );

  const TABS = [
    { id: "general",       label: "General",       icon: Settings },
    { id: "team",          label: "Team",           icon: Users },
    { id: "notifications", label: "Notifications",  icon: Bell },
  ];

  return (
    <div className="flex-1 overflow-auto p-8">
      <div className="max-w-3xl mx-auto">
        <SectionHeader title="Settings" />
        <div className="flex gap-6">
          {/* Tab list */}
          <div className="w-44 flex-shrink-0 space-y-0.5">
            {TABS.map(t => (
              <button key={t.id} onClick={() => setTab(t.id as typeof tab)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${tab === t.id ? "bg-indigo-500/15 text-indigo-300 border border-indigo-500/20" : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"}`}>
                <t.icon className="w-3.5 h-3.5" />{t.label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="flex-1">
            {tab === "general" && (
              <Card className="p-6 space-y-5">
                <h3 className="font-semibold text-foreground text-sm">General Settings</h3>
                {[
                  { label: "Workspace Name", value: workspace?.name || "—" },
                  { label: "Invite Code", value: inviteCode || "—" },
                ].map(f => (
                  <div key={f.label}>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1.5">{f.label}</label>
                    <GlassInput value={f.value} readOnly className="!cursor-default opacity-80" />
                  </div>
                ))}
                <p className="text-xs text-muted-foreground/60">Share the invite code from the Workspaces page to bring teammates in.</p>
              </Card>
            )}

            {tab === "team" && (
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between p-5 border-b border-white/[0.07]">
                  <h3 className="font-semibold text-foreground text-sm">Team Members</h3>
                  <span className="text-xs text-muted-foreground">Invite code: <span className="text-indigo-400 font-mono">{inviteCode || "—"}</span></span>
                </div>
                <div className="divide-y divide-white/[0.04]">
                  {members.length === 0 && (
                    <p className="text-xs text-muted-foreground/60 text-center py-8">No members yet.</p>
                  )}
                  {members.map(m => (
                    <div key={m.id} className="flex items-center gap-3 px-5 py-3.5">
                      <Avatar initials={m.initials} color={m.color} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-foreground">{m.name}</div>
                        <div className="text-xs text-muted-foreground">{m.email}</div>
                      </div>
                      <select defaultValue={m.role}
                        className="text-xs bg-white/[0.05] border border-white/[0.1] text-muted-foreground px-2 py-1.5 rounded-xl focus:outline-none capitalize">
                        <option>admin</option><option>member</option><option>viewer</option>
                      </select>
                      <button className="w-7 h-7 rounded-lg hover:bg-red-500/10 flex items-center justify-center transition-colors">
                        <X className="w-3.5 h-3.5 text-muted-foreground hover:text-red-400" />
                      </button>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {tab === "notifications" && (
              <Card className="p-5 space-y-1">
                <h3 className="font-semibold text-foreground text-sm mb-4">Notification Preferences</h3>
                {[
                  { label: "Email Notifications",  desc: "Task updates and mentions via email",    val: emailNotif, set: setEmailNotif },
                  { label: "Push Notifications",   desc: "Browser push for real-time updates",     val: pushNotif,  set: setPushNotif },
                  { label: "Weekly Digest",         desc: "Weekly summary of velocity and activity",val: weeklyDigest,set: setWeeklyDigest },
                ].map(item => (
                  <div key={item.label} className="flex items-center justify-between py-3.5 border-b border-white/[0.06] last:border-0">
                    <div>
                      <div className="text-sm font-medium text-foreground">{item.label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{item.desc}</div>
                    </div>
                    <Toggle on={item.val} onChange={item.set} />
                  </div>
                ))}
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────
export default function App() {
  const data = useAppData();
  const [screen, setScreen] = useState<Screen>("landing");
  const [authMode, setAuthMode] = useState<"login" | "signup">("signup");
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const notifs = data.notifications.map(mapNotif);
  const unread = notifs.filter(n => !n.read).length;

  // once we know there's a logged-in user (session restored or freshly authed),
  // route them straight past the landing/auth screens
  useEffect(() => {
    if (data.authLoading) return;
    if (data.user && ["landing", "login", "signup"].includes(screen)) {
      setScreen(data.user.profileComplete ? "dashboard" : "profile-setup");
    }
    if (!data.user && !["landing", "login", "signup"].includes(screen)) {
      setScreen("landing");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.authLoading, data.user?.id, data.user?.profileComplete]);

  const authed = !!data.user && !["landing", "login", "signup", "profile-setup"].includes(screen);

  const goAuth = (mode: "login" | "signup") => { setAuthMode(mode); setScreen(mode); };
  const afterAuth = () => setScreen(data.user?.profileComplete ? "dashboard" : "profile-setup");
  const afterProfile = () => setScreen("dashboard");
  const afterGenerate = () => setScreen("ai-draft");
  const afterApprove = () => setScreen("kanban");
  const signOut = () => { data.logout(); setScreen("landing"); };

  const members: Member[] = (data.currentWorkspace?.members || [])
    .map(m => (typeof m.user === "string" ? null : mapMember(m.user, m.role)))
    .filter((m): m is Member => m !== null);
  const tasks: Task[] = data.tasks.map(mapTask);
  const projects: Project[] = data.projects.map(mapProject);
  const workspaces: Workspace[] = data.workspaces.map(mapWorkspace);
  const activityItems: ActivityItem[] = data.activity.map(mapActivity);
  const currentWorkspaceUi = data.currentWorkspace ? mapWorkspace(data.currentWorkspace) : null;
  const me: Member | null = data.user
    ? { id: data.user.id, name: data.user.name, email: data.user.email,
        role: (data.currentWorkspace?.members.find(m => typeof m.user !== "string" && m.user.id === data.user!.id)?.role) || "developer",
        skills: data.user.skills, experience: data.user.experience || "—",
        initials: data.user.initials, color: data.user.color, title: data.user.title || "Team member" }
    : null;

  if (data.authLoading) {
    return (
      <div className="dark min-h-screen bg-background text-foreground flex items-center justify-center" style={{ fontFamily: "'Inter', sans-serif" }}>
        <RefreshCw className="w-6 h-6 text-indigo-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="dark min-h-screen bg-background text-foreground" style={{ fontFamily: "'Inter', sans-serif" }}>
      {screen === "landing" && (
        <LandingPage onLogin={() => goAuth("login")} onSignup={() => goAuth("signup")} />
      )}
      {(screen === "login" || screen === "signup") && (
        <AuthScreen mode={authMode} onSwitch={() => goAuth(authMode === "login" ? "signup" : "login")} onAuth={afterAuth}
          doLogin={data.login} doSignup={data.signup} authError={data.authError} clearAuthError={data.clearAuthError}
          forgotPassword={data.forgotPassword} />
      )}
      {screen === "profile-setup" && (
        <ProfileSetupScreen onComplete={afterProfile} updateProfile={data.updateProfile} />
      )}

      {authed && me && (
        <div className="flex h-screen overflow-hidden">
          <Sidebar active={screen} onNav={s => { setActiveTask(null); setScreen(s); }} notifCount={unread}
            workspaceName={currentWorkspaceUi?.name || "No workspace"}
            userName={me.name} userInitials={me.initials} userColor={me.color} userRole={me.role}
            onSignOut={signOut} />
          <main className="flex-1 overflow-hidden flex flex-col">
            {screen === "dashboard"   && <DashboardScreen onNav={setScreen} tasks={tasks} members={members} activity={activityItems} userName={me.name} dashboard={data.dashboard} />}
            {screen === "workspaces"  && <WorkspacesScreen onNav={setScreen} workspaces={workspaces} members={members}
              currentWorkspaceId={data.currentWorkspace?._id || null} onSelect={data.setCurrentWorkspaceId}
              onCreate={async (name, desc) => { await data.createWorkspace(name, desc); }}
              onJoin={async (code) => { await data.joinWorkspace(code); }}
              inviteCode={data.currentWorkspace?.inviteCode} />}
            {screen === "projects"    && <ProjectsScreen onNav={setScreen} projects={projects} members={members}
              workspaceName={currentWorkspaceUi?.name || ""} onSelect={data.setCurrentProjectId} />}
            {screen === "ai-planner"  && <AIPlannerScreen onGenerate={afterGenerate} members={members} teamOverview={data.teamOverview}
              generatePlan={data.generatePlan} draftProjectFields={data.draftProjectFields} setDraftProjectFields={data.setDraftProjectFields} />}
            {screen === "ai-draft"    && data.draftPlan && (
              <AIDraftReviewScreen onApprove={afterApprove} onNav={setScreen} draftPlan={data.draftPlan}
                draftProjectName={data.draftProjectName} members={members} approvePlan={data.approvePlan} />
            )}
            {screen === "ai-draft"    && !data.draftPlan && (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-sm text-muted-foreground mb-4">No draft plan yet — generate one first.</p>
                  <PrimaryBtn onClick={() => setScreen("ai-planner")}><Sparkles className="w-4 h-4" />Go to AI Planner</PrimaryBtn>
                </div>
              </div>
            )}
            {screen === "kanban"      && <KanbanScreen onTask={setActiveTask} tasks={tasks} members={members}
              projectName={data.currentProject?.name || ""}
              moveTask={(id, status) => { data.updateTaskStatus(id, status); }} />}
            {screen === "notifications" && <NotificationsScreen notifs={notifs}
              markAll={() => data.markAllNotificationsRead()} markOne={id => data.markNotificationRead(id)} />}
            {screen === "activity"    && <ActivityScreen activity={activityItems} />}
            {screen === "profile"     && <ProfileScreen me={me} tasks={tasks} projects={projects} activity={activityItems} />}
            {screen === "settings"    && <SettingsScreen workspace={currentWorkspaceUi} members={members} inviteCode={data.currentWorkspace?.inviteCode} />}
          </main>
        </div>
      )}

      {/* Task detail drawer — rendered at root level to overlay everything */}
      <TaskDrawer task={activeTask} onClose={() => setActiveTask(null)} members={members}
        userInitials={me?.initials || "?"} userColor={me?.color || "#6366f1"}
        fetchComments={async (taskId) => {
          const { comments } = await taskApi.get(taskId);
          return comments.map(c => ({
            id: c._id, author: c.author.name, initials: c.author.initials,
            color: c.author.color, text: c.text, time: fmtDateTime(c.createdAt),
          }));
        }}
        postComment={async (taskId, text) => {
          const { comment } = await taskApi.addComment(taskId, text);
          return {
            id: comment._id, author: comment.author.name, initials: comment.author.initials,
            color: comment.author.color, text: comment.text, time: fmtDateTime(comment.createdAt),
          };
        }}
      />
    </div>
  );
}
