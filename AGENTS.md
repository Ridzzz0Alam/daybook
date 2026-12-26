# AGENTS.md

Instructions for every AI coding agent working in this repo (Claude, Gemini, DeepSeek, GLM, Codex, Cursor, Copilot and others).
This file is the single source of truth. Tool-specific files (CLAUDE.md, .gemini/settings.json) only point here.

## Project

**Daybook** is a personal task manager with TickTick-level features: lists, tags, Kanban,
calendar, repeating tasks, reminders, Pomodoro, habits, and integrations (Slack, email, MCP, Gmail, Outlook).
It is also a portfolio project, so every non-trivial design decision must be explainable in an interview.

- Do not use the TickTick name, logo, icons, copy or screenshots anywhere in code, UI or docs.
- Single-owner app; design for multi-user correctness (every row is scoped to a user) without building for scale.

## Team

| Agent | Role |
|---|---|
| Claude Code | senior tech lead and senior developer: writes all code, checks and fixes every branch, merges into `main`, all [browser] tasks |
| Gemini Neon | UI/UX designer and second reviewer of high-risk branches and of each finished phase; **writes no code** |

Work only on tasks whose **Owner** is you. Gemini Neon never edits code or config files; it writes UI design
docs and review findings only. A self-check of your own code never counts as a review. Full roles, assignment
and review rules: `docs/WORKFLOW.md`, "Team and roles".

## Read before you work

1. `docs/STATUS.md`: current state, the active task, and the last agent's handoff notes. **Always read first.**
   Then your own file in `docs/progress/`: if it holds an active checkpoint, resume from it.
2. The active spec in `docs/specs/NNN-*/` (`spec.md`, `plan.md`, `tasks.md`).
3. `docs/ARCHITECTURE.md` for the module you are touching.
4. Relevant decisions in `docs/adr/`. Do not contradict an accepted ADR; propose a new one instead.

`docs/PLAN.md` is the roadmap and `docs/WORKFLOW.md` explains the multi-agent process. Read them when planning, not for every task.

## Stack

- Next.js (App Router) + React + TypeScript (strict) + Tailwind CSS, deployed on Vercel (Hobby).
- PostgreSQL on Neon, accessed through Drizzle ORM; migrations with drizzle-kit.
- Better Auth with Google sign-in (Drizzle adapter, provider `pg`).
- Cloudflare R2 (files), Resend (email), Web Push (notifications), Cloudflare Workers cron (scheduler tick).
- Better Stack (errors via the Sentry SDK, logs, uptime), GitHub Actions (CI).
- Package manager: **pnpm**. Node: the LTS pinned in `.nvmrc`.

Library APIs change fast. Before writing code against a library, check its current docs (Context7 MCP or the official docs).
Never invent an API from memory. If you could not check, say so in your summary.
For Next.js, the docs matching the installed version ship in `node_modules/next/dist/docs/`.

## Commands

```bash
pnpm install          # install
pnpm dev              # local dev server
pnpm lint             # ESLint
pnpm typecheck        # tsc --noEmit
pnpm test             # unit + integration tests (Vitest)
pnpm test:e2e         # end-to-end tests (Playwright)
pnpm db:generate      # generate a migration from schema changes
pnpm db:migrate       # apply migrations
pnpm check            # lint + typecheck + test; must pass before you finish
```

If a command above does not exist yet, the setup spec has not added it. Do not invent alternatives silently.

## Repository layout

```
src/
  app/                 # Next.js routes (UI and route handlers only, no business logic)
  modules/<name>/      # one folder per domain module: tasks, lists, tags, recurrence,
                       #   reminders, focus, habits, sync, auth, settings, api, integrations
    domain/            # pure TypeScript: types, rules, no I/O
    service/           # use cases; the only layer that talks to the db or other modules
    db/                # Drizzle schema + queries for this module
    *.test.ts
  lib/                 # shared infrastructure (db client, logger, env, errors)
docs/                  # plans, architecture, ADRs, specs, status
contracts/             # API spec, sync protocol, native auth, shared test vectors (used by all Daybook apps)
```

Some folders have their own `AGENTS.md`: what is where, and the traps. Read it before you change something there, and correct it in the same
change if it is no longer true. The `CLAUDE.md` beside it only points to it. At most 30 lines, and nothing that the file names already say.

Modules talk to each other only through their `service/` exports. No module imports another module's `db/`.
One exception: a module's `db/schema.ts` may import another module's table objects, only to declare a foreign
key with `.references()`, never to query them (ADR 0008).

## Rules

- **One task at a time.** Work only on the task marked active in `docs/STATUS.md`. If you find other problems, list them in your handoff; do not fix them unasked.
- **Spec before code.** If a change is not covered by a spec or task, stop and ask the human.
- **Tests with every change.** Domain logic gets unit tests; anything touching the db gets an integration test. Write the failing test first when fixing a bug.
- **Every query is scoped by `userId`.** No exceptions; there is a test helper that checks this.
- **Times:** store instants as `timestamptz` in UTC; store the user's IANA time zone separately. Never use the server's local time.
- **IDs:** UUIDv7 generated on the client or server, never sequential ids in public APIs.
- **Schema changes** go through a drizzle-kit migration. Never edit an applied migration.
- **Secrets** live in `.env.local` (not committed) and in Vercel env vars. Never print, log or commit them. Update `.env.example` when you add a variable.
- **Dependencies:** do not add one without saying why in your summary; prefer the platform and existing deps.
- **No dead code, no commented-out code, no TODOs without a linked task.**
- Keep files small; split anything over ~300 lines.
- **Contracts:** any change to an API endpoint, sync message, auth flow or merge rule must update `contracts/`,
  add a `contracts/CHANGELOG.md` entry with the version bump, and keep the server passing every test vector.
  Breaking changes need the human's approval.

## Code style

- TypeScript strict; no `any` (use `unknown` and narrow). Validate all external input with Zod at the boundary.
- Server Components by default; add `"use client"` only where interactivity needs it.
- Errors: return typed results from services; throw only for programmer errors. Route handlers map errors to HTTP status codes.
- Names: `camelCase` for code, `snake_case` for db columns, `kebab-case` for files.
- Formatting and lint rules are enforced by tooling. Do not restate them here or argue with them.

## Git

- Branch per task: `feat/NNN-short-name`, `fix/...`, `docs/...`, `chore/...`.
- Conventional Commits (`feat(tasks): add fractional ordering`). Small commits.
- **No pull requests.** Work on the task branch and push it; reviews read the branch's diff against `main` or its base branch.
- Never commit work on `main` itself, force-push, or rewrite shared history. Only Claude Code merges a reviewed
  branch into `main` (`docs/WORKFLOW.md`, review rule 6). Other agents never merge.
- **The human is the sole author.** Commit with the human's own git `user.name`/`user.email`. Never add
  `Co-Authored-By`, "Generated with" or similar lines naming any AI agent, and never push as a bot or app
  account. Agent names belong only in docs (STATUS handoffs, progress files).

## Saving progress

Checkpoint your work in `docs/progress/<your-agent>.md` during a task: after each meaningful step, before
anything long, immediately when the human says "checkpoint" or "stop", and as soon as your context gets long.
Commit it on the task branch. Rules and template: `docs/progress/README.md`.

## Definition of done (for every task)

1. `pnpm check` passes locally.
2. Acceptance criteria in the task are met and covered by tests.
3. Docs updated if behaviour or architecture changed (ARCHITECTURE.md, ADR, `.env.example`).
4. `docs/STATUS.md` updated with a handoff entry, five lines at most unless the human has to decide something, and your `docs/progress/` file
   reset to idle.
5. If you made a design decision with trade-offs, add an entry to `docs/DEVLOG.md`.

## Browser and dashboard tasks

Tasks marked **[browser]** happen in web dashboards (Neon, Vercel, GitHub, Google Cloud, Better Stack, Cloudflare,
Resend). They are done by Claude Code with the Claude in Chrome extension, following `docs/runbooks/`.
Agents without browser access skip them and say so in the handoff. In any browser session:

- The human signs in, accepts terms, approves OAuth consent screens and handles anything asking for payment.
- Never create paid resources or upgrade a plan. Stay on free tiers.
- Prefer a CLI (`gh`, `vercel`, `neonctl`) when it can do the step; use the dashboard only when it cannot.
- Never paste secret values into chat, commits or logs. Secrets go into `.env.local` and Vercel env vars only (see the runbook).

## When unsure

Ask the human. Do not guess on: data deletion, schema changes to existing tables, auth/security, anything that costs money, or anything an ADR does not cover.
