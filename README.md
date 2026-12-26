# Daybook

The Daybook server and web app. A personal task manager with lists, Kanban, calendar, repeating tasks, reliable reminders, focus timer, habits,
offline sync and integrations. Built from scratch as a learning and portfolio project.

- **Production:** https://daybook-nu-amber.vercel.app (health check: `/api/health`; without the database: `/api/health/live`)
- **Stack:** Next.js (App Router) + React + TypeScript + Tailwind CSS on Vercel, PostgreSQL on Neon with Drizzle ORM, Better Stack for errors and uptime, GitHub Actions for CI.

> Not affiliated with or derived from any existing product's code or design.

## Requirements

- **Node.js 24** (pinned in `.nvmrc`; with nvm run `nvm use`)
- **pnpm 11** (pinned in `packageManager`). Run `corepack enable` once to put it on your PATH; without it, prefix commands with `corepack` (`corepack pnpm install`). `pnpm check` and `pnpm test:e2e` call `pnpm` internally, so enable Corepack before using them.
- A **Neon** project (the free plan is enough) with branches `dev` (local development) and `test` (integration tests), plus the default `main` branch for production. CI tests against a plain Postgres of the same version.

## Setup

1. Clone the repo and move into it:
   ```bash
   git clone https://github.com/Ridzzz0Alam/daybook.git
   cd daybook
   ```
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Create your env file and fill it in (see [Environment variables](#environment-variables)):
   ```bash
   cp .env.example .env.local
   ```
   On Windows PowerShell: `Copy-Item .env.example .env.local`. At minimum set `DATABASE_URL` to your Neon `dev` branch connection string.
4. Apply the database migrations:
   ```bash
   pnpm db:migrate
   ```
5. Start the dev server:
   ```bash
   pnpm dev
   ```
   Open http://localhost:3000.
6. Check that the app and database are up:
   ```bash
   curl -i http://localhost:3000/api/health
   ```
   On Windows PowerShell: `curl.exe -i http://localhost:3000/api/health`. It returns `200 {"status":"ok","db":"ok"}` when the database is reachable, or `503 {"status":"error","db":"unreachable"}` otherwise.

The app validates its environment at server start and refuses to start with a clear message if a variable is missing or invalid. The sign-in variables are checked the first time sign-in is used, so the build, the migrations and the database tests run without them.

## Environment variables

Copy `.env.example` to `.env.local` (not committed) and fill in:

| Variable | Required | Used for |
|---|---|---|
| `DATABASE_URL` | Yes | Neon connection string: `dev` branch locally, `dev` for Vercel previews, `main` for production |
| `TEST_DATABASE_URL` | For integration tests | Neon `test` branch; must be a different branch from `DATABASE_URL`, since the test setup migrates it before running tests |
| `BETTER_AUTH_SECRET` | For sign-in | Signs session cookies and encrypts stored Google tokens; at least 32 characters, a different value in every environment (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | For sign-in, except on previews | The app's own origin: `http://localhost:3000` locally, the production URL in production. Left unset on Vercel previews |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | For sign-in | Google OAuth client `daybook-web` (runbook part F), the same client in every environment |
| `OAUTH_PROXY_SECRET` | On Vercel only | Lets previews sign in through production's Google callback ([ADR 0006](docs/adr/0006-preview-sign-in.md)); one value shared by Production and Preview, at least 32 characters. Never set locally |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | No | Better Stack's Sentry-compatible DSN (same value for both). Without it the server and browser send no errors |
| `ERROR_TEST_ENABLED` | No | Set to `"true"` only while testing error reporting: enables `/debug/error-test` and `POST /api/debug/error-test`; unset means both answer `404` |
| `BETTERSTACK_LOGS_SOURCE_TOKEN`, `BETTERSTACK_LOGS_INGEST_HOST` | No (Phase 10) | Better Stack log source `daybook` |

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Start the development server at http://localhost:3000 |
| `pnpm build` / `pnpm start` | Production build and local production server |
| `pnpm vercel-build` | Vercel's build command; migrates first only when `VERCEL_ENV=production`. Not for local use |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `next typegen && tsc --noEmit` |
| `pnpm test` | Vitest unit and integration tests; needs `TEST_DATABASE_URL` and migrates the `test` branch first |
| `pnpm test:unit` | Unit tests only; no database needed |
| `pnpm test:e2e` | Playwright end-to-end tests; starts `pnpm dev` locally, or a production build when `CI` is set. Install the browser once with `pnpm exec playwright install chromium` |
| `pnpm check` | `lint` + `typecheck` + `test`; must pass before a branch is merged |
| `pnpm db:generate` | Generate a Drizzle migration into `drizzle/` from changes in `src/lib/db/schema.ts` |
| `pnpm db:migrate` | Apply pending migrations to `DATABASE_URL` |

`pnpm test` (and so `pnpm check`) runs the integration tests, which need `TEST_DATABASE_URL` set to the Neon `test` branch; they refuse a URL on the same branch as `DATABASE_URL`. `pnpm test:e2e` does not read `TEST_DATABASE_URL`: locally it drives the app on your `DATABASE_URL` (the `dev` branch), and in CI on a database of the job's own. Never point either at production.

## CI and deploys

- **CI:** GitHub Actions (`.github/workflows/ci.yml`) runs on every push to every branch, `main` included: `check` runs lint, typecheck and tests, and at the same time `e2e` runs Playwright against a production build, split over three jobs. Each job has a Postgres of its own. On `main`, both are left out if the same files already passed on a branch, and `neon` runs the migrations and some of the tests against the Neon `test` branch (`TEST_DATABASE_URL` secret) ([ADR 0016](docs/adr/0016-database-in-ci.md)).
- **Deploys:** Vercel builds a preview for every pushed branch; `main` deploys to production. Vercel env vars (Preview and Production) hold `DATABASE_URL`, `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN`.
- **Migrations:** generated into `drizzle/` with `pnpm db:generate` and applied with `pnpm db:migrate` to the branch in `DATABASE_URL`; never edit an applied migration. Production builds on Vercel run `pnpm vercel-build`, which applies pending migrations to Neon `main` before `next build` (a failed migration fails the deploy); preview, CI and local builds never migrate. Migrations must be expand/contract, since they run while the previous deployment still serves ([ADR 0005](docs/adr/0005-production-migrations.md)).

## Project docs

| File | What it is |
|---|---|
| [AGENTS.md](AGENTS.md) | Rules every AI coding agent follows (single source of truth) |
| [CLAUDE.md](CLAUDE.md) | Imports AGENTS.md, plus Claude Code notes |
| [.gemini/settings.json](.gemini/settings.json) | Makes Gemini CLI load AGENTS.md and limits its tools (it reviews and designs, writes no code) |
| [docs/PLAN.md](docs/PLAN.md) | Roadmap by phase, with the system design concepts in each |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, data model, sync and reminder pipelines |
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | How multiple AI agents build this: spec-driven loop, prompts, handoffs |
| [docs/STATUS.md](docs/STATUS.md) | Current state and handoff log; agents read this first |
| [docs/progress/](docs/progress/) | Per-agent mid-task checkpoints, so paused or out-of-context work can resume |
| [docs/DEVLOG.md](docs/DEVLOG.md) | Problems and decisions, written as interview stories |
| [docs/adr/](docs/adr/) | Architecture decision records |
| [contracts/](contracts/) | API spec, sync protocol, native sign-in and shared test cases used by every Daybook app |
| [docs/runbooks/](docs/runbooks/) | Step-by-step cloud setup, done by Claude Code through Chrome |
| [docs/specs/](docs/specs/) | One folder per feature: spec, plan, tasks |
