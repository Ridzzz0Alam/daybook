# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 003-T5, app shell and lists, from docs/specs/003-core-tasks/tasks.md
- **Branch:** feat/003-t5-app-shell (pushed)
- **Why paused:** the human starts a new session; both tasks wait for a review or an approval

### Where everything stands (both branches hold this list)
- **On `main` (`926c9ca`), live:** T0 to T3.
- **T4, tasks service**, `feat/003-t4-tasks-service`, code complete at `06d5c19`. Gemini Neon approved it; the one nit is applied and
  needs no new review (rule 6). **Missing:** the human has not said that they read the diff and it may merge (rule 4). Asked
  twice; do not merge without that answer.
- **T5, app shell and lists**, `feat/003-t5-app-shell`, code complete at `7192c45`. Started before T4's merge because the human asked;
  it does not depend on T4. **Missing:** Gemini Neon's second review (prompt given to the human: commits 926c9ca..7192c45). No
  rule 4 approval needed.
- Checked locally on both: lint, typecheck, unit, integration. T5 also: all 41 e2e against a production build, except that after
  the last fix only the list tests were run again. CI was still running on both when this was written, and pushing this
  checkpoint started it again: check it with `gh run list`.

### In progress
- Nothing uncommitted, no stash, no server left running.

### Next step
1. Check CI on both branch heads. T5's e2e have not yet passed in CI; it is slower there (one worker, database about 130 ms away),
   so look for timeouts in `e2e/lists.spec.ts` first.
2. When the human approves T4: tick T4, add a STATUS entry, set this file to idle, and merge (rule 6: all checks on the merged
   result, then push, then CI, the Vercel deploy and `/api/health` on production).
3. When Gemini Neon's T5 review is in: apply it, merge `main` into the T5 branch, tick T5 and merge the same way. T4 and T5 both add
   entries at the top of STATUS and DEVLOG and change this file: keep both entries.
4. The human was asked, without an answer yet: should adding a list open it? Now it does not. They were also promised the
   link to T5's Vercel preview (`gh api repos/{owner}/{repo}/deployments`).
5. Then T6 on `feat/003-t6-list-view`. It needs T4 and T5 merged, and also covers what T5 left out: the "…" menu in a list page's
   header, the counts, and the second line of the empty state.

### Open questions / blockers
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
