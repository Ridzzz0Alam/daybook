# Multi-agent workflow

How this project is built with several AI agents (Claude, Gemini, DeepSeek, GLM and others) without losing
context between them. The approach is **spec-driven development**: a written spec, not the chat history, is the
source of truth, so any agent can pick up where another left off.

## Where each tool reads its instructions

| Tool | Reads | Setup in this repo |
|---|---|---|
| Claude Code | `CLAUDE.md` (which imports `AGENTS.md`) | done |
| Gemini CLI | `GEMINI.md` by default | `.gemini/settings.json` makes it load `AGENTS.md` |
| Codex, Cursor, Copilot, Jules, Zed, Windsurf, Aider, OpenCode, Cline, Roo and similar | `AGENTS.md` natively or via a setting | check each tool's docs once; point it at `AGENTS.md` |
| Any model in a plain chat UI | nothing automatically | paste the **session start prompt** below |

Browser and dashboard tasks (marked **[browser]** in task lists) go to **Claude Code with the Claude in Chrome
extension** (`claude --chrome`), following `docs/runbooks/`. Other agents skip them.

Rule: shared rules go in `AGENTS.md` only. Tool-specific files contain only tool-specific notes. Duplicated
rules drift and confuse agents.

## The loop

```
Specify → Plan → Tasks → Implement → Review → Record
```

1. **Specify** (human + tech lead). Copy `docs/specs/_template/` to `docs/specs/NNN-name/` and write
   `spec.md`: the problem, user stories, acceptance criteria, out of scope. No technology choices yet.
2. **Plan** (tech lead; senior dev may be asked for a second opinion on risky designs). Write `plan.md`: approach,
   affected modules, data and API changes, risks, test strategy. New trade-offs become an ADR.
   **The human reviews the plan before any code.**
3. **Tasks** (tech lead). Split the plan into `tasks.md`: small, ordered tasks, each finishable in one session,
   each with acceptance criteria, the test that proves it, an **Owner** and **Reviewers** (see "Team and roles").
4. **Implement** (the task's owner, one task per session). Branch, write the failing test, implement, run `pnpm check`.
5. **Review** (main reviewer, plus the second reviewer when the review rules require it, then the human). Review
   the diff against the task's acceptance criteria, AGENTS.md rules and the ADRs. Cross-model review catches
   blind spots that self-review misses.
6. **Record** (the owner). Update `docs/STATUS.md`, tick the task in `tasks.md`, add to `docs/DEVLOG.md` if a
   real decision or problem came up. The human merges.

Never skip from spec straight to code.

## Team and roles

| Role | Agent | Does | Does not |
|---|---|---|---|
| Owner | the human | approves specs and plans, merges to `main`, signs in, handles secrets and money, breaks ties | |
| Senior tech lead + **main reviewer** | Claude Code (Opus) | writes specs, plans, ADRs and `tasks.md`; assigns every task; does all **[browser]** tasks; reviews every PR; keeps `STATUS.md`, `ARCHITECTURE.md` and `AGENTS.md` current; unblocks the devs | merge; review its own code |
| Senior developer + **part-time second reviewer** | Gemini Neon (the model, not the Neon database) | implements the hard, open-ended tasks; sets the first pattern in each new module; second review of high-risk PRs and of everything the tech lead wrote | write specs or ADRs alone (it proposes, the tech lead records) |
| Mid developer | DeepSeek v4.1 Flash 1214 | implements tightly specified tasks that follow an existing pattern: CRUD, UI views, route handlers, tests from given cases, docs | design decisions, schema design, auth, sync or merge logic |

### Assigning tasks

The tech lead writes an **Owner** and **Reviewers** line on every task in `tasks.md`. Rule of thumb:

| Task looks like | Owner |
|---|---|
| Dashboards, cloud setup ([browser]) | Claude Code |
| New module's first slice, schema and migrations, auth, sync, merge rules, HLC, job pipeline, rate limiting, webhooks signing, CI and tooling setup, performance work | Gemini Neon |
| A second or later slice that copies an existing pattern; CRUD endpoints; UI views and components; tests from cases the tech lead listed; README and doc updates | DeepSeek |
| Test **cases** for tricky logic (dates, recurrence, sync) | Claude Code writes the cases; the owner implements them |

If DeepSeek fails a task twice, the task is under-specified: the tech lead rewrites it or splits it, or reassigns
it to Gemini. It is never retried a third time unchanged.

### Review rules

1. **Nobody reviews their own code.** The reviewer always comes from a different model family than the author.
2. **Main review (every PR):** Claude Code, using the Review prompt below. Exception: when Claude Code wrote the
   change, Gemini Neon is the reviewer instead.
3. **Second review (Gemini Neon, part time), required when the PR:**
   - changes the database schema or adds a migration,
   - touches auth, sessions, tokens, secrets or permissions (`userId` scoping),
   - touches sync, merge rules, HLC, the job/reminder pipeline or webhooks,
   - changes anything in `contracts/`,
   - was written by Claude Code (then Gemini is the only agent reviewer).

   Otherwise optional: the main reviewer may ask for it when unsure.
4. When Gemini Neon authored a high-risk PR, there is no third model: Claude Code reviews it and the human
   reads the diff before merging.
5. Reviewers report findings; the author fixes them. Reviewers do not push commits to the author's branch.
6. Disagreement between reviewers, or between reviewer and author: the tech lead decides and notes why in the
   PR; if it is a design trade-off, it becomes an ADR or DEVLOG entry. The human can overrule.
7. The human merges after the required reviews pass. Before merging, check the PR number matches the one
   the reviewer approved.
8. **CodeRabbit** (GitHub app) posts automated reviews on PRs. It is advisory: it never replaces the main or
   second review. The main reviewer reads its comments and decides which to act on; the author applies them
   by hand. Never use GitHub's "Commit suggestion" button on its comments (see AGENTS.md, Git).

### Questions and blockers

Devs do not message each other. A dev who is blocked writes the question under "Blocked on" in `STATUS.md`
and stops; the tech lead answers it there, updating the spec or task if the answer changes them.

## Handoff between agents

`docs/STATUS.md` is the baton. Every session ends by adding a handoff entry; every session starts by reading it.
Because state lives in the repo, you can switch models mid-phase without losing context.

**Mid-task progress** goes in `docs/progress/<agent>.md`, one file per agent, committed on the task branch.
It holds the exact next step, so work survives a stopped session or a full context window. STATUS.md records
what finished; the progress file records where to pick up. Rules: `docs/progress/README.md`.

## Prompts

### Session start (paste into any agent)

```
You are <your agent name> on the Daybook repo in your working directory. Your role is in docs/WORKFLOW.md
under "Team and roles". Before doing anything:
1. Read AGENTS.md and follow it.
2. Read docs/STATUS.md and identify the active task. Then read your own file in docs/progress/; if it has
   an active checkpoint, say so and plan to resume from its "Next step" instead of starting over.
3. Read the active spec folder (spec.md, plan.md, tasks.md) and the ARCHITECTURE.md sections it touches.
Then summarise in 5 lines: the task, its acceptance criteria, the files you expect to change, and any
question you need answered. Wait for my go-ahead before editing.
```

### Implement

```
Implement task <ID> from docs/specs/<NNN>/tasks.md only.
Write the failing test first, then the code. Run pnpm check. Do not touch anything outside the task;
list other issues you notice in your handoff instead.
```

### Review (main reviewer: Claude Code; second reviewer: Gemini Neon)

```
You are the <main | second> reviewer. Review the diff on branch <branch> against task <ID> in
docs/specs/<NNN>/tasks.md, AGENTS.md and docs/adr/.
Report, most serious first: bugs, missing tests for acceptance criteria, rule violations, security issues
(especially missing userId scoping), and unclear code. Do not rewrite the code; list findings with file and line.
End with one verdict: approve, approve with nits, or changes requested.
```

The second reviewer gets the same prompt and does not read the main review first, so the two opinions stay
independent.

### Checkpoint (paste when you want to stop, or when the agent's context is getting full)

```
Checkpoint now. Overwrite the "Current checkpoint" section of your file in docs/progress/ using the template
in docs/progress/README.md: what is done, what is half-done, the exact next step, open questions, and the
commands to get back to a working state. No secrets. Commit it on the task branch as
"chore(progress): checkpoint <task id>", push, and tell me the commit hash. Then stop.
```

### Resume (paste into a fresh session to continue a paused task)

```
You are <your agent name> on the Daybook repo. Read AGENTS.md, then your file in docs/progress/.
Check out the branch it names, run its "Commands to get back to a working state", and tell me in 5 lines
where the task stands and what you will do next. Wait for my go-ahead before editing.
```

### Session end

```
Finish the session: run pnpm check, update docs/STATUS.md with a handoff entry using its template,
tick completed items in tasks.md, and add a DEVLOG entry if you made a decision with trade-offs.
Show me the summary.
```

## Guardrails

- Agents never merge to `main`, delete data, change production env vars, or spend money. The human does.
- Keep `AGENTS.md` and `CLAUDE.md` short. If an agent keeps making the same mistake, add one line to
  AGENTS.md; if a rule is never needed, delete it.
- Give agents current docs (Context7 MCP or official docs) instead of trusting their memory of library APIs.
