# 006: Reminders, plan

- **Status:** draft, 2026-12-30, not approved. **Postponed by the human on 2026-12-30: the website comes first, and phones with the app later.** Check the limits of the services and the versions again before starting. Phase 6 comes first and takes migration 0008 and contract 0.9.0, so the numbers here move on.
- **Spec:** ./spec.md

## Approach

**Plan early, check late.** A change of a task plans the next moment of each of its reminders, in the same transaction. When the moment comes, the server looks at the task again
before it sends anything. So a forgotten plan is the only way to lose a reminder, and an outdated plan can never send a wrong one.

```
change of a task -> trigger marks it  -> planner writes the next moment (jobs)      one transaction
                                                      |
                              after the commit: "wake me at 16:50" -> Cloudflare
at 16:50: Cloudflare -> POST /api/internal/dispatch (signed)
  1. take due jobs (SKIP LOCKED), check the task again
  2. write one delivery for each device and email, plan the next moment             one transaction
  3. send the deliveries, note what the service answered, try again later if needed
  4. answer with the next moment -> Cloudflare sets its alarm
```

**Reminders are part of the task.** They merge as tags do: each reminder is a key with a clock of its own, such as `10m` (10 minutes before) or `1d@09:00` (the day before, at 9).
Two devices that each add one offline keep both, and the same one added twice is one. As one group of fields, one of the two would be lost.

**The next moment only.** For a repeating task the planner asks the rule for the first open occurrence whose reminder is still to come (ADR 0014). When that one fires, it plans the next.

**Sending is a second step with its own row.** If the server stops between sending and noting it, nobody knows whether the message arrived. It is then sent again with the same id:

| Channel | How the second one stays invisible |
|---|---|
| Push, not delivered yet | same `Topic`: the push service replaces the first |
| Push, already on the screen | same `tag`: the device replaces it without a sound |
| Email | same `Idempotency-Key`: Resend drops it. It keeps keys for 24 hours, and we stop trying before that |

One case is left: the user has already swiped the first one away. Then it shows again. Browsers do not allow a push that shows nothing.

**A new time zone** marks every task that has a reminder at a time of day, and the digest, in the transaction that saves the setting. They are planned right after it. If that is cut off, the marks are
still there, and the next pull or the next run plans them.

## Modules

| Module | Holds |
|---|---|
| `tasks` | the reminders of a task and its snooze, like its repeat |
| `jobs` (new) | jobs, deliveries, taking, retrying. Knows nothing of reminders, so phase 7 can send webhooks with it |
| `reminders` (new) | the planner, what a notification or digest says, devices, settings |
| `sync`, `trash` | as now, plus cleaning up |
| `workers/scheduler/` (new) | the small program at Cloudflare |

## Data changes

Migration 0008, all new tables:

| Table | Holds |
|---|---|
| `task_reminders` | task, key, insistent or not |
| `task_snoozes` | until when, or stopped. One row for each task |
| `reminder_marks` | tasks that changed and are not planned yet. Written by triggers, so no service can forget it |
| `jobs` | kind, unique key with the moment in it, `fire_at`, state |
| `deliveries` | job, target (unique together), what to say, attempts, next attempt, when it was accepted |
| `push_devices` | address and keys of a browser, name, date. An address belongs to one user only |
| `reminder_settings` | reminder for new tasks, title hidden or not, email, digest, the key for unsubscribing |
| `scheduler_state` | one row: the moment that Cloudflare has confirmed |

Migration 0009, with cleaning up (T6), **changes two existing tables**: `sync_changes` gets `changed_at`, and `sync_counters` the number up to which marks of deleted things were removed.
A device with an older cursor gets `cursor_expired`, which the contract and the app know already.

## API changes

- Contract **0.9.0**: the task gets `reminders` (each merges alone) and `snooze`. Pages that are still open on 0.8 ask to be reloaded and keep their waiting changes; T1 tests that.
- `POST /api/internal/dispatch`: signed with HMAC-SHA256 over the time and the body, at most 60 seconds old. If the same request comes twice within that time, the second finds nothing to do.
- `POST /api/reminders/act`: "Complete" and "Snooze" from a notification, when no page is open. With the session cookie and a check of the origin. Naming the occurrence makes a second press harmless.
- `/api/web/devices`: add, remove, test. The address must be https with exactly the host of Google, Mozilla, Apple or Microsoft, compared after parsing, checked again before sending, without following redirects.
- `/unsubscribe`: opens a page with a button, and only `POST` changes something, because mail programs open links by themselves.

## The scheduler

One Durable Object with one alarm (ADR 0018). It holds only a moment, no user data.

- The app tells it only when the next moment has become earlier.
- **If that message is lost:** the next pull sees that the confirmed moment is not the planned one, and tells it again. An open page pulls every minute. At the latest, the alarm that comes every 6 hours finds it.
- **If the app does not answer:** the scheduler tries again after 2 seconds, then after longer pauses up to 5 minutes, and never gives up.
- A moment that arrives while the alarm is running is kept apart, and the earlier one wins afterwards.
- One run lasts up to 50 seconds and sends 50 at a time. If more is due, it answers "now".

## Failures

| Answer of the service | What we do |
|---|---|
| 404, 410 | the device is gone: remove it |
| 429, 5xx, no answer in 10 seconds | again after about 10 s, 1 min, 5 min, 20 min, 1 h, 3 h, 8 h, each a little random, or when the service says |
| Resend: limit of the day reached | not again; the settings say that emails were left out |
| anything else, or 24 hours over | failed for good: an alert in Better Stack, and a line in the settings |

A run that stopped keeps its deliveries for 30 seconds; then another may take them. Alerts and logs name the kind of error and the id, never the title or the address. The error of `web-push` has the address in it, so it is never logged as a whole.

**Measured:** each delivery has the moment it was due and when the service accepted it. `pnpm slo` gives the share within 60 seconds for the last 30 days. `/api/health` also says if something is overdue by 10 minutes; GitHub checks that every 6 hours already and sends an email.

## In the browser

- The service worker gets `push` and `notificationclick`. It opens the task from the device, so that works offline.
- Pressing a button without a connection cannot be saved there. The notification then says so and opens the task instead.
- The device writes the default reminder itself when a task gets a time, so it also works offline, and a later change of the setting touches no existing task.
- Signing out ends the subscription in the browser and on the server. At a sign-in, a subscription of somebody else is ended first.

## Dependencies

- `web-push` 4.0.0 (November 2026): encrypts messages (RFC 8291) and signs them. By hand that is cryptography we should not write.
- `wrangler`, only in `workers/scheduler/`: Cloudflare's tool to deploy. The version is one that our waiting time for new releases allows.
- None for email: one `fetch` to Resend, and templates as plain functions.

New variables, in production only: `SCHEDULER_URL`, `SCHEDULER_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `RESEND_API_KEY`, `EMAIL_FROM`. Previews send nothing. Locally a script takes the place of the scheduler.

## System design concepts used

Transactional outbox, job queue in Postgres with `FOR UPDATE SKIP LOCKED`, at-least-once delivery with idempotent receivers, leases, exponential backoff with jitter, dead letters,
signed internal requests, SSRF protection, an SLO with measurement.

## Risks

| Risk | What we do |
|---|---|
| Push does not work on the human's iPhone | tried on real devices in T3, before the screens are built |
| A task is edited in the second in which it is due | a due job that still fits the task stays; the planner removes only what no longer fits |
| Planning makes every change slower | only tasks with reminders are marked; measured with 10,000 tasks in T1 |
| Deadlocks between sending and saving | sending locks jobs only and reads tasks without a lock; the simulator of phase 4 runs with both |
| Insistent reminders keep the database awake | one hour costs about 0.25 of 100 CU-hours |
| Cleaning up deletes too much | counts first, has a limit for each run, and runs in production for a week without deleting |
| A change that was handled, but whose answer got lost, comes again after more than 90 days | could bring back a deleted task. Accepted: it needs a device that was away for 90 days at exactly that moment |

## Test strategy

- Unit: the planner with shared cases (clock changes, moved and skipped occurrences, change of the zone), and random ones: planning step by step gives the same moments as working out all at once.
- Integration: every way of changing a task leaves no mark behind; isolation; two runs at the same time; every answer in "Failures".
- **Load and crash:** 5,000 reminders due at once against a local push service, 99% within 60 seconds. The same with the process killed in the middle, several times: none lost, none with two ids.
- Scheduler: its rules as plain functions with a fake clock. Then one real alarm in production.
- e2e: subscribe, receive, press, sign out, in Chromium. iPhone, Android and Windows by hand.

## Small choices for the human

The spec leaves these open. They are in the plan as follows, unless you say otherwise:

1. A task that exists already and gets a time for the first time also gets the default reminder, not only a new one.
2. Changing a task between "all day" and a time removes the reminders that no longer fit. "Undo" brings them back.
3. If two devices each add reminders offline, a task can have more than 5. All of them come; the limit counts only when adding.
4. A reminder that reaches the server more than 2 minutes after its moment, because the device was offline, does not come.

## ADRs

- 0018, an alarm in place of a tick every minute (changes 0002): proposed.
- 0019, jobs and deliveries in Postgres: proposed.
- T1 brings ARCHITECTURE, sections 2, 3 and 6, in line with both.
