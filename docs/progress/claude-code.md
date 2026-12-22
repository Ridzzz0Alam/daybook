# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 (UTC)
- **Task:** 002-T8, sign-in on previews, from docs/specs/002-auth/tasks.md
- **Branch:** docs/002-t8-results (docs only; its preview is the one to test sign-in on)
- **Why paused:** waiting for the human to sign in with Google on production and on this branch's preview
- **Done:** Gemini Neon approved `1b74290` with no findings; the human approved the diff; merged to `main` as
  `5fef6d9`. Lint, typecheck and 211 tests passed on the merged result. The production deploy succeeded: health and
  landing return 200, and sign-in asks Google for production's own callback.
- **In progress:** nothing uncommitted.
- **Next step:**
  1. The human signs in on production, then on the preview. If production sign-in breaks, ask to approve a revert.
  2. Check read-only that the preview's user and session are in Neon `dev` and not in `main`; try a sign-in from a
     foreign host.
  3. Record the results in STATUS, tick T8 in tasks.md, reset this file to idle.
