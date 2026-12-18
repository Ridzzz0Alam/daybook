# Status

Every agent reads this first and adds a handoff entry at the end of every session. Newest entry on top.

## Current state

- **Phase:** 0, Foundations
- **Active spec:** `docs/specs/001-project-setup/`
- **Active task:** T0 [browser], cloud dashboards setup, done by Claude Code with `claude --chrome`
  following `docs/runbooks/001-cloud-setup.md`
- **Accounts:** GitHub, Neon, Vercel, Sentry created. Better Stack still needed (free). Google Cloud, Cloudflare
  and Resend needed in later phases.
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
