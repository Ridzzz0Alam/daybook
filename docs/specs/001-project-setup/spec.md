# 001: Project setup, spec

- **Status:** approved
- **Phase:** 0, Foundations

## Problem

There is no codebase yet. Every later phase needs a repo, a database, CI, and a deployed environment that agents
and the human can rely on.

## User stories

- As the developer, I want one command to run the app locally, so that any agent can start work immediately.
- As the developer, I want every pushed branch checked and deployed to a preview, so that broken code never reaches `main`.
- As the developer, I want a production URL with a health check, so that I know the app and database are up.

## Acceptance criteria

- [x] `pnpm install && pnpm dev` starts the app locally with only `.env.local` filled from `.env.example`.
- [x] `pnpm check` runs lint, typecheck and tests, and passes on a clean clone.
- [x] Drizzle is connected to Neon; `pnpm db:migrate` applies an initial migration with a small
      `app_meta` table (proves the pipeline before the auth schema exists).
- [x] `GET /api/health` returns `200 {"status":"ok","db":"ok"}` when the db is reachable and `503` otherwise.
- [x] GitHub Actions runs `pnpm check` on every push to a task branch and to `main`.
- [x] Every pushed branch gets a Vercel preview deployment; `main` deploys to production.
- [x] Better Stack receives a test error from the server and from the browser in production, and an uptime
      monitor watches `/api/health`.
- [x] `README.md` explains setup in under 10 steps.

## Out of scope

Google OAuth setup (Phase 1), any product features, PWA, styling beyond the default.

## Open questions

- None. (App name decided: Daybook.)
