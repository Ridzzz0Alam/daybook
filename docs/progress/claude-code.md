# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T1, pooled connections and transactions, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t1-transactions (pushed). Spec 003 is approved and on `main`.
- **Why paused:** the human is starting another agent. T1 is **not merged**: two things from the human are open (below).

### Done so far
- All of T1, self-checked and reviewed by Gemini Neon. Both findings are answered in the newest STATUS handoff. The fixes
  only apply that review, so no new second review is needed (WORKFLOW rule 6).

### In progress
- Nothing uncommitted of ours. `docs/specs/003-core-tasks/ui.md` is untracked in the shared working folder: it is Gemini
  Neon's T0 work in progress. Do not delete it or commit it on this branch; T0 gets its own branch.

### Next step
1. Ask the human for both, unless their message already gives them: (a) they have read the diff and it may merge (rule 4,
   auth); (b) Google sign-in works on https://daybook-git-feat-003-t1-transactions-ridzzz0alams-projects.vercel.app
2. Check that CI passed on the branch head. Tick T1 in tasks.md, set STATUS active tasks to T2 and T0, reset this file to
   idle, then merge with the commands in WORKFLOW rule 6.
3. After the merge: check production `/api/health`, and ask the human to sign in on production once.
4. Start T2 on `feat/003-t2-tables` (tables, two migrations; the human reads that diff too).

### Open questions / blockers
- The two items in step 1.
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `git fetch origin && git switch feat/003-t1-transactions && git pull --ff-only && corepack pnpm install`
- Read the change: `git diff origin/main...origin/feat/003-t1-transactions`
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
