# TaskFlow AI — Backend

Express + MongoDB (Mongoose) API for the TaskFlow AI frontend. Real auth, workspaces, projects,
a task hierarchy (epics/stories/tasks/subtasks), a pluggable AI planning engine, notifications,
activity feed, and a live dashboard — everything backed by MongoDB, nothing mocked.

## 1. Install

```bash
cd taskflow_backend
npm install
```

## 2. Configure environment

```bash
cp .env.example .env
```

Open `.env` and fill in:

```
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?appName=Cluster0
MONGODB_DB_NAME=taskflow
JWT_SECRET=some-long-random-string
JWT_EXPIRES_IN=7d
AI_PROVIDER=local
PORT=5000
CORS_ORIGIN=http://localhost:5173
```

**Before this will connect:**

1. Make sure your Atlas database user has **read/write** access to the `taskflow` database.
2. **Allow your IP in Atlas** — Network Access → Add IP Address (or `0.0.0.0/0` while developing).
3. If you hit `querySrv ECONNREFUSED` on connect, that's a DNS issue, not your credentials — see
   the Troubleshooting section below.

## 3. (Optional) Seed demo data

```bash
npm run seed
```

Demo login: **alex@taskflow.ai / password123** · Workspace invite code: **demo1234**

## 4. Run

```bash
npm start        # production
npm run dev      # auto-restarts on file changes
```

Health check: `GET http://localhost:5000/api/health`

## Troubleshooting: `querySrv ECONNREFUSED` on connect

This is a Node-on-Windows DNS quirk, not your credentials — Node's internal resolver sometimes
can't resolve the `mongodb+srv://` SRV record even when `nslookup` on the same machine works
fine (common behind VPNs, corporate networks, or certain routers). `src/utils/db.js` already
works around the common case by pointing Node's resolver at Google/Cloudflare DNS before
connecting. If it still fails:
- Temporarily disconnect any VPN and retry.
- As a last resort, get a **non-SRV** connection string from Atlas (Database → Connect → Drivers
  → look for a legacy/standard connection string option) — it lists the shard hosts directly and
  skips the SRV lookup entirely.

## What's implemented

- **Auth**: signup, login, JWT, protected routes, forgot/reset password, email-verification
  architecture (see the note on email below).
- **Profiles**: name, email, profile picture (URL), bio, skills, preferred technologies,
  experience level (Beginner/Intermediate/Advanced/Expert), years of experience, availability
  (working hours, timezone, status).
- **Workspaces**: create/join, invite codes, roles — Admin / Manager / Developer / Designer / QA
  / Viewer.
- **Projects**: title, description, deadline, priority, expected team size, budget, technologies,
  repo link, documents (`{name, url}` — see the file-upload note below).
- **AI project understanding** (`src/services/aiService.js`, exposed via `/api/ai/*`): reads a
  plain-English project description and produces a complexity/duration estimate, required
  skills, a milestone roadmap, and a full Epic → Story → Task hierarchy. Runs entirely locally
  (no API key needed) and is structured so a real LLM provider is a drop-in swap later.
- **Team selection & AI assignment**: `GET /api/workspaces/:id/team-overview` returns each
  member's current workload and project count; `/api/ai/assign-team` (and the legacy
  `/api/ai/generate-plan`) assign tasks factoring in skills, experience level, and workload, and
  attach a plain-English `aiAssignReason` to every assignment.
  `POST /api/tasks/bulk-create-hierarchy` persists the whole tree, wiring up `parent` references.
- **Manual override**: `PUT /api/tasks/:id` (reassign/edit/reject-and-fix), `POST
  /api/tasks/:id/split` (into subtasks), `POST /api/tasks/merge` (combine several into one).
- **Dashboard**: `GET /api/dashboard?workspace=` returns live counts — overdue tasks, upcoming
  deadlines, workload per member, priority/status breakdown, an approximate weekly velocity
  trend — computed directly from MongoDB.
- **AI audit log**: every AI call is recorded in the `AISuggestion` collection (kind, input,
  output, provider) for traceability.
- No billing, plans, or API-key UI — this is a free product.

## What's intentionally deferred

The architecture is ready for these; they need infrastructure this project doesn't include yet:

- **Real email delivery** for password resets / verification. No mail provider is wired up —
  tokens are logged to the console and (outside production) returned in the API response instead.
  Wire up Nodemailer + SES/SendGrid/etc. in `src/routes/auth.js` where it currently logs.
- **File/document upload storage** — `Project.documents` accepts `{name, url}` today; there's no
  upload endpoint. Point `url` at files in S3/Cloudinary/etc., or add an upload route once you
  have object storage.
- **A real LLM provider** — `src/services/aiService.js` has stub classes for OpenAI, Anthropic,
  Gemini and Mistral. Implement their methods and set `AI_PROVIDER` in `.env` to switch.
- Full skeleton-loader/pagination/search polish on every list screen.
- A dedicated burndown-snapshot collection for exact historical velocity (today it's approximated
  from task timestamps).

## API overview

| Area | Routes |
|---|---|
| Auth | `POST /api/auth/signup`, `/login`, `/forgot-password`, `/reset-password`, `GET /me`, `GET /verify-email/:token`, `PUT /profile` |
| Workspaces | `GET/POST /api/workspaces`, `POST /join`, `GET/PUT/DELETE /:id`, `GET /:id/team-overview`, member role routes |
| Projects | `GET/POST /api/projects`, `GET/PUT/DELETE /:id` |
| Tasks | `GET/POST /api/tasks`, `GET/PUT/DELETE /:id`, `POST /:id/comments`, `POST /:id/split`, `POST /merge`, `POST /bulk-create-hierarchy` |
| AI | `POST /api/ai/analyze-project`, `/generate-roadmap`, `/generate-tasks`, `/assign-team`, `/generate-plan` (legacy combined) |
| Dashboard | `GET /api/dashboard?workspace=<id>` |
| Notifications | `GET /api/notifications`, `PUT /:id/read`, `PUT /read-all` |
| Activity | `GET /api/activity?workspace=<id>` |

All routes except `/api/auth/signup`, `/login`, `/forgot-password`, `/reset-password`,
`/verify-email/:token` and `/api/health` require `Authorization: Bearer <token>`.
