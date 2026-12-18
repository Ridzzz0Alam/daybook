# Status

Every agent reads this first and adds a handoff entry at the end of every session. Newest entry on top.

## Current state

- **Phase:** 0, Foundations
- **Active spec:** `docs/specs/001-project-setup/`
- **Active task:** T1, scaffold the Next.js app. Owner: DeepSeek. Reviewer: Claude Code.
- **Accounts:** GitHub, Neon, Vercel, Better Stack set up for this repo; Sentry kept as fallback. Google Cloud,
  Cloudflare and Resend needed in later phases.
- **Cloud resources:** GitHub `Ridzzz0Alam/daybook` (public, `main` protected); Neon project `daybook`
  (`autumn-block-89987902`, aws-eu-central-1, branches `main`/`dev`/`test`); Vercel project `daybook`
  (functions in `fra1`); Better Stack error app `daybook` and log source `daybook` (US data region, free plan).
- **Team:** Claude Code (tech lead, main reviewer), Gemini Neon (senior dev, second reviewer), DeepSeek v4.1
  Flash 1214 (mid dev). See `docs/WORKFLOW.md`.
- **Blocked on:** nothing
- **Production URL:** not deployed yet

## Handoff log

<!-- Template: copy for each session

### YYYY-MM-DD, <agent/model>, task <ID>
- Done:
- Tests added:
- Not done / next step:
- Decisions made (link DEVLOG or ADR):
- Problems noticed outside this task:
- Commands to verify: pnpm check
-->

### 2026-12-18, Claude Opus 5.5, task 001-T0 [browser]
- Done: runbook 001 parts A to D. GitHub: repo pushed, `main` protected (PR required, admins included, no
  force-push or deletion, 0 approvals since a solo owner cannot approve own PRs), Dependabot alerts, secret
  scanning and push protection on. Neon: project `daybook` in Frankfurt with `dev` and `test` branches; `dev`
  URL in `.env.local`, `test` URL in GitHub secret `TEST_DATABASE_URL`. Vercel: project linked to the repo,
  production from `main`, `DATABASE_URL` (production -> Neon `main`, preview -> `dev`), `SENTRY_DSN`,
  `NEXT_PUBLIC_SENTRY_DSN`, function region `fra1`. Better Stack: error app and log source `daybook`.
  Added `.env.example`. No secret appeared in chat; the human pasted the DSN.
- Tests added: none (no code). Runbook final check passed.
- Not done / next step: T1 (DeepSeek). Better Stack logs token is left for Phase 10. Branch protection was
  verified through the API, not with a rejected test push. Required status checks are added after T6.
- Decisions made: Better Stack data region stays US (other regions are paid). Connection strings are the direct
  (non-pooled) Neon URLs; T4 decides whether the app needs the pooled one too. Vercel's Neon integration
  (per-PR database branches) not installed; revisit as the spec 001 stretch goal, with the human's approval.
- Problems noticed outside this task: none new.
- Commands to verify: `gh secret list`, `vercel env ls`, `neonctl branches list --project-id autumn-block-89987902`

### 2026-12-18, Claude Opus 5.5, planning (team roles + rename)
- Done: renamed this repo from `daybook-server` to `daybook` (PLAN.md, runbook 001). Defined the team: Claude Code
  as tech lead and main reviewer, Gemini Neon as senior dev and part-time second reviewer, DeepSeek as mid dev.
  Added "Team and roles" with assignment and review rules to WORKFLOW.md, "Team by phase" to PLAN.md, a Team
  section to AGENTS.md, Owner/Reviewers on every spec 001 task and in the tasks template, and reviewer lines in
  the PR template.
- Not done / next step: run T0 with `claude --chrome`. Deferred to the end at the human's request:
  ARCHITECTURE.md open question 4 still mentions React Native, which conflicts with the native-app plan in PLAN.md.
- Problems noticed outside this task: PLAN.md heading "## This repo" is merged with the paragraph after it.

### 2026-12-17, Claude Opus 5.5, planning (rename + native plans)
- Done: renamed project to Daybook (repo `daybook-server`); added `contracts/` (API outline, sync protocol,
  native sign-in, test-vector format with verified examples); added the multi-repo roadmap and gate to PLAN.md;
  created plan folders for `daybook-desktop`, `daybook-android`, `daybook-ios`.
- Next step: unchanged, run T0 with `claude --chrome`.

### 2026-12-17, Claude Opus 5.5, planning (update)
- Done: accounts confirmed; switched error tracking to Better Stack with the Sentry SDK (ADR 0004, Datadog
  rejected); added runbook 001 for browser-based setup with Claude Code + Chrome; added task T0.
- Not done / next step: run T0 with `claude --chrome`, then any agent starts T1.

### 2026-12-17, Claude Opus 5.5, planning
- Done: created project docs (AGENTS.md, CLAUDE.md, PLAN.md, ARCHITECTURE.md, WORKFLOW.md, ADRs 0001-0003, spec 001).
- Decisions made: ADR 0001 (modular monolith), ADR 0002 (stack), ADR 0003 (local-first sync, proposed).
