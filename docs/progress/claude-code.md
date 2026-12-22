# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** spec 003 (core tasks, Phase 2), docs/specs/003-core-tasks/. Planning only; no code yet.
- **Branch:** docs/003-core-tasks-spec (pushed; Gemini Neon reviewed it; the three commits after 60ef008 apply that review)
- **Why paused:** waiting for the human to confirm approval of the spec, plan, tasks and ADRs 0009 to 0012. The approval
  line in their message was left as a blank template; approving words appeared only inside the pasted review.

### Done so far
- Spec 002 is closed and Phase 1 is done, all on `main` (`ab87bb1`).
- spec.md: the human answered Q1 to Q7 with "all recommended". Three things changed after those answers and were pointed
  out to the human: a search matching most tasks may scan the table; paging covers changes in the same tab; trash rules
  for items deleted separately.
- plan.md, tasks.md (T0 to T12) and ADRs 0009 to 0012 are written; status draft / proposed.

- Gemini Neon's review: approve, with three nits, all applied to plan.md and tasks.md: separately deleted tasks survive
  deleting their list for good; `user_id` first in the subtask index; an index on `(user_id, deletion_id)`.

### In progress
- Nothing uncommitted.

### Next step
1. Get the human's confirmation of the approval, and a yes or no on the DeepSeek docs.
2. (Done) Apply the review.
3. After approval: spec.md to "approved", plan.md to "approved by human", the four ADRs to "accepted" (0009 keeps its
   condition: T1's measurements settle the driver). In STATUS, set the active spec and tasks, and add a handoff entry.
   Reset this file to idle. Merge with the commands in WORKFLOW rule 6.
4. Then start T1 on `feat/003-t1-transactions`. Gemini Neon starts T0 (ui.md).

### Open questions / blockers
- Offered to the human, not answered: update AGENTS.md, WORKFLOW.md and PLAN.md, which still list DeepSeek as a
  developer. The human decided on 2026-12-22 that Claude Code takes all coding tasks. Do not edit them without a yes.
- One moderate Dependabot alert on `main`, not looked into: https://github.com/Ridzzz0Alam/daybook/security/dependabot/1

### Commands to get back to a working state
- `git fetch origin && git switch docs/003-core-tasks-spec && git pull --ff-only && corepack pnpm install`
- Read the change: `git diff origin/main...origin/docs/003-core-tasks-spec`
- `pnpm` is not on PATH on this machine: use `corepack pnpm <script>`, and run lint, typecheck and test separately
  instead of `pnpm check`.
