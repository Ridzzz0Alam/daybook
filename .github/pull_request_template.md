## What

Task: `docs/specs/NNN-name/tasks.md` → TN

## Why

## How it was tested

- [ ] `pnpm check` passes
- [ ] New tests cover each acceptance criterion

## Checklist

- [ ] Every new query is scoped by `userId`
- [ ] No secrets, no new dependency without a reason below
- [ ] ARCHITECTURE.md / ADR / `.env.example` updated if needed
- [ ] `docs/STATUS.md` handoff entry added

## Written by / reviewed by

Owner (agent/model): 
First review and fixes: Claude Code (a self-check if Claude Code is the owner)
Second review: Gemini Neon (always)
Human reads the diff: yes / no. Yes when Claude Code is the owner and the PR touches schema, auth, secrets,
sync, jobs, webhooks or `contracts/`. See `docs/WORKFLOW.md`, "Review rules".
