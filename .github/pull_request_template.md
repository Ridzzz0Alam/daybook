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
Main reviewer: Claude Code (Gemini Neon if Claude Code is the owner)
Second reviewer (Gemini Neon): required / not required. Required for schema, auth, secrets, sync, jobs,
webhooks, `contracts/`, or when Claude Code is the owner. See `docs/WORKFLOW.md`, "Review rules". 
