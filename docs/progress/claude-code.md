# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T1, pooled connections and transactions, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t1-transactions (pushed)
- **Why paused:** waiting for review

### Done so far
- All of T1; see the newest handoff in docs/STATUS.md.

### In progress
- Nothing uncommitted. An uncommitted `docs/specs/003-core-tasks/ui.md` is Gemini Neon's T0 work: do not put it on this branch.

### Next step
1. Apply Gemini Neon's review, one commit for each suggestion.
2. After the human has read the diff and signed in on the preview: tick T1, reset this file to idle, merge (rule 6).
3. After the merge, the human signs in on production. Then T2 on `feat/003-t2-tables`.

### Open questions / blockers
- None.

### Commands to get back to a working state
- `git switch feat/003-t1-transactions && corepack pnpm install`
- `corepack pnpm lint`, `typecheck` and `test`
