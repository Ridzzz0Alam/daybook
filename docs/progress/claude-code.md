# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 002-T8, sign-in on previews, from docs/specs/002-auth/tasks.md
- **Branch:** feat/002-t8-preview-sign-in (pushed; code is complete at 4568627, later commits only change docs)
- **Why paused:** waiting for Gemini Neon's review and the human's approval of the diff; the human is opening a new
  session
- **Done:** code, tests, docs and self-check; CI passed on 7ca8332. Details are in the T8 entry in docs/STATUS.md.
- **In progress:** nothing uncommitted.
- **Decided by the human (2026-12-22):** the plan is approved; keep the preview host pattern on production; test the
  real preview sign-in after the merge. The merge itself is **not** approved yet.
- **Next step:**
  1. The human pastes Gemini Neon's review. Apply it, one commit per suggestion (docs/WORKFLOW.md, rule 3).
  2. The human reads the diff and says whether to merge (rule 4). Do not merge before both are done. Then merge with
     the commands in rule 6.
  3. After the merge, watch the production deploy. The human signs in with Google on production and on a new preview.
     If production sign-in breaks, ask the human to approve a revert.
  4. Check that the preview's user and session are in Neon `dev` and not in `main` (read-only), and try a real sign-in
     from a foreign host.
  5. On a small `docs/` branch: record the results in STATUS, tick T8 in tasks.md, reset this file to idle.
