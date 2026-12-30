# Build plan

This is the master roadmap for Daybook. It covers this repo (backend, sync, API and web app) and sets the order
and gates for the native apps, which live in their own repos.

## Daybook across repos

| Repo | What | Starts when | Plan |
|---|---|---|---|
| `daybook` (this repo) | Next.js backend + web app, Postgres, sync, reminders, public API, `contracts/` | now | this file |
| `daybook-desktop` | Rust + egui for Linux and Windows | gate passed (below) | `daybook-desktop/docs/PLAN.md` |
| `daybook-android` | Kotlin + Jetpack Compose | gate passed | `daybook-android/docs/PLAN.md` |
| `daybook-ios` | Swift + SwiftUI | gate passed and a Mac is available | `daybook-ios/docs/PLAN.md` |

**Gate for starting any native app:** server Phases 4 (sync) and 7 (public API) are done, the native sign-in
flow from Phase 7 works, and `contracts/` is tagged **v1.0.0**. Native apps never read server code; they build
only against `contracts/` (see `contracts/README.md`). Recommended order: desktop and Android in either order,
then iOS.

`contracts/` lives in this repo until the first native app starts, then moves to its own `daybook-contracts`
repo (or stays here and is consumed by tag; decide in an ADR at that point).

## This repo Each phase lists what gets built, the system
design concepts it exercises, and when it counts as done. Each phase becomes one or more specs in `docs/specs/`.

**Principle:** build the simplest thing that works, hit the real problem, then apply the concept that solves it,
and record why in `docs/DEVLOG.md`. Concepts are learned from first principles, not added as buzzwords.

## Team by phase

Roles and review rules are in `docs/WORKFLOW.md` ("Team and roles"). In every phase, Claude Code (tech lead)
writes the spec, plan, ADRs and tasks and reviews and fixes every task first; Gemini Neon reviews every task
second and writes no code; Claude Code merges once both reviews pass; the human approves plans. The table shows who does what.
DeepSeek wrote some tasks in Phases 0 and 1; since Phase 2, Claude Code writes all code. Final per-task
assignment is in each spec's `tasks.md`.

| Phase | Claude Code | Gemini Neon (UI design) | Human reads the diff for |
|---|---|---|---|
| 0 Foundations | test tooling, Drizzle + first migration, CI, Sentry SDK; scaffold, env config, health route, README | none | migration, CI secrets |
| 1 Auth | Better Auth setup, sessions, `userId` scoping test helper; settings page and form, sign-in UI | sign-in and settings screens | everything in this phase |
| 2 Core tasks | schema, fractional indexing, full-text search, index tuning; lists/tags/tasks CRUD, list and Kanban views, trash | app shell, list, Kanban, task detail, trash; design tokens | schema and migrations |
| 3 Time | time-zone conversion, RRULE expansion; natural-language date parser, calendar views | calendar views, date and repeat pickers | recurrence and time-zone logic; contracts test vectors |
| 4 Sync (flagship) | change log, push/pull, HLC, merge rules, offline test harness; IndexedDB store wiring, PWA install, sync status UI | offline, syncing and conflict states | everything in this phase |
| 5 Reminders (flagship) | jobs table, dispatcher, retries, outbox, load test; reminder UI, email templates, daily digest | reminder settings, notification and email layouts | everything except UI |
| 6 Productivity | event model and stats aggregation; Pomodoro timer UI, habits UI, matrix, countdowns | focus timer, habits, matrix, stats screens | stats derivation |
| 7 API (flagship) | token auth, rate limiting, webhook signing, native PKCE sign-in, OpenAPI generation; CRUD endpoints, token management page | token management page | auth, webhooks, `contracts/` |
| 8 Integrations | Slack request signing, Google Calendar two-way sync, MCP server; email-to-task Worker, ICS feed, Gmail and Outlook add-ins | integration settings, add-in panels | third-party token storage |
| 9 Collaboration | permissions, real-time fan-out; comments, activity feed UI | sharing, comments, activity feed | authorization |
| 10 Hardening | zero-downtime migrations, load tests, backups drill; logging fields, dashboards, privacy page, data export | accessibility audit, privacy page | security review findings |

Claude Code also owns every **[browser]** task and writes the test cases for tricky logic (dates, recurrence,
sync, merges) before the code.

## Free-tier budget

| Need | Service | Free allowance (checked Dec 2026) |
|---|---|---|
| Hosting | Vercel Hobby | Non-commercial personal use only |
| Database | Neon Free | 1 GB storage and 100 CU-hours per project; scales to zero after 5 min idle |
| Files | Cloudflare R2 | 10 GB-month storage, 1M writes, 10M reads per month, free egress |
| Email | Resend Free | 100 emails/day, 3,000/month |
| Push | Web Push (VAPID) | Free, no provider |
| Scheduler tick | Cloudflare Workers cron | Free tier |
| Errors, logs, uptime | Better Stack Free | 100,000 exceptions/month, 3 GB logs, 10 uptime monitors; accepts the Sentry SDK |
| CI | GitHub Actions | Free for public repos |
| Domain (optional) | Any registrar | About €10/year; `*.vercel.app` is free |

Re-check limits before relying on them; they change.

## Phase 0: Foundations (spec 001)

Build: cloud dashboards configured by Claude Code through Chrome (runbook 001), repo, Next.js app, pnpm scripts, Drizzle + Neon connection, first migration, CI (lint, typecheck, tests),
Vercel deploy with preview deployments, Better Stack error tracking and uptime monitor, `.env.example`, health check route.

Concepts: environments (local, preview, production) and config management; CI/CD; schema migrations;
Neon branches as per-branch database copies; health checks.

Done when: a pushed branch runs CI and deploys a preview, and `/api/health` reports db connectivity in production.

## Phase 1: Auth and multi-tenancy (spec 002)

Build: Google sign-in with Better Auth, session handling, user settings (time zone, week start).

Concepts: OAuth 2.0 / OpenID Connect flow; session cookies vs tokens; CSRF; **tenant isolation**
(every query scoped by `user_id`, enforced by a test helper; Postgres row-level security as a stretch goal).

Done when: two test users cannot read each other's data in any integration test.

## Phase 2: Core tasks

Build: tasks, lists, folders, tags, priorities, subtasks, notes, search, trash; list and Kanban views; drag-and-drop.

Concepts: **relational modelling** and normalisation; **composite indexes** proven with `EXPLAIN ANALYZE`;
**fractional indexing** for ordering (one row written per move); **soft deletes** and tombstones;
Postgres **full-text search**; cursor pagination; list virtualisation for large lists.

Done when: 10,000 seeded tasks load and reorder smoothly, and the slow-query check shows index use.

## Phase 3: Time

Build: natural-language date entry ("tomorrow 5pm", "every Monday"), due dates and times, all-day tasks,
repeating tasks, calendar views (month, week, day, agenda, multi-day), timeline.

Concepts: **UTC instants + IANA time zones**; daylight-saving edge cases (non-existent and repeated local times);
**RFC 5545 RRULE** for recurrence; expand-on-read vs materialise-ahead trade-off; property-based tests for date logic.

Contracts: move the recurrence and time-zone test cases into `contracts/test-vectors/` so every client reuses them.

Done when: a test suite covers DST transitions in at least two time zones and recurrence across month ends.

## Phase 4: Offline and sync (flagship)

Build: installable PWA, service worker, IndexedDB store, background sync, multi-device consistency.

Concepts: **local-first architecture**; **optimistic UI** with rollback; **change log + cursor-based delta sync**;
**idempotency keys** for retried writes; **conflict resolution** (start with field-level last-write-wins,
then explain clock skew and move to **hybrid logical clocks**; discuss CRDTs as the next step);
eventual consistency and what the user sees during it.

Contracts: write `contracts/sync-protocol.md` as the design is built, and add test vectors for HLC ordering and
field merges. The web client must pass the same vectors the native apps will use.

Done when: edits made offline on two devices to the same task merge predictably, with tests that simulate
reordering, duplication and loss of sync requests.

## Phase 5: Reminders pipeline (flagship)

**Postponed by the human on 2026-12-30: the website comes first, and phones with the app later.** The spec is approved and the plan is a draft (`docs/specs/006-reminders/`).
Until it is done, the webhooks of Phase 7 wait too, because they use its job pipeline, and the trash is not emptied by itself.

Build: reminders (at time, before due, repeating, constant/nagging), Web Push, email reminders, daily digest.

Concepts: **job scheduling** with a jobs table and a periodic dispatcher; `SELECT ... FOR UPDATE SKIP LOCKED`
for safe concurrent workers; **at-least-once delivery + idempotent handlers** (why exactly-once is not achievable);
**retries with exponential backoff and jitter**; **dead-letter** status; **transactional outbox**;
an **SLO** such as "99% of reminders delivered within 60 s of due time", measured.

Done when: a load test with 5,000 due reminders meets the SLO and a killed worker mid-run causes no lost or
duplicate notifications.

## Phase 6: Productivity tools

Build: Pomodoro/focus timer with history, habit tracker with streaks, Eisenhower matrix, countdowns, statistics.

Concepts: **event modelling** (store focus sessions and habit check-ins as events, derive stats);
**aggregation and caching** of derived statistics; timers that survive tab sleep (server time as truth).

Done when: stats match a recomputation from raw events in tests.

## Phase 7: Public API and webhooks (flagship)

Build: versioned REST API (`/api/v1`), OpenAPI spec, scoped personal access tokens, outgoing webhooks.

Concepts: **REST resource design** and versioning; **cursor pagination**; **rate limiting** (token bucket);
**API authentication** with hashed, scoped tokens; **webhook delivery** reusing the job pipeline, signed with
**HMAC-SHA256**, with retries and replay protection; idempotent `POST` with `Idempotency-Key`.

Also build **native sign-in**: the server acts as an OAuth provider for its own apps (authorization code +
PKCE through the system browser), as described in `contracts/auth-native.md`. Better Auth has plugins for
bearer tokens and for acting as an OAuth provider; confirm the current plugin APIs in the docs when planning.

Contracts: generate `contracts/api/openapi.yaml` from the Zod schemas; tag `contracts` **v1.0.0** when this
phase is done. That tag opens the gate for the native apps.

Done when: the OpenAPI spec is published, a contract test suite runs against it, webhook signatures verify in a
sample receiver, and a small CLI script can sign in with PKCE and call the API.

## Phase 8: Integrations

Build, in order of difficulty: email-to-task (Cloudflare Email Routing to a Worker), Slack app (slash command
and message shortcut), MCP server for AI assistants, calendar subscription (ICS feed), Google Calendar sync,
Gmail add-on, Outlook add-in.

Concepts: **thin clients over your own API**; **OAuth as a client** of third-party APIs; encrypting stored
third-party tokens; **verifying inbound webhooks** (Slack request signing); **two-way sync** and loop prevention.

Done when: a task created from each integration appears on all devices, and each integration only calls the
public API.

## Phase 9: Collaboration (optional)

Build: shared lists, assignees, comments, activity feed, live updates.

Concepts: **authorization** beyond ownership (roles per list); **real-time** with server-sent events or WebSockets;
**pub/sub**; presence; fan-out.

## Phase 10: Production hardening

Build: structured logging, metrics, tracing, dashboards, alerts, backups and restore drill, feature flags,
zero-downtime migrations, load tests (k6), security review, privacy policy, data export and account deletion.
Also a same-origin `tunnel` route for browser error events, so content blockers that stop requests to the
error-tracking host (`ERR_BLOCKED_BY_CLIENT`) do not hide real users' errors (found in spec 001, T7).

Concepts: **observability** (logs, metrics, traces); **SLOs and error budgets**; **backup and point-in-time
recovery**; **expand/contract migrations**; **connection pooling** for serverless; **GDPR** basics.

## Discuss, do not build

Prepare answers for "what breaks at 1M users?": CDN and HTTP caching, read replicas, partitioning by `user_id`,
moving the dispatcher to a dedicated queue, separating the sync service. Building these for one user would be
over-engineering; explaining when you would is the skill.

## Interview flagships

If time is short, go deep on three: **offline sync with conflict resolution (Phase 4)**, **reliable reminders
(Phase 5)**, and **public API with webhooks (Phase 7)**. Each should have an ADR, a DEVLOG story, tests, and a
diagram in ARCHITECTURE.md.
