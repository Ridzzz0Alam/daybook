# Multi-agent workflow

How this project is built with several AI agents (Claude, Gemini, DeepSeek, GLM and others) without losing
context between them. The approach is **spec-driven development**: a written spec, not the chat history, is the
source of truth, so any agent can pick up where another left off.

## Where each tool reads its instructions

| Tool | Reads | Setup in this repo |
|---|---|---|
| Claude Code | `CLAUDE.md` (which imports `AGENTS.md`) | done |
| Gemini CLI | `GEMINI.md` by default | `.gemini/settings.json` makes it load `AGENTS.md` and limits it to reading, read-only `git`/`gh` commands and confirmed writes (for `ui.md` docs) |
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
2. **Plan** (tech lead; Gemini Neon may be asked for a second opinion on risky designs, and writes the UI
   design for any spec with screens). Write `plan.md`: approach,
   affected modules, data and API changes, risks, test strategy. New trade-offs become an ADR.
   **The human reviews the plan before any code.**
3. **Tasks** (tech lead). Split the plan into `tasks.md`: five or six ordered tasks for a phase, each a part that the human can try
   or that others build on, not a step of one. Each finishable in one session, each with acceptance criteria, the test that proves it, an **Owner** and **Reviewers** (see "Team and roles").
4. **Implement** (the task's owner, one task per session). Branch, write the failing test, implement, run `pnpm check`.
5. **Review** (Claude Code checks and fixes every branch; a high-risk one also gets a second review and the
   human's yes; then Claude Code merges it into `main`; see "Review rules").
   Review the branch's diff against its base (`git diff origin/main...origin/<branch>`; for a stacked branch see "Pushing, stacking
   and the daily merge") against the task's
   acceptance criteria, AGENTS.md rules and the ADRs. Cross-model review catches blind spots that self-review
   misses. This repo uses no pull requests.
6. **Record** (the owner). Update `docs/STATUS.md`, tick the task in `tasks.md`, add to `docs/DEVLOG.md` if a
   real decision or problem came up. Claude Code merges (review rule 6).

Never skip from spec straight to code.

## Team and roles

| Role | Agent | Does | Does not |
|---|---|---|---|
| Owner | the human | approves specs and plans, reads the diff of high-risk branches, signs in, handles secrets and money, breaks ties | |
| Senior tech lead + senior developer + **first reviewer** | Claude Code (Opus) | writes specs, plans, ADRs and `tasks.md`; assigns every task; implements every coding task; does all **[browser]** tasks; reviews every task first and fixes what it finds; merges task branches into `main` once review rule 6 is met; keeps `STATUS.md`, `ARCHITECTURE.md` and `AGENTS.md` current | merge without meeting review rule 6; count a check of its own code as a review |
| UI/UX designer + **second reviewer** | Gemini Neon (the model, not the Neon database) | writes the UI design for each spec with screens (`docs/specs/NNN-*/ui.md`: screens, layout, components, states, copy, accessibility); reviews every task after Claude Code's fixes and suggests changes | write or edit code, config, tests or migrations; push commits; write specs or ADRs alone (it proposes, the tech lead records) |

### Assigning tasks

The tech lead writes an **Owner** and **Reviewers** line on every task in `tasks.md`. Rule of thumb:

| Task looks like | Owner |
|---|---|
| Dashboards, cloud setup ([browser]) | Claude Code |
| All code, tests, migrations, CI and tooling; README and doc updates | Claude Code |
| UI design for a spec: screens, flows, states, design tokens (a doc, not code) | Gemini Neon |
| Test **cases** for tricky logic (dates, recurrence, sync) | Claude Code writes the cases first, then the code |

If a task fails twice, it is under-specified: the tech lead rewrites it or splits it. It is never retried a third
time unchanged.

### Review rules

How much a branch is checked depends on what can go wrong. A branch is **high-risk** if it changes anything in rule 4. All others are ordinary.

| | Ordinary | High-risk |
|---|---|---|
| All tests in CI | yes | yes |
| Claude Code's own check (rule 1) | yes | yes |
| Second review (rule 2) | once, when all tasks of the phase are done | before the merge |
| The human's yes before the merge (rule 4) | no | yes |
| Entry in `STATUS.md` | five lines at most | what the human has to know |

The human tries out a phase at its end, with one list of what to try, or earlier if they like. What they find is fixed before the next phase.
If in doubt, a branch is high-risk.

1. **First review and fix (Claude Code).** Claude Code reviews the task branch with the First review prompt
   below and **pushes the fixes itself** to it, one commit per fix or group of related fixes, each message
   naming the finding. It writes a short review note as a handoff entry in `docs/STATUS.md` on the branch
   (findings, what it fixed, what it left and why).
   When Claude Code wrote the task, this pass is a self-check: useful, but it does not count as a review. Claude Code
   now writes all code, so this is the normal case and Gemini Neon's review is the only independent one.
2. **Second review** (by the second reviewer in "Team and roles", or by one the human has put on trial). For a high-risk branch, and at the end of a phase for everything in it. It reviews the whole branch, with Claude Code's fixes, using the
   Second review prompt below. It reports findings and suggested changes; it does not push commits or edit
   files. For a task Claude Code wrote, this is the only independent review.
3. **Apply (Claude Code).** Claude Code applies each suggestion it agrees with as its own commit, and answers
   the rest with a one-line reason in the STATUS.md entry. If a suggestion changes behaviour or design, the
   human decides.
4. **Human reads the diff** and says it may merge when Claude Code wrote a high-risk branch: one that changes the
   database schema or adds a migration; touches auth, sessions, tokens, secrets or permissions (`userId`
   scoping); adds or changes a query on user data; touches sync, merge rules, HLC, the job/reminder pipeline or webhooks;
   changes `contracts/`; deletes data or costs money; or changes the process and permission rules in `AGENTS.md` or
   `docs/WORKFLOW.md`. For a new query that only reads and has a case in the two-user isolation test, the phase's review is enough.
5. Disagreement between Claude Code and Gemini Neon: the human decides. If it is a design trade-off, it becomes
   an ADR or DEVLOG entry.
6. **Merge (Claude Code).** Claude Code merges the branch into `main` once all of these hold: the passes that the
   branch needs are done and rule 3 is applied; CI passed on the branch with the newest `main` in it; no question is waiting
   for the human (rules 3 and 5); for a rule 4 branch, the human has said it may merge. Check that the branch head is
   the commit that was checked, apart from `docs/`. After the merge, look at production's `/api/health`; if it fails, revert the merge. A fix pushed after the second review needs a new second review unless it only
   applies that review's own suggestions. Commands:
   ```
   git fetch origin && git switch main && git pull --ff-only
   git merge --no-ff origin/<branch> -m "merge: <branch> (<task id>)"
   git push origin main && git push origin --delete <branch>
   ```
   On a conflict, resolve it on `main`, keeping both sides' STATUS.md entries in date order, and run
   `pnpm check` again before pushing.

### Pushing, stacking and the daily merge

The human is asked once a day, not after every step. The checks of a finished task stay the same.

1. **Commit often, push seldom.** Run the tests of the part you change while you work. Push at natural stopping points as a backup.
2. **`[skip ci]` is only for unfinished work:** the last commit of a backup push, such as a checkpoint, has it in its message. A finished
   task always gets a full CI run on its last code commit. `.github/workflows/ci.yml` is never weakened to save time.
3. **Once per finished task:** the second review if the task needs one, its fixes, and full CI.
4. **Stacking.** Task n+1 may start on top of the branch of task n only after task n has passed its second review, its fixes are applied, and
   its full CI is green. It need not be merged yet. This is still one task at a time: task n is finished and only waits for the human.
5. **The base is written down.** `STATUS.md` names the base branch of every stacked branch. All its reviews read
   `git diff origin/<base>...origin/<branch>`, so that nobody reviews task n twice. If task n changes afterwards, merge its branch into
   the stacked one and run CI again. Do not rebase.
6. **At most two high-risk tasks are unmerged at any time,** counting the one in progress. At two, nothing new that is high-risk starts until one is merged.
7. **Once a day** the human gets one list: what is ready, what needs a yes, every open question. Then Claude Code merges what may be merged
   under rule 6 of the review rules, the base first. Each task is a merge of its own, so that one can be reverted alone.
8. **Migrations go live one at a time:** wait for the deployment and check `/api/health` before the next merge.

### Questions and blockers

Agents do not message each other. An agent that is blocked writes the question under "Blocked on" in `STATUS.md`
and stops; the tech lead or the human answers it there, updating the spec or task if the answer changes them.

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
2. Read docs/STATUS.md and identify the active task. If a branch for that task exists
   (git fetch origin && git branch -a --list '*<task id>*'), read your docs/progress/ file on that branch
   (git show origin/<branch>:docs/progress/<agent>.md); if it has an active checkpoint, say so and plan to
   resume from its "Next step" instead of starting over.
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

### First review and fix (Claude Code)

```
Review branch <branch> (git fetch origin && git diff origin/<base>...origin/<branch>; <base> is main unless
STATUS.md names another) against task <ID> in
docs/specs/<NNN>/tasks.md, AGENTS.md and docs/adr/. List findings most serious first: bugs, missing tests for
acceptance criteria, rule violations, security issues (especially missing userId scoping), unclear code.
Then fix them on the branch, one commit per fix, run pnpm check, and add a review note as a handoff entry in
docs/STATUS.md on the branch: findings, what you fixed, what you left and why. Commit and push.
```

### Second review (Gemini Neon)

```
You are Gemini Neon, the UI/UX designer and second reviewer on the Daybook repo in your working directory.
You do not write or edit code, config, tests or docs, and you do not commit, push or post on GitHub.
Read AGENTS.md, docs/WORKFLOW.md ("Review rules") and docs/STATUS.md first.

Review branch <branch> for task <ID> in docs/specs/<NNN>/tasks.md. Claude Code has already
reviewed it and pushed fixes; its review note is the newest handoff entry in docs/STATUS.md on the branch.
Use read-only commands only (<base> is main, unless docs/STATUS.md names another for a stacked branch):
  git fetch origin
  git log --oneline origin/<base>..origin/<branch>
  git diff origin/<base>...origin/<branch>
  git show origin/<branch>:docs/STATUS.md
Check the whole diff, and Claude Code's fix commits in particular, against the task's acceptance criteria,
AGENTS.md, docs/ARCHITECTURE.md and docs/adr/ (and the spec's ui.md for UI work).
Report, most serious first, each with file:line, why it matters, and the change you suggest:
  1. bugs, including any a fix introduced or left half-done
  2. acceptance criteria not met or not covered by a test
  3. AGENTS.md rule violations and security issues (secrets, missing userId scoping, unvalidated input)
  4. UI and accessibility issues, if the task has UI
  5. nits (label them as nits)
  6. commit messages that are unclear or not Conventional Commits
Say which of Claude Code's findings you disagree with, if any. Do not rewrite the code.
End with one verdict: approve, approve with nits, or changes requested.
```

Claude Code may start this review itself with Antigravity's command-line tool (`agy -p`), signed in as the human, or the human pastes the
prompt and brings back the reply. Either way Claude Code applies it (review rule 3) and merges the branch once review rule 6 is met.
When Claude Code starts it:

- The model is Gemini 4 Neon at medium effort (`--model gemini-4-neon-medium`).
- The session can only read: its settings deny writing files, running commands and reading `.env.local`. The log and the diff are given as files.
- The prompt is the one above. Claude Code adds nothing that argues for its own code.
- The human gets the verdict and every finding, also those that Claude Code disagrees with. "Changes requested" means no merge: after the
  fixes, Gemini Neon looks again.
- The human's own steps stay: rule 4, and approving designs. Gemini Neon can write parts of a `ui.md` in the same way. Claude Code
  saves the text, reviews it, and says what it changed.

### Checkpoint (paste when you want to stop, or when the agent's context is getting full)

```
Checkpoint now. Overwrite the "Current checkpoint" section of your file in docs/progress/ using the template
in docs/progress/README.md: what is done, what is half-done, the exact next step, open questions, and the
commands to get back to a working state. No secrets. Commit it on the task branch as
"chore(progress): checkpoint <task id>", push, and tell me the commit hash. Then stop.
```

### Resume (paste into a fresh session to continue a paused task)

```
You are <your agent name> on the Daybook repo. Read AGENTS.md. Run git fetch origin, check out branch
<branch>, then read your file in docs/progress/ on it, run its "Commands to get back to a working state", and tell me in 5 lines
where the task stands and what you will do next. Wait for my go-ahead before editing.
```

### Session end

```
Finish the session: run pnpm check, update docs/STATUS.md with a handoff entry using its template,
tick completed items in tasks.md, reset your docs/progress/ file to idle if the task is done, and add a
DEVLOG entry if you made a decision with trade-offs.
Show me the summary.
```

## Guardrails

- Only Claude Code pushes to `main`, and only merges of reviewed branches under review rule 6; no agent
  commits work on `main` itself, and other agents never merge. No agent deletes data, changes production env
  vars, or spends money. The human does those.
- Keep `AGENTS.md` and `CLAUDE.md` short. If an agent keeps making the same mistake, add one line to
  AGENTS.md; if a rule is never needed, delete it.
- Give agents current docs (Context7 MCP or official docs) instead of trusting their memory of library APIs.
