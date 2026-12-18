# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-18 23:20 (UTC)
- **Task:** 001-T7, Vercel deploys + error tracking + uptime, from docs/specs/001-project-setup/tasks.md
- **Branch:** feat/001-t7-deploy-observability (last code commit: ee422da, pushed: yes)
- **Why paused:** waiting for Gemini Neon's second review (docs and handoff pushed in 0da4035)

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
- [browser] Fixed (by the human): Vercel Framework Preset "Other" -> "Next.js" and production redeployed;
  production served Vercel's own `404 NOT_FOUND` for every path before. Now `GET /api/health` -> 200
  `{"status":"ok","db":"ok"}` from `fra1`.
- [browser] Fixed (by the human, on my recommendation): Vercel Node.js Version 26.x -> 24.x to match `.nvmrc`
  and CI. Applies from the next deploy (the merge into `main` redeploys production).
- [browser] Better Stack uptime monitor created: `https://daybook-nu-amber.vercel.app/api/health`, "URL becomes
  unavailable", every 3 minutes, e-mail to the primary responder, monitor id 5444462. First check: Up.

### Next step
1. DONE (0da4035): DEVLOG entry and T7 STATUS handoff. Waiting: the human sends Gemini Neon the review prompt;
   ask the human to send Gemini Neon the second-review prompt for `feat/001-t7-deploy-observability`.
2. After review applied: merge into `main`; confirm the production deploy built with Node 24 and is healthy.
3. Production error test (the human's one-time OK, already given): add `ERROR_TEST_ENABLED=true` to Vercel
   production env, redeploy, open `/debug/error-test`, click both buttons, confirm both errors in Better Stack
   (ADR 0004 fallback if the browser error does not arrive), then **immediately remove the variable and
   redeploy**, and confirm both paths answer 404 again.
4. Closing T7 docs (handoff results, tick T7, reset this file to idle) on a small `docs/` branch. Then T8.

### Open questions / blockers
- Waiting on Gemini Neon's second review (received 2026-12-18: approve with nits; being applied).
- Dependabot alert #1 (esbuild via drizzle-kit, dev-only) is still open; noted in the T5 handoff.

### Commands to get back to a working state
- `git switch feat/001-t7-deploy-observability && corepack pnpm install`
- `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`
- e2e locally: start `corepack pnpm start` (after `corepack pnpm build`) or `corepack pnpm dev` yourself,
  then `corepack pnpm test:e2e` (Playwright reuses it; `pnpm` is not on PATH here).
- Chrome: the extension runs in "Browser 2" (Windows, this machine); sign-ins happen in that tab group.
