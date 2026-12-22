# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** drafting spec 003 (core tasks, Phase 2), docs/specs/003-core-tasks/
- **Branch:** docs/003-core-tasks-spec (starts from docs/002-close, so merge that one first)
- **Why paused:** the human must answer open questions Q1 to Q7 in spec.md
- **Done:** spec.md drafted, status draft.
- **In progress:** nothing uncommitted.
- **Next step:**
  1. Put the answers into spec.md, and ask the human to approve it.
  2. Write plan.md and tasks.md. The plan confirms the transaction driver and measures its latency (ADR 0007), and
     needs ADRs for ordering and search. Gemini Neon writes ui.md (app shell, list, board, task detail, trash, tokens).
  3. The human approves the plan before any code.
