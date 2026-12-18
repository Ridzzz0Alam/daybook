# Agent progress checkpoints

Where each agent saves **work in progress**, so a task can resume after the human stops a session, the agent
runs out of context, or a different session picks it up.

| File | Agent |
|---|---|
| [claude-code.md](claude-code.md) | Claude Code (tech lead, main reviewer) |
| [gemini-neon.md](gemini-neon.md) | Gemini Neon (UI/UX designer, second reviewer; no code) |
| [deepseek.md](deepseek.md) | DeepSeek v4.1 Flash 1214 (mid dev) |

One file per agent, so two agents working at once never edit the same file.

## How this differs from STATUS.md

| | `docs/progress/<agent>.md` | `docs/STATUS.md` |
|---|---|---|
| When | during a task, many times | once, when a session or task ends |
| Holds | the exact next step and the state of half-done work | what was finished, decisions, problems |
| Lives | on the task branch, committed with the work | on `main`, through the task's PR |
| Shape | overwritten each time (only the latest checkpoint matters) | append-only log |

## Rules

1. **Start of every session:** read your own file. If it shows an active checkpoint, check out its branch and
   resume from "Next step". Tell the human you are resuming, and from where.
2. **Write a checkpoint** (overwrite the "Current checkpoint" section) and commit it on the task branch:
   - after each meaningful step (failing test written, test passing, a sub-step of the task done),
   - before anything long or risky (a large refactor, a migration, a long install),
   - immediately when the human says **"checkpoint"** or **"stop"**,
   - as soon as you notice your context is getting long (summaries appear, earlier details fade, or your
     tool warns you). Do not wait until it is full; a checkpoint written late is often wrong.
3. **Commit it with the work:** `git add -A && git commit -m "chore(progress): checkpoint <task id>"`, then
   push the branch. Uncommitted work on disk is fine to note, but say so explicitly.
4. **Write it for a stranger.** The next reader may be you with no memory, or another agent. No "as discussed";
   give file paths, commands, exact errors, and the reason behind half-made decisions.
5. **Never write secrets** (connection strings, tokens, DSN values) here. Name the variable instead.
6. **When the task is done:** reset your file to the idle state below in the task's last commit, and move
   anything lasting (decisions, problems) into the STATUS.md handoff or DEVLOG.

## Template

Copy this into your file's "Current checkpoint" section and fill it in.

```markdown
## Current checkpoint

- **Updated:** YYYY-MM-DD HH:MM (UTC)
- **Task:** 001-T3, <title>, from docs/specs/001-project-setup/tasks.md
- **Branch:** feat/001-t3-test-tooling (last commit: <short sha>, pushed: yes/no)
- **Why paused:** human stopped / context getting full / end of step / waiting for review

### Done so far
- <step>: <result, with file paths>

### In progress
- <what was half-done, what state the files are in, uncommitted changes if any>

### Next step
1. <the exact next action, a command or a file edit, specific enough to do without thinking>
2. <then this>

### Open questions / blockers
- <question for the tech lead or human, or "none">

### Commands to get back to a working state
- `git switch <branch> && pnpm install`
- <how to verify where things stand, e.g. `pnpm test`>
```

## Idle state

```markdown
## Current checkpoint

Idle: no task in progress. Last task: <id>, merged in PR #<n>.
```
