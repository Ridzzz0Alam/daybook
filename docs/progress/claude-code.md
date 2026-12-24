# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-24, late evening
- **Task:** the fix for reload and Back, then 004-T11 (several agents at once are allowed by the human until 2026-12-27 00:00 local; after that one task at a time)
- **Why paused:** the human called it a day. Continue on 2026-12-25.

| Work | Branch, worktree under `Desktop/Projects` | State |
|---|---|---|
| 004-T10 repeats on screen | `feat/004-t10-repeats-on-screen`, `daybook-004-t10` | Reviewed, queries read and merge approved by the human. If it is not in `main` yet: merge it when its CI (run 51668203695) is green |
| Reload and Back | `fix/calendar-back-after-reload`, `daybook-fix-back` | Code written; unit tests of the proxy, lint and types pass. **Not finished:** permanent browser tests, all e2e tests, STATUS entry, review |
| 003-T12 | none | Only the frame times by hand are left, when the human says that the laptop is free |

- **The fix:** `src/proxy.ts` takes the query out of the address of `/app` pages and gives it in the header `x-page-query`. Next.js then never remembers a query that we have changed
  in the browser only. `useAddressQuery` replaces `useSearchParams`. The branch also fixes a lost step when an arrow key is pressed while the address catches up. The human reads
  the diff before the merge, as it touches the file with the redirect of visitors without a session.
- **How we work now:** an Opus agent writes the code in its own worktree (no push, no integration or e2e runs, no `.env`). Then my review, the review of
  DeepSeek v4.1 Flash (read-only, a trial) and the tests run at the same time. Everything is fixed in one go. No Sonnet.
- **Next step:** prove the fix with a browser test that fails on the old code, take in `main` with T10 (its `on=` in the address has to go through `useAddressQuery` too), and finish it before T11.

### Commands on this machine
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
