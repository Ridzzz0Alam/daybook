# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-18 22:05 (UTC)
- **Task:** 001-T7, Vercel deploys + error tracking + uptime, from docs/specs/001-project-setup/tasks.md
- **Branch:** feat/001-t7-deploy-observability (last commit: 333e1f3, pushed: yes)
- **Why paused:** end of step; waiting for the human to pick how test errors are triggered in production

### Done so far
- T6 merged; CI green on `main` (b71520b). Vercel status on `main` is success (production deploys from `main`).
- Sentry SDK `@sentry/nextjs@11.28.0` (pinned): `src/instrumentation.ts` inits the server SDK after env
  validation and exports `onRequestError`; `src/instrumentation-client.ts` inits the browser SDK;
  `src/app/global-error.tsx` reports root-layout errors; shared options in `src/lib/observability.ts`
  (errors only, `enabled` only with a DSN, `environment` from `VERCEL_ENV`); optional `SENTRY_DSN` in
  `src/lib/env.ts`. No `withSentryConfig` (source map upload and tunnel target Sentry, not Better Stack).
- `lint`, `typecheck`, `test` (35), `build`, `test:e2e` against `next start` pass.

### In progress
- Nothing uncommitted.

### Next step
1. Human decides how to trigger the test errors in production (asked in chat).
2. Implement that, push, merge path per review rules.
3. [browser] Find the production domain in Vercel; check `/api/health` returns 200 there; runbook part E:
   Better Stack uptime monitor on `https://<domain>/api/health`, every 3 min, email alerts; trigger server and
   browser test errors; confirm both arrive in Better Stack; ADR 0004 fallback if browser errors do not.
4. DEVLOG entry, STATUS handoff, tick T7, reset this file to idle.

### Open questions / blockers
- How to trigger test errors in production (see chat).
- Neon production (`main`) branch is not migrated; `/api/health` does not need a table, so not blocking T7.

### Commands to get back to a working state
- `git switch feat/001-t7-deploy-observability && corepack pnpm install`
- `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`
