/**
 * AI service abstraction.
 *
 * Every AI-backed feature in the app (project analysis, roadmap generation,
 * task-hierarchy generation, team assignment) goes through this module instead
 * of calling a provider directly. That means swapping in a real LLM later is a
 * one-file change — implement the four methods on a new provider class below
 * and set AI_PROVIDER in your .env.
 *
 * Providers:
 *   - LocalProvider     (default, no external calls, works with zero API keys)
 *   - OpenAIProvider    (stub — fill in once you have an OPENAI_API_KEY)
 *   - AnthropicProvider (stub — fill in once you have an ANTHROPIC_API_KEY)
 *   - GeminiProvider    (stub)
 *   - MistralProvider   (stub)
 */

// ── Keyword -> task template library used by the local heuristic provider ──
const TASK_LIBRARY = [
  { keywords: ["auth", "login", "sign in", "user"], title: "Design and implement authentication system", priority: "critical", labels: ["backend", "security"], skillHints: ["Node.js", "Express", "Auth", "Security"], hours: 16 },
  { keywords: ["deploy", "ci/cd", "infra", "cloud", "docker", "kubernetes"], title: "Set up CI/CD pipeline and cloud infrastructure", priority: "critical", labels: ["devops", "infra"], skillHints: ["Docker", "Kubernetes", "AWS", "Terraform", "DevOps"], hours: 20 },
  { keywords: ["dashboard", "analytics", "chart", "report"], title: "Build dashboard and analytics views", priority: "high", labels: ["frontend", "analytics"], skillHints: ["React", "TypeScript", "Charts"], hours: 18 },
  { keywords: ["ai", "ml", "machine learning", "model"], title: "Implement AI/ML processing engine", priority: "high", labels: ["ai", "backend"], skillHints: ["Python", "ML/AI", "FastAPI"], hours: 24 },
  { keywords: ["realtime", "real-time", "socket", "chat", "collab"], title: "Build real-time collaboration features", priority: "high", labels: ["frontend", "realtime"], skillHints: ["React", "WebSocket", "Socket.io"], hours: 20 },
  { keywords: ["notification", "email", "alert"], title: "Build notification system", priority: "medium", labels: ["backend", "notifications"], skillHints: ["Node.js", "Redis"], hours: 12 },
  { keywords: ["api", "gateway", "rate limit"], title: "Set up API gateway and rate limiting", priority: "medium", labels: ["backend", "infra"], skillHints: ["DevOps", "AWS"], hours: 10 },
  { keywords: ["profile", "onboarding", "settings", "team"], title: "Build user profile and settings UI", priority: "medium", labels: ["frontend", "onboarding"], skillHints: ["React", "CSS", "Figma"], hours: 14 },
  { keywords: ["mobile", "ios", "android", "app"], title: "Build mobile companion app", priority: "medium", labels: ["mobile"], skillHints: ["React", "React Native"], hours: 30 },
  { keywords: ["payment", "billing", "checkout", "stripe"], title: "Integrate payments and billing", priority: "high", labels: ["backend", "payments"], skillHints: ["Node.js", "Stripe"], hours: 16 },
  { keywords: ["test", "qa", "quality"], title: "Set up automated testing and QA pipeline", priority: "medium", labels: ["qa", "testing"], skillHints: ["Testing", "CI/CD"], hours: 12 },
  { keywords: ["search", "filter"], title: "Implement search and filtering", priority: "medium", labels: ["backend", "frontend"], skillHints: ["Elasticsearch", "React"], hours: 10 },
  { keywords: ["schema", "database", "data model"], title: "Design database schema and data models", priority: "critical", labels: ["backend", "database"], skillHints: ["MongoDB", "PostgreSQL", "Database"], hours: 12 },
];

const MODULE_KEYWORDS = [
  { name: "User Management", keywords: ["auth", "user", "login", "profile"] },
  { name: "Core Platform", keywords: ["dashboard", "core", "platform"] },
  { name: "AI Engine", keywords: ["ai", "ml", "model", "intelligent"] },
  { name: "Data Layer", keywords: ["database", "schema", "data"] },
  { name: "Infrastructure", keywords: ["deploy", "cloud", "docker", "infra"] },
  { name: "Integrations", keywords: ["payment", "stripe", "api", "integration"] },
];

function scoreMemberForHints(member, hints) {
  const skills = [...(member.skills || []), ...(member.preferredTechnologies || [])].map((s) => s.toLowerCase());
  return hints.reduce((acc, h) => (skills.includes(h.toLowerCase()) ? acc + 1 : acc), 0);
}

function complexityFromDescription(description, matchedTemplates) {
  const words = description.split(/\s+/).length;
  const score = matchedTemplates.length + Math.floor(words / 40);
  if (score >= 8) return "very-high";
  if (score >= 5) return "high";
  if (score >= 3) return "medium";
  return "low";
}

class LocalProvider {
  get name() {
    return "local";
  }

  /**
   * Parses a plain-English project description and produces a structured
   * analysis: summary, complexity, duration estimate, and required skills.
   */
  async analyzeProject({ description, technologies = [] }) {
    const lower = description.toLowerCase();
    const matched = TASK_LIBRARY.filter((t) => t.keywords.some((k) => lower.includes(k)));
    const templates = matched.length ? matched : TASK_LIBRARY.slice(0, 5);
    const complexity = complexityFromDescription(description, matched);
    const durationWeeks = { low: 3, medium: 6, high: 10, "very-high": 16 }[complexity];

    const requiredSkills = Array.from(
      new Set([...technologies, ...templates.flatMap((t) => t.skillHints)])
    ).slice(0, 12);

    const modules = MODULE_KEYWORDS.filter((m) => m.keywords.some((k) => lower.includes(k)));
    const activeModules = modules.length ? modules : MODULE_KEYWORDS.slice(0, 3);

    return {
      summary: description.length > 240 ? description.slice(0, 237) + "…" : description,
      estimatedComplexity: complexity,
      estimatedDurationWeeks: durationWeeks,
      requiredSkills,
      modules: activeModules.map((m) => m.name),
      matchedTemplates: templates, // internal use for downstream roadmap/task generation
    };
  }

  /**
   * Turns an analysis into a week-by-week milestone roadmap.
   */
  async generateRoadmap({ analysis }) {
    const weeks = analysis.estimatedDurationWeeks || 6;
    const modules = analysis.modules && analysis.modules.length ? analysis.modules : ["Core Platform"];
    const perModule = Math.max(1, Math.floor(weeks / modules.length));

    let offset = 0;
    const milestones = modules.map((name) => {
      const m = {
        title: `${name} milestone`,
        description: `Design, build and test the ${name.toLowerCase()} module.`,
        weekOffset: offset,
      };
      offset += perModule;
      return m;
    });
    milestones.push({
      title: "Launch readiness",
      description: "Final QA pass, performance review and deployment to production.",
      weekOffset: weeks,
    });

    return { milestones, totalWeeks: weeks };
  }

  /**
   * Produces a task hierarchy (epics -> stories -> tasks) from an analysis.
   * Returns a flat array where each item carries `type` and a `parentIndex`
   * (index into the same array, or null for top-level epics) so the caller
   * can create Task documents in order and wire up `parent` references.
   */
  async generateTaskHierarchy({ analysis, dueDate }) {
    const templates = analysis.matchedTemplates || TASK_LIBRARY.slice(0, 5);
    const items = [];
    const baseDue = dueDate ? new Date(dueDate).getTime() : Date.now() + 30 * 24 * 60 * 60 * 1000;
    const modules = analysis.modules && analysis.modules.length ? analysis.modules : ["Core Platform"];

    modules.forEach((moduleName, epicIdx) => {
      const epicIndex = items.length;
      items.push({
        type: "epic",
        parentIndex: null,
        title: `${moduleName}`,
        description: `Everything required to deliver the ${moduleName.toLowerCase()} module.`,
        priority: "high",
        skillHints: [],
      });

      // attach 1-3 relevant templates as stories under this epic, each with a task child
      const relevant = templates.filter((_, i) => i % modules.length === epicIdx);
      const pool = relevant.length ? relevant : templates.slice(0, 2);

      pool.slice(0, 3).forEach((tpl) => {
        const storyIndex = items.length;
        items.push({
          type: "story",
          parentIndex: epicIndex,
          title: tpl.title,
          description: `Deliver: ${tpl.title.toLowerCase()}.`,
          priority: tpl.priority,
          skillHints: tpl.skillHints,
        });

        items.push({
          type: "task",
          parentIndex: storyIndex,
          title: `Implement: ${tpl.title}`,
          description: `Build and test — ${tpl.title.toLowerCase()}.`,
          priority: tpl.priority,
          skillHints: tpl.skillHints,
          labels: tpl.labels,
          estimatedHours: tpl.hours,
          dueDate: new Date(baseDue),
        });
      });
    });

    return items;
  }

  /**
   * Assigns each generated task/story to the best-matching eligible member,
   * factoring in skills, experience level, and current workload.
   */
  async assignTeam({ items, members, workloadByMember = {} }) {
    return items.map((item) => {
      if (item.type === "epic") {
        return { ...item, assignee: null, confidence: 0, aiAssignReason: "Epics group work and aren't assigned directly." };
      }

      const hints = item.skillHints || [];
      let best = null;
      let bestScore = -1;

      for (const m of members) {
        const skillScore = scoreMemberForHints(m, hints);
        const workload = workloadByMember[m.id] ?? 0;
        const workloadPenalty = Math.min(workload / 5, 3); // heavier workload lowers eligibility
        const expBonus = { Beginner: 0, Intermediate: 0.5, Advanced: 1, Expert: 1.5 }[m.experienceLevel] || 0;
        const score = skillScore * 2 + expBonus - workloadPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }

      if (!best) {
        return { ...item, assignee: null, confidence: 40, aiAssignReason: "No eligible workspace members were selected — assign manually." };
      }

      const skillScore = scoreMemberForHints(best, hints);
      const workload = workloadByMember[best.id] ?? 0;
      const confidence = Math.max(45, Math.min(97, 65 + skillScore * 8 - workload * 2));

      const reasonParts = [];
      if (skillScore > 0) reasonParts.push(`${skillScore} matching skill${skillScore === 1 ? "" : "s"} (${hints.join(", ")})`);
      reasonParts.push(`${best.experienceLevel || "Intermediate"} level`);
      reasonParts.push(workload === 0 ? "no current workload" : `currently assigned ${workload} active task${workload === 1 ? "" : "s"}`);

      return {
        ...item,
        assignee: best.id,
        confidence: Math.round(confidence),
        aiAssignReason: `Assigned to ${best.name} — ${reasonParts.join(", ")}.`,
      };
    });
  }
}

// ── Stub providers — implement these to swap in a real LLM ────────────────
class OpenAIProvider extends LocalProvider {
  get name() { return "openai"; }
  // TODO: call OpenAI's API here using process.env.OPENAI_API_KEY.
  // Falls back to LocalProvider's behaviour until this is implemented.
}
class AnthropicProvider extends LocalProvider {
  get name() { return "anthropic"; }
  // TODO: call the Anthropic API here using process.env.ANTHROPIC_API_KEY.
}
class GeminiProvider extends LocalProvider {
  get name() { return "gemini"; }
  // TODO: call Google's Gemini API here using process.env.GEMINI_API_KEY.
}
class MistralProvider extends LocalProvider {
  get name() { return "mistral"; }
  // TODO: call the Mistral API here using process.env.MISTRAL_API_KEY.
}

const PROVIDERS = {
  local: LocalProvider,
  openai: OpenAIProvider,
  anthropic: AnthropicProvider,
  gemini: GeminiProvider,
  mistral: MistralProvider,
};

function getAIProvider() {
  const key = (process.env.AI_PROVIDER || "local").toLowerCase();
  const Provider = PROVIDERS[key] || LocalProvider;
  return new Provider();
}

module.exports = { getAIProvider, LocalProvider, TASK_LIBRARY };
