# TaskFlow AI — Full Stack

This project has two parts, run separately:

```
taskflow_backend/    Node.js + Express + MongoDB API
taskflow_frontend/   React + TypeScript + Vite UI (the design you uploaded)
```

## Quick start (VS Code)

Open this folder in VS Code, then open **two terminals** (Terminal → Split Terminal).

**Terminal 1 — backend**
```bash
cd taskflow_backend
npm install
cp .env.example .env
# edit .env: put your real MongoDB Atlas password in MONGODB_URI (see taskflow_backend/README.md)
npm run seed      # optional: creates demo data + demo login
npm start
```
Runs on **http://localhost:5000**.

**Terminal 2 — frontend**
```bash
cd taskflow_frontend
npm install
cp .env.example .env
npm run dev
```
Runs on **http://localhost:5173** — open that URL in your browser.

That's it — the frontend at `:5173` talks to the backend at `:5000`, which talks to your
MongoDB Atlas cluster.

## What's real vs. what you need to double check

- **Auth, workspaces, projects, tasks, comments, notifications, activity** are all backed by
  real MongoDB collections through Mongoose — nothing here is mock data anymore. Create a
  workspace/project, refresh the page, restart your backend — it's all still there because it's
  in your database.
- **The AI planner** doesn't call an external AI API — it's a local rules engine that reads your
  project description and workspace members' skills and produces a task plan. See
  `taskflow_backend/README.md` for how to swap in a real LLM call if you want one.
- **I could not test the connection to your actual Atlas cluster from here** — this sandbox's
  network is locked down to package registries only, `mongodb.net` isn't reachable from it. I
  validated the backend thoroughly in other ways (schema validation, full route-wiring tests,
  a clean `tsc` type-check and a clean `vite build` on the frontend) but the very first time you
  run `npm start` in `taskflow_backend` is the real end-to-end test. If it doesn't connect, it's
  almost always one of: wrong password, your IP isn't allow-listed in Atlas, or the DB user
  lacks read/write permission — all covered in `taskflow_backend/README.md`.
- **Rotate your Atlas password.** You pasted it in plain text in our conversation, so please
  generate a new one in Atlas and use that instead, everywhere (not just here).

## First run walkthrough

1. Start both servers as above.
2. Visit `http://localhost:5173`, click **Sign up**, create an account (or sign in with the
   seeded demo account: `alex@taskflow.ai` / `password123`).
3. Complete the 4-step profile setup (skills → experience level → role → bio/years of
   experience) — real API calls, saved to Mongo.
4. You'll land on the dashboard, now showing real overdue/upcoming/workload numbers pulled from
   `GET /api/dashboard`. Go to **Workspaces** and create one if you don't have one yet (the seed
   script gives the demo account one, "TaskFlow HQ").
5. Go to **Projects → New Project**. Fill in the description plus priority, deadline, team size,
   budget, technologies and repo link, then **check which teammates are eligible** for this
   project (their current workload and project count are shown next to each name) before hitting
   **Generate AI Plan**. The AI reads only the checked members' skills and workload.
6. **Approve & Launch Sprint** creates the project and every task for real in MongoDB, then
   drops you on the **Kanban board**, where cards can carry an Epic/Story/Subtask badge if the
   AI generated a hierarchy. Drag cards between columns — each move is a real `PUT /api/tasks/:id`.
7. Click into any card to open the detail drawer, add comments — also real and persisted.
8. **Notifications** and **Activity** reflect real events. **Settings** has no billing or API-key
   noise — this is a free product.

## New in this update

- Extended profiles (bio, experience level, years of experience, preferred technologies,
  availability), workspace roles (Admin/Manager/Developer/Designer/QA/Viewer), richer projects
  (priority, deadline, team size, budget, technologies, repo link), a full Epic → Story → Task →
  Subtask hierarchy, a pluggable AI service layer with 4 granular endpoints plus team-workload
  aware assignment, a real dashboard aggregation endpoint, and forgot/reset password. Full detail
  — including what's intentionally deferred (real email delivery, file uploads, a real LLM
  provider) — is in `taskflow_backend/README.md`.

## Deploying beyond localhost

- Backend: any Node host (Render, Railway, Fly.io, an EC2 box, etc.). Set the same environment
  variables from `.env.example` there.
- Frontend: `npm run build` in `taskflow_frontend` produces a static `dist/` folder you can
  deploy anywhere (Vercel, Netlify, S3+CloudFront, etc.). Set `VITE_API_URL` to your deployed
  backend's URL before building.
- Update `CORS_ORIGIN` on the backend to your deployed frontend's URL.
