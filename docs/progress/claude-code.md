# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-18 22:10 (UTC)
- **Task:** 001-T7, Vercel deploys + error tracking + uptime, from docs/specs/001-project-setup/tasks.md
- **Branch:** feat/001-t7-deploy-observability (last code commit: ee422da, pushed: yes)
- **Why paused:** human starting a new context window; blocked on the human's OK to fix a Vercel setting

### Done so far
- T6 merged (CI green on `main`, b71520b). STATUS.md on `main` says Active task T7, Blocked on nothing.
- Sentry SDK `@sentry/nextjs@11.28.0` (pinned) sending to Better Stack: `src/instrumentation.ts` (server init
  after env validation, `onRequestError`), `src/instrumentation-client.ts` (browser init),
  `src/app/global-error.tsx`, shared options `src/lib/observability.ts` (errors only, `enabled` only with a
  DSN, `environment: vercelEnv || "development"`, `sendDefaultPii: false`), optional `SENTRY_DSN` in
  `src/lib/env.ts`. No `withSentryConfig` (source maps and tunnel target Sentry, not Better Stack).
- Error test, as the human specified (option 1): server-only flag `ERROR_TEST_ENABLED` (exactly `"true"`),
  read per request (`src/lib/error-test.ts`). `src/proxy.ts` answers 404 for `/debug/:path*` and
  `/api/debug/:path*` before rendering while off (needed: with Cache Components a page-level `notFound()`
  streams a 200; the e2e test caught it). Second layer: `notFound()` in `POST /api/debug/error-test`
  (`src/app/api/debug/error-test/route.ts`, throws "Daybook test error from the server") and in
  `src/app/debug/error-test/error-test-controls.tsx` (inside `<Suspense>` in `page.tsx`; buttons in
  `error-test-buttons.tsx`: browser throw from an event handler, and a POST to the route). `.env.example`
  documents the flag.
- Verified locally: `lint`, `typecheck`, `test` (48), `build`, `test:e2e` (4) pass. Flag off: page and route
  404 (route also for GET). Flag on: page 200 with buttons, POST 500 with the error in the server log.
- [browser] Vercel (Chrome signed in): previews build for every pushed branch and production builds from
  `main` (checked on the Deployments page). Production domain: `daybook-nu-amber.vercel.app`.

### In progress
- **Found: production serves Vercel's own `404 NOT_FOUND` for every path** (`/`, `/api/health`), header
  `X-Vercel-Error: NOT_FOUND`. Cause: Vercel → daybook → Settings → Build and Deployment → Framework Preset
  is **"Other"** (project created in T0 before the Next.js app existed). Previews are affected too.
- I selected "Next.js" in that dropdown but **did not save**: auto mode blocked the Save click as an
  unapproved cloud change. I asked the human for approval; no answer yet. Nothing in Vercel was changed.

### Next step
1. Ask the human (again, plainly) to approve: save Framework Preset = Next.js on Vercel project `daybook`, then
   redeploy the current production deployment (b71520b) from the Deployments page. Or the human clicks Save
   and redeploys. Runbook 001 part C step 1 already specifies framework Next.js.
2. Also check Settings → Build and Deployment → Node.js Version is 24.x (matches `.nvmrc`); ask before changing.
3. `curl -i https://daybook-nu-amber.vercel.app/api/health` → expect 200 `{"status":"ok","db":"ok"}`.
   Production `DATABASE_URL` points at Neon `main`, which is not migrated; `/api/health` needs no table.
4. [browser] Runbook part E.1: Better Stack uptime monitor on `https://daybook-nu-amber.vercel.app/api/health`,
   every 3 minutes, email alerts (human signs in to Better Stack if asked).
5. Write DEVLOG entry (Sentry setup, proxy gate, Framework Preset finding) and the T7 STATUS handoff; ask the
   human to send Gemini Neon the second-review prompt for `feat/001-t7-deploy-observability`.
6. After review applied: merge into `main` (rule 6; not a rule 4 branch, but it adds a Vercel env flow).
7. Production error test (the human's one-time OK, already given): add `ERROR_TEST_ENABLED=true` to Vercel
   production env, redeploy, open `/debug/error-test`, click both buttons, confirm both errors in Better Stack
   (ADR 0004 fallback if the browser error does not arrive), then **immediately remove the variable and
   redeploy**, and confirm both paths answer 404 again.
8. Closing T7 docs (handoff results, tick T7, reset this file to idle) on a small `docs/` branch, since
   nothing is committed on `main` directly. Then T8 (README).

### Open questions / blockers
- Waiting on the human's approval to save the Vercel Framework Preset and redeploy production.
- Dependabot alert #1 (esbuild via drizzle-kit, dev-only) is still open; noted in the T5 handoff.

### Commands to get back to a working state
- `git switch feat/001-t7-deploy-observability && corepack pnpm install`
- `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`
- e2e locally: start `corepack pnpm start` (after `corepack pnpm build`) or `corepack pnpm dev` yourself,
  then `corepack pnpm test:e2e` (Playwright reuses it; `pnpm` is not on PATH here).
- Chrome: the extension runs in "Browser 2" (Windows, this machine); sign-ins happen in that tab group.
