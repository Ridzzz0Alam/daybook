# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-25, night. The human called it a day.
- **Task:** 005-T2, sync on the server. Branch `feat/005-t2-sync-server`, worktree `daybook-005`. The code is finished at `e502032`: both reviews done, CI green (run 51841563209).
- **Why paused:** it waits for the human's yes. They were shown migration 0007 and the six new rules of contract 0.8.0, and have not answered yet. **Do not merge before that.**
- **Next step, after the yes:** merge into `main` (this runs migration 0007 on the production database), look at the deployment, `/api/health` and the CI of `main`. Delete the remote
  branches of T2 and `docs/005-offline-sync`. Then 005-T3, the copy on the device.
- **Neon:** 0007 is on no Neon database yet. Until it is merged it can still be edited. Previews use Neon `dev`, which has to be migrated by hand before sync works there.
- **Also open:** the frame times of 003-T12 on a quiet laptop, and the calendar with Narrator (005-T6), both by the human. The trial branches `chore/004-t13-touch-trial` and
  `chore/005-t1-offline-trial`, and old worktrees, can go once the human agrees.
- **How we work now:** Claude Code writes the code. Then its own checks and the review of DeepSeek v4.1 Flash (read-only) run at the same time as the tests. Several tasks at once only
  until 2026-12-27 00:00 local.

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
