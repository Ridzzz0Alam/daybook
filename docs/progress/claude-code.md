# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-25, noon
- **Task:** folders and guides, then 004-T11 (several agents at once are allowed by the human until 2026-12-27 00:00 local; after that one task at a time)

| Work | Branch, worktree under `Desktop/Projects` | State |
|---|---|---|
| Folders and guides | `chore/folders-and-guides` | Done. Waits for the human's review; do not merge without it |
| 004-T11 | `feat/004-t11-change-repeats`, on top of the folders | Started. Done: "every …" in the parser with shared cases (contracts 0.6.0), a typed repeat is saved with its task, "Keep as text" removes both. Not run yet: its integration tests. Left: the date picker (C9), the question for a changed date (C7), deleting (C8), e2e, both reviews |
| 003-T12 | none | Only the frame times by hand are left, when the human says that the laptop is free |

- **How we work now:** an Opus agent writes the code in its own worktree (no push, no integration or e2e runs, no `.env`). Then my review, the review of
  DeepSeek v4.1 Flash (read-only, a trial) and the tests run at the same time. Everything is fixed in one go. No Sonnet.
- **Next step:** the human's review of the folders and guides.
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
