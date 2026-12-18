# 001: Project setup, tasks

Accounts set up in T0: GitHub, Neon, Vercel, Better Stack. Sentry exists as a fallback.
Needed later: Google Cloud (Phase 1), Cloudflare and Resend (Phase 5). Sentry is kept as a fallback only (ADR 0004).

Owners and reviewers follow `docs/WORKFLOW.md`, "Team and roles". From T2 on, every task is reviewed by
Claude Code (review and fix) and then Gemini Neon (second review); each Reviewers line below spells this out,
plus any extra step. Order of work: T0 → T1 → T3 → T2
→ T4 → (T5, T6 in parallel) → T7 → T8.

- [x] **T0 [browser]: Cloud dashboards setup**
  - Owner: Claude Code (tech lead, [browser])
  - Reviewers: the human runs the runbook final check (no code diff to review)
  - Do: Claude Code with `claude --chrome` follows `docs/runbooks/001-cloud-setup.md`, parts A to D.
  - Acceptance: GitHub repo exists with `main` protected; Neon project `daybook` with `dev` branch; Vercel project
    linked to the repo; Better Stack source created; every secret is in `.env.local` and Vercel env, never in chat.
  - Test: the runbook's final check list passes.
  - Depends on: nothing.

- [x] **T1: Scaffold the Next.js app**
  - Owner: DeepSeek
  - Reviewers: Claude Code
  - Do: run create-next-app with TypeScript, Tailwind, App Router, ESLint, `src/`, pnpm; add `.nvmrc`; move these docs in.
  - Acceptance: `pnpm dev` serves the default page; `pnpm lint` passes.
  - Test: none beyond lint (no logic yet).
  - Depends on: T0 (repo exists).

- [x] **T2: Validated environment config**
  - Owner: DeepSeek
  - Reviewers: Claude Code, then Gemini Neon
  - Do: `src/lib/env.ts` parsing env with Zod; `.env.example` with `DATABASE_URL`.
  - Acceptance: the app fails fast with a clear message when a required variable is missing.
  - Test: unit tests for valid and missing env. Then delete `src/lib/smoke.ts` and `src/lib/smoke.test.ts`
    (T3 placeholders; code that exists only for a test is dead code).
  - Depends on: T1, T3 (unit tests need Vitest; both change package.json).

- [x] **T3: Test tooling and `pnpm check`**
  - Owner: Gemini Neon (sets the test conventions every later task copies)
  - Reviewers: Claude Code
  - Do: add Vitest and Playwright; scripts `test`, `test:e2e`, `typecheck`, `check`. The typecheck script must be `next typegen && tsc --noEmit` (route types like LayoutProps do not exist on a fresh clone otherwise).
  - Acceptance: `pnpm check` runs lint + typecheck + tests and passes.
  - Test: one trivial unit test and one Playwright smoke test.
  - Depends on: T1.

- [x] **T4: Drizzle + Neon + first migration**
  - Owner: Claude Code (first schema and migration)
  - Reviewers: Claude Code self-check, Gemini Neon, and the human reads the diff (schema change, review rule 4)
  - Do: `drizzle.config.ts`, `src/lib/db.ts`, `app_meta` schema, scripts `db:generate`, `db:migrate`.
  - Acceptance: migration applies to the Neon `dev` branch; a query against `app_meta` works.
  - Test: integration test reading and writing `app_meta`.
  - Depends on: T0, T2, T3.

- [x] **T5: Health check route**
  - Owner: Claude Code (moved from DeepSeek at the human's request, 2026-12-18, to reach the UI phases sooner)
  - Reviewers: Claude Code self-check, then Gemini Neon
  - Do: `GET /api/health` with a db ping and a short timeout.
  - Acceptance: matches the spec's 200/503 behaviour.
  - Test: integration tests for both cases.
  - Depends on: T4.

- [x] **T6: CI**
  - Owner: Claude Code
  - Reviewers: Claude Code self-check, Gemini Neon, and the human reads the diff (handles secrets, review rule 4)
  - Do: `.github/workflows/ci.yml` running `pnpm check` on pushes to every branch, `main` included, using a Neon test branch via a GitHub secret
    (secret added in runbook part A or with `gh secret set`).
  - Note: run e2e in CI against a production build (`pnpm build && pnpm start` as Playwright's `webServer`
    when `CI` is set), not `pnpm dev`.
  - Acceptance: a pushed branch shows a green check; a deliberately failing test turns it red.
  - Depends on: T3, T4.

- [x] **T7: Vercel deploys + error tracking + uptime**
  - Owner: Claude Code (Sentry SDK code and runbook part E in Chrome)
  - Reviewers: Claude Code self-check, Gemini Neon (code and the part E handoff)
  - Do: confirm a preview per pushed branch and production from `main`; add the Sentry Next.js SDK with Better Stack's DSN;
    runbook part E adds the uptime monitor.
  - Acceptance: production `/api/health` returns 200; a test error from server and browser appears in Better Stack;
    the uptime monitor is green. If browser errors do not arrive, record it in DEVLOG and apply the ADR 0004 fallback.
  - Depends on: T5, T6.

- [ ] **T8: README**
  - Owner: DeepSeek
  - Reviewers: Claude Code, then Gemini Neon
  - Do: setup steps, scripts, links to docs.
  - Acceptance: a fresh clone can be running locally by following it.
  - Depends on: T1 to T7.
