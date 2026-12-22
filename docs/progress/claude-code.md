# Progress: Claude Code (tech lead, senior developer, first reviewer)

Rules and template: [README.md](README.md). Read this file at the start of every session. Checkpoint your own tasks here; a review in progress goes in its STATUS.md review note on the branch instead (rule 6).

## Current checkpoint

- **Updated:** 2026-12-22 10:40 (UTC)
- **Task:** 002-T4, tenant-isolation helper and signed-in test fixtures, from docs/specs/002-auth/tasks.md
- **Branch:** feat/002-t4-tenancy-helper (last commit: this checkpoint, pushed: yes)
- **Why paused:** end of step

### Done so far
- Test auth instance and users: `src/test/auth.ts`.
- `describeIsolation`, `checkIsolation`, `findMissingCases`: `src/test/tenancy.ts`, with unit tests
  (`tenancy.test.ts`) and integration tests on sample services (`tenancy.integration.test.ts`). All pass.

### In progress
- none

### Next step
1. Playwright fixture `e2e/fixtures/auth.ts`, `.env.local` loading in `playwright.config.ts`, and
   `e2e/auth-fixture.spec.ts` (plan: ~/.claude/plans/curried-wobbling-gadget-*.md, section 4).
2. CI e2e env (section 5), docs, DEVLOG, STATUS handoff.

### Open questions / blockers
- none

### Commands to get back to a working state
- `git switch feat/002-t4-tenancy-helper && corepack pnpm install`
- `corepack pnpm exec vitest run src/test`
