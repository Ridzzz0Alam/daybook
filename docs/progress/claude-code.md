# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-24, late evening
- **Task:** the fix for reload and Back, then 004-T11 (several agents at once are allowed by the human until 2026-12-27 00:00 local; after that one task at a time)
- **Why paused:** the human called it a day. Continue on 2026-12-25, maybe on another computer (Linux): see "Moving to another computer" below.

| Work | Branch, worktree under `Desktop/Projects` | State |
|---|---|---|
| Reload and Back | `fix/calendar-back-after-reload` | Code written, on GitHub. A browser trial (`e2e/zz-trial.spec.ts` on that branch) got stuck on the code of `main` and not with the fix. **Not finished:** see "Next step" |
| 003-T12 | none | Only the frame times by hand are left, when the human says that the laptop is free |

- **The fix:** `src/proxy.ts` takes the query out of the address of `/app` pages and gives it in the header `x-page-query`. Next.js then never remembers a query that we have changed
  in the browser only. `useAddressQuery` replaces `useSearchParams`. The branch also fixes a lost step when an arrow key is pressed while the address catches up. The human reads
  the diff before the merge, as it touches the file with the redirect of visitors without a session.
- **How we work now:** an Opus agent writes the code in its own worktree (no push, no integration or e2e runs, no `.env`). Then my review, the review of
  DeepSeek v4.1 Flash (read-only, a trial) and the tests run at the same time. Everything is fixed in one go. No Sonnet.
- **Next step:** take `main` into the fix branch (this file: keep the one of `main`; `on=` of T10 has to go through `useAddressQuery` too). Turn the trial into real tests in
  `calendar.spec.ts` and delete it. The second symptom, a whole page load that loses changes not saved yet, showed on neither version in the trial: repeat
  `task-detail.spec.ts:83` 20 times or more. Then all e2e tests, STATUS, CI, and the human reads the diff of `src/proxy.ts`.
- **After that:** T11 (the human reads the change of `contracts/`), T13 (starts with a touch trial on the human's phone), T14 (the human wants it), T15.

### Moving to another computer
Everything in git is on GitHub. These are not, because the repository is public, and the human copies them by hand:
- `.env.local` (secrets). Copy the file, or fill in a new one from `.env.example`. The names in use: `DATABASE_URL`, `TEST_DATABASE_URL`, `BETTER_AUTH_SECRET`,
  `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- Claude Code's own notes and the human's global `~/.claude/CLAUDE.md`. Without the notes, this file and STATUS are enough to go on.
- The Ollama key for DeepSeek's reviews, which is in the credential manager of Windows only.

Then, on the new one: git with the human's name and e-mail, `gh auth login`, the Node of `.nvmrc`, `corepack enable`, `pnpm install`, `pnpm exec playwright install chromium`
(on Linux with `--with-deps`), `pnpm check`. The table above names branches; the worktrees are only on the old computer.

### What is good to know anywhere
- CI and local integration and e2e tests share the Neon `test` database: run them one after another. A new migration there can break the tests of other branches.
- A push cancels the running CI of its branch, unless the message of the last commit has `[skip ci]`.
- For e2e tests here, the app runs with `DATABASE_URL` set to the value of `TEST_DATABASE_URL`, `BETTER_AUTH_URL=http://localhost:3000` and `CI=1`, with two workers at most.
- DeepSeek reviews with `claude -p` against Ollama Cloud (`deepseek-v4.1-flash:1214`), read-only. It gets the diff and the list of files. Check each finding against the code.
  Making it a permanent reviewer needs the human's yes and a change of WORKFLOW.md and AGENTS.md.
- If `pnpm add` writes `minimumReleaseAgeExclude`, take that out and choose an older version.

### Commands on the Windows computer
- `cd /c/Users/ridz/Desktop/Projects/daybook` with a capital P: from `projects`, every Vitest suite fails with "failed to
  find the runner".
- `pnpm` is not on PATH here: use `corepack pnpm`. Run `lint`, `typecheck`, and `exec vitest run --project unit` and
  `--project integration` at the same time; it is faster than `check`.
- For e2e, run `corepack pnpm build` and `corepack pnpm start` first, then `corepack pnpm exec playwright test`: it uses the running
  server. Stop the server afterwards.
