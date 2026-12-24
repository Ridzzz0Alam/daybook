# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-24, evening
- **Task:** several of spec 004 at once (allowed by the human until 2026-12-27 00:00 local; after that one at a time)
- **Why paused:** not paused. A restore point in case the connection drops.

| Work | Branch, worktree under `Desktop/Projects` | State |
|---|---|---|
| 004-T5 month and day | `feat/004-t5-month-and-day`, `daybook-004-t5` | Reviewed twice, fixed, pushed at `94b438a`. Waits for CI (`gh run list --branch feat/004-t5-month-and-day`), then: tick T5 in `tasks.md`, STATUS entry, merge with `--no-ff` through `daybook-merge`, checks on the result, push, CI of `main`, production health |
| 004-T0 part D | `docs/004-ui-part-d`, `daybook-docs-partc` | Approved by the human and merged. Next: 004-T12 from `main` after the merge of T5 (`feat/004-t12-week`, `daybook-004-t12`) |
| 004-T10 repeats on screen | `feat/004-t10-repeats-on-screen`, `daybook-004-t10` | Starts from `main` after the merge of T5, by an agent |
| 003-T12 | none | Only the frame times by hand are left, when the human says that the laptop is free |

- **How we work now:** an Opus agent writes the code in its own worktree (no push, no integration or e2e runs, no `.env`). Then my review, the review of
  DeepSeek v4.1 Flash (read-only, a trial) and the tests run at the same time. Everything is fixed in one go. No Sonnet.
- **Next step:** read the result of T5's CI and merge.

### Commands on this machine
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
