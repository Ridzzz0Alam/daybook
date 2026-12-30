# Architecture

Status: initial design, before code. Sections marked **(planned)** describe phases not built yet.
Update this file on the same branch as any change that makes it wrong.

## 1. System overview

```mermaid
flowchart LR
  subgraph Clients
    PWA[Web app / PWA<br/>IndexedDB + service worker]
    NAT[Native apps, separate repos<br/>desktop Rust, Android Kotlin, iOS Swift]
    INT[Integrations<br/>Slack, MCP, Gmail, Outlook]
  end
  subgraph Vercel["Vercel (Next.js modular monolith)"]
    UI[App Router UI]
    API[Route handlers<br/>/api/sync, /api/v1]
    MOD[Domain modules]
  end
  CF[Cloudflare Worker<br/>cron tick + inbound email]
  DB[(Neon Postgres)]
  R2[(Cloudflare R2)]
  PUSH[Web Push services]
  MAIL[Resend]

  PWA <--> UI
  PWA <--> API
  NAT <-->|contracts v1| API
  INT --> API
  API --> MOD --> DB
  MOD --> R2
  CF -->|signed POST every minute| API
  MOD --> PUSH
  MOD --> MAIL
```

**Style: modular monolith.** One deployable Next.js app split into domain modules with enforced boundaries.
Rationale in `adr/0001-modular-monolith.md`. Modules can be extracted later because they only talk through
service interfaces.

## 2. Modules

| Module | Owns | Notes |
|---|---|---|
| `auth` | users, sessions, accounts, verifications | Better Auth; Google provider (section 3a) |
| `settings` | user_settings (time zone, week start) | one row per user, keyed by `user_id` |
| `lists` | folders, lists (with the Inbox), board columns | ordering via fractional index (ADR 0010) |
| `tasks` | tasks, subtasks, their dates and repeats, task_tags, search; later attachments metadata | core aggregate |
| `tags` | tags | which tasks have a tag is in `task_tags`, because a tag page reads both in one query |
| `recurrence` | RRULE parsing, occurrence expansion | pure domain logic, heavily tested |
| `reminders` | reminders, jobs, deliveries, push subscriptions | job pipeline (section 6) |
| `focus` | focus sessions | event-style records |
| `habits` | habits, check-ins | streaks derived from check-ins |
| `sync` | what changed since when, push and pull, merge rules, earlier versions of notes | section 5 |
| `api` | API tokens, rate limits, webhooks | public `/api/v1` |
| `integrations` | third-party connections and encrypted tokens | thin clients over `api` |

Layering inside a module: `domain` (pure) ← `service` (use cases, transactions) ← route handlers.
Only `service` touches `db`. Cross-module calls go through the other module's `service` exports.
One exception (ADR 0008): a module's `db/schema.ts` may import another module's table objects, only to declare a
foreign key with `.references()`, never to query them, and without a cycle between two modules' schemas.

## 3. Data model (core)

```mermaid
erDiagram
  USER ||--o{ LIST : owns
  USER ||--o{ TAG : owns
  LIST ||--o{ TASK : contains
  TASK ||--o{ TASK : "subtask of"
  TASK }o--o{ TAG : tagged
  TASK ||--o{ REMINDER : has
  REMINDER ||--o{ JOB : schedules
  USER ||--o{ SYNC_CHANGE : "what changed when"
```

Conventions for every table:

- `id uuid` (UUIDv7, time-ordered, can be generated offline by the client).
- `user_id uuid not null`, first column of most indexes.
- `created_at`, `updated_at timestamptz`; `deleted_at timestamptz null` for soft delete.
- `field_clocks jsonb` on synced tables: when each group of fields last changed (section 5).

Two exceptions to `userId` scoping:

- `app_meta(key, value, updated_at)` holds app-wide metadata, belongs to no user, and has no `user_id`.
  Its queries live in `src/lib/db/app-meta.ts`.
- Better Auth's own queries on `users`, `sessions`, `accounts` and `verifications`. Better Auth reads and
  writes these through its Drizzle adapter: it looks a user up by email or by Google account, and a session
  by its token, before any `userId` is known. Our code never queries these tables directly. It gets the
  signed-in `userId` from `getSession()` and passes it to every other service.

### 3a. Auth

Better Auth (ADR 0002) runs in the app, built by `createAuth()` in `src/modules/auth/service/auth.ts`:

- Google is the only provider. Sessions are database rows behind a signed, HTTP-only cookie. The cookie
  cache is off, so a deleted session is signed out on the next request.
- Every id comes from `uuidv7()` (`src/lib/ids/uuidv7.ts`), and the id columns have no database default.
- Access and refresh tokens are encrypted with `BETTER_AUTH_SECRET`
  (`account.encryptOAuthTokens`). Better Auth does not encrypt the Google id token, and Daybook never needs
  it after sign-in, so a database hook stores it as null.
- The adapter runs with `transaction: true`: a new user and its Google account are saved together or not at all. Better
  Auth creates the session after that transaction (ADR 0009).

`src/modules/auth/service/session.ts` holds the app's instance:

- `getAuth()` builds it on first use from `getAuthEnv()`, so `next build`, drizzle-kit and the database
  tests need no OAuth variables.
- `getSession()` returns `{ userId }` or `null`.
- `requireSession()` returns `{ userId }` or redirects to `/`.

`deploymentOptions()` (`src/modules/auth/service/auth-options.ts`) holds what differs per environment (ADR 0006):

- Local signs in directly with a localhost callback and has no proxy secret.
- Production signs in directly too, and trusts its own origin and this project's preview hosts. It also runs
  Better Auth's `oAuthProxy`, to answer Google's callback for previews: it exchanges the code and hands the profile,
  encrypted with `OAUTH_PROXY_SECRET`, to the preview. It writes nothing to its own database for them.
- A preview takes its base URL from the request host, which must be its `VERCEL_BRANCH_URL` or `VERCEL_URL`; any
  other host is an error. It creates the user and session in its own database (Neon `dev`).

`/api/auth/[...all]` serves Better Auth's handler, and `src/modules/auth/client.ts` is the browser client.
Tests build their own instance with Better Auth's `testUtils()` plugin on the `test` branch.

Signed-in pages live under `/app`. `src/proxy.ts` only sends `/app` paths with no session cookie to `/`; it never
redirects `/`, and lets server actions through to their own session check. Every `/app` layout and page calls `requireSession()`, and `/` calls `getSession()` on the server
and redirects signed-in users to `/app`, so an expired or deleted session cookie shows the signed-out landing
without a redirect loop. Session and search-parameter reads sit inside `<Suspense>` because Cache Components
streams the static shell first.

Pages under `/app` change the query of their address in the browser only. So that Next.js does not remember an old one, `src/proxy.ts` takes the query out of the
address before the page is rendered and gives it in the header `x-page-query` (`lib/page-query.ts`). There, use `useAddressQuery` (`shell/address-provider.tsx`) in
place of `useSearchParams`, and not the `searchParams` of a page, which are always empty.

Settings live in `src/modules/settings`: domain rules in `domain/settings.ts`, queries in `db/queries.ts`, and
`service/settings.ts` (`getSettings`, `updateSettings`, `saveDetectedTimeZone`). Reads fall back to UTC and Monday
and report `timeZoneStored`. The signed-in layout renders `TimeZoneDetector` only while no zone is stored; its
action uses one conditional upsert, so a stored zone is never replaced and racing tabs settle on one value.
Both settings actions refresh the page, because the dates on it depend on the zone and the week start.
`/app/settings` saves a validated IANA zone and week start (`Date#getDay` values 0, 1, 6). Every query is scoped by
`userId`, and `describeIsolation` covers all three service exports.

Lists and folders live in `src/modules/lists`: `service/lists.ts` (`getListOverview`, `createList`, `renameList`,
`moveList`) and `service/folders.ts` (`createFolder`, `renameFolder`, `moveFolder`, `deleteFolder`). `getListOverview`
creates the Inbox on first use. All of a user's lists share one order, whatever folder they are in, so a list can change
folder, or lose it, without its key clashing. Changes to that order, and to folders, take turns through a Postgres advisory
lock for each user. Services answer with `ServiceResult` (`src/lib/service-result.ts`): `invalid` with field names, or
`not_found`, which is also the answer for another user's id. `src/lib/db/ordering.ts` turns "after X", "before X", "at the
start" or "at the end" into a position key (ADR 0010).

Tasks and subtasks live in `src/modules/tasks`: `service/tasks.ts` changes them (`createTask`, `createSubtask`, `editTask`,
`completeTask`, `reopenTask`, `moveTask`, `moveTaskToList`) and `service/task-pages.ts` reads them (`getOpenTasks`,
`getCompletedTasks`, `getTask`, `getOpenTaskCounts`, `getCompletedTaskCount`). New tasks, and tasks from another list, go to the top of a list. A list's own tasks share one
order, and the subtasks of each task have theirs. Every change to an order first locks the list row with `lockLists` from the
`lists` module's `service/in-transaction.ts` (ADR 0012), in id order when there are two. Pages hold 100 tasks without notes and
continue after the last row seen, never by offset. Each row on a page comes with the number of its subtasks.

Dates of tasks (ADR 0013): `domain/schedule.ts` says which dates a task can have, and `service/schedule.ts` changes them (`setDates`, `removeDates`,
`undoDates`); `createTask` takes them too, and every page and detail has them. They are always replaced together, under the lock on the list
(`service/locked-task.ts`). Removing them first keeps a snapshot in `schedule_undos`, under an id that the client chose. "Undo" sends that id. Only the last
snapshot of a task is kept, and any later change of its dates deletes it, so an old "Undo" answers `out_of_date` and never overwrites newer dates.

The calendar reads through `service/calendar.ts`: `getCalendarTasks` has every task on the days of a range (366 at most), open and completed, with those that began
before it or end after it, and `getOverdueTasks` has every open task that is overdue at a moment. Each runs two queries, one for the settings and one for the tasks
(`db/calendar-queries.ts`), however long the range is. `domain/calendar.ts` says which days a task is on, how a day is sorted and what is overdue. The browser
uses the same functions. A repeating task is there with its current occurrence and its completed copies. For later occurrences the answer has the rules (`findRepeats`)
of the tasks that may have one in the range, and the tasks themselves if they are not on these days otherwise. That makes four queries, or five. The browser works out the
dates.

Typed dates (ADR 0015): `domain/phrases/` is a pure parser for the browser, so the server never reads a phrase. `findPhrase` finds the phrase in the title of a
new task: its place in the text, its dates and the title without it. `readPhrase` reads a date field. `tokens.ts` splits the text into words, and
`day-words.ts` and `time-words.ts` hold the closed list of phrases. Its tests run the shared cases in `contracts/test-vectors/phrases/`. `repeat-words.ts`
reads "every …": the phrase then has a rule too, and the dates of its first occurrence. A repeat that is not understood gives no date at all.

"Keep as text", after adding a task with a typed date, is an undo too. `createTask` then also gets `typed`: the whole title as it was typed, and a change id. In the
same transaction it saves a snapshot of the task as it would be without the date, with both titles. `undoDates` puts back the typed title and removes the
date together. It answers `out_of_date` if the dates changed, which deletes the snapshot, or if the title is not the saved one any more. Titles change without
the lock on the list, so `replaceTitle` compares and writes in one statement.

Repeating tasks (ADR 0014): `domain/repeats.ts` decides, without a database, which occurrence comes next. `service/repeats.ts` has `startRepeat`, `removeRepeat`,
`completeOccurrence` and `skipOccurrence`; `completeTask` hands a repeating task to it. A request always names the original date of the occurrence, so the same one twice
does one thing. `saveRepeat` (`db/repeat-queries.ts`) is the only place that writes the rule, the touched occurrences and the dates on the task's row, all together.
`setDates` refuses a repeating task, because it does not say which occurrences to change. With a `rule`, `createTask` and `setDates` store date and repeat in one transaction, for "every …" in typed dates; `undoDates` takes both away again. A completed occurrence is a copy with `repeat_of`, just before the task; tag pages and search leave copies out. Reopening
one makes it an ordinary task. When nothing is left, the task itself is completed and its rule deleted. `service/undo-schedule.ts` saves and restores the dates,
the rule, the touched occurrences, the ticked subtasks and the copy.

`service/change-repeats.ts`, with its rules in `domain/change-repeats.ts`, changes occurrences: `moveOccurrence` ("Only this one"), `changeLaterOccurrences` ("This and
all later ones"), `endBeforeOccurrence`, which can be undone, and `countMovedOccurrences`, the number of moved dates that such a change loses. Which occurrences are later goes
by the dates that the user sees, not by the original ones. From the current occurrence, the rule starts again on the same task. From a later one, the task ends before it
and a new task, a copy with open subtasks and an id from the client, has the rest. What was completed or skipped goes along as rows, so it does not come back.

In the browser, `src/app/app/tasks/` keeps every task it knows in one `TaskStore` (`store/task-store.ts`), which lives in the layout, so
lists, the sidebar's counts and the task detail agree. It holds what the server confirmed, and apart from that a queue of changes
that are still being saved. The screen shows the second applied to the first, so undoing a change that failed means leaving it out.
Changes are pure functions (`store/task-state.ts`) and are made one at a time, in the copy on the device (section 5). Further pages and task details come from `GET /api/web/lists/[listId]/tasks`, `GET /api/web/tags/[tagId]/tasks` and
`GET /api/web/tasks/[taskId]`
(401 when signed out); the store reads them only while nothing is being saved, and reads again if something changed meanwhile.
`receive.ts` merges them. Only the rows in view are in the page (`@tanstack/react-virtual`). The open task is in the address, as
`?task=<id>`.

The page of a tag, `/app/tags/[tagId]`, shows the same store: `taggedTasks` picks the tasks with the tag, the newest first by UUIDv7. The store has
only the ids of tags. Their names come from the server with each page and the sidebar (`tags/load-tags.ts`), and the actions in `tags/actions.ts`
refresh both, so a renamed or deleted tag needs no change to the tasks. `use-open-task.ts` has what pages with rows share: the open task
in the address, and where the focus goes when a row leaves. `use-task-page.tsx` adds what pages with tasks from many lists share (tags, search and the
calendar): the menu of a row, the task detail and the dialogs.

Repeating tasks in the browser use the functions of `domain/repeats.ts`, `domain/change-repeats.ts` and `domain/later-occurrences.ts`, as the server does. Lists only
know that a task repeats (`occurrenceDate`). The calendar and the task detail also bring its rule, which the store keeps with the task as `repeat`. It counts only while it is
about the occurrence that the task has now (`knownRepeat` in `tasks/store/repeat-state.ts`); otherwise the detail and the dialog read the task again. `use-repeat-changes.ts` has the
changes, sent through `tasks/actions/repeat-actions.ts`. The actions answer with the task and with the one that was made, because only the server knows its id. `settle` of a `Change` puts that answer
into the store in place of the change. While an occurrence is being completed only its box is checked, for at least 600 ms. The Repeat dialog is in `src/app/app/repeats/`:
`draft.ts` turns a rule into fields and back, and `preview.ts` works out the next dates.

The calendar, `/app/calendar`, is in `src/app/app/calendar/`, with the views agenda, month, week, three days, day and timeline. The address has the view and a date
(`?view=month&date=YYYY-MM-DD`); without a date it is today, also after midnight. `use-calendar-address.ts` changes it: buttons make a new entry in the
history, moving from day to day in the month, or in a week on a small screen, replaces the entry once the moving pauses. `address.ts` works out the days that a view shows.
`use-calendar.ts` reads them and what is overdue from `GET /api/web/calendar` (`?from&to`, or `?state=overdue&now`) into the store and remembers which days
the store has completely. Each view then picks its tasks from the store, so a change shows at once. A task that the store has on those days, but the answer has not,
loses its dates in the store (`receiveCalendar`). In every view but the month, the days from before stay on the page until the new ones are there; a new month
appears at once and gets its tasks when they are loaded, because the focus is on one of its days.

Later occurrences are rows that are made while drawing (`later-rows.ts`) and never go into the store: the task with other dates and `isLater`. Since a task can have several
rows, `rowKey` names each by the task and its original date. A completed occurrence keeps that name, and with it its place and the focus. The address says which later
occurrence is open, as `?task=<id>&on=<original date>`.

Tasks are dragged in the month and in the hours (`calendar/drag/`), by mouse or finger, without a library: pointer events, and attributes on what takes a task
(`data-drop`, `data-day`). `move.ts` turns two places, each a day with minutes since it began, into dates. An ordinary task is saved at once with "Undo" (`dragTo`). A
repeating one stays in its new place on the page only, until the question about its other dates is answered.

Which day has which task comes from `domain/calendar.ts` for every view. Where a task is drawn is worked out by pure functions: `month-slots.ts` gives a week
its bars and the number of tasks behind "+N more", and `day-hours.ts` gives a day its hours and each task its minutes and column. A minute is counted from
the first instant of the day and is one pixel, so days of 23 and 25 hours need no special case. `add-modal.tsx` adds a task from any view.

The week and three days (`days-view.tsx`) are made of the parts of the other two. `day-columns.tsx` puts one `DayColumn` of the day view beside the other,
each with its own `DayHours`. Each day is one `<section>` from top to bottom, so a screen reader goes from day to day; its head and all-day tasks
(`day-section.tsx`) stay in place with `position: sticky`. The bars of the all-day area are those of the month. `columns.ts` has what the days share, as pure functions: the hours at
the side, which day needs hours of its own, where the hours open, and the keys. Below 1024px, a week is seven days to choose from (`week-days.tsx`) above the day view of one.
`useSlotFocus` in `hour-slots.tsx` makes the hours of all columns one Tab stop. The day view uses it too, with one column.

The timeline (`timeline/`) has a row for each task, by list. `timelineOf` gives each bar its first day and length in days, and the room for its title up to the next bar. All dates
of a repeating task share its row, unless they overlap. The view is one scrolling area; the days and the names of the lists stay in place with `position: sticky`.


Dates on screen live in `src/app/app/dates/`. The layout starts `loadDates()` (the server's "now", the zone and the week start from the settings, and the
language from `Accept-Language`) and hands the promise to `DatesProvider`, so the frame does not wait for it. `useDates()` reads it. The HTML and the
browser's first render use the server's "now"; after that `clock.ts` gives the browser's, with one timer that fires at every full minute while the
page is visible, and at once when the page or window comes back. So "Today" changes at midnight in the user's zone without a timer for midnight.
`date-text.ts` has the texts, `draft.ts` what is typed in the date picker and what it means, and `month.ts` the grid and its keys; all three are pure.
`month-table.tsx` is the table of days with one Tab stop, for the date picker and the calendar.
`setDates` and `removeDates` in `use-task-changes.ts` go through the store. The picker stays open until its change is saved, so a failure loses no
text. "Undo" sends the id of the removal. A row shows the date by its own width (a container query), beside the title or below it, in the same height.

"Add a task" in lists and boards (`tasks/rows/quick-add.tsx` with `findsDates`) and in the calendar share the field in `title-field.tsx`. It looks for a date on every change of the text. `typed-date.ts` runs the parser and
leaves out the phrases that the user dismissed, which `use-typed-date.ts` keeps until the field is empty. What the field shows is what is saved. The field for subtasks is
the same component without `findsDates`. In the date picker, `typeDueDate` in `draft.ts` reads the due date with `readPhrase`: the day is fixed when it is typed,
and a time goes to the field for the time. `use-paused-status.ts` tells a screen reader about both, once typing pauses.

Dragging uses `@hello-pangea/dnd`. `reorder.tsx` has what the open tasks and the subtasks share: sensors, messages and the drop. In the virtual list
a copy of the row is dragged, because the row itself leaves the page when the list scrolls. Two sensors are ours:
`use-key-sensor.ts` (Enter drops too) and `use-detached-touches.ts` (touches keep going to the row that left the page). A drop or
"Move up" becomes "before" or "after" a neighbour. The browser guesses the position key until the server's answer brings the real one.

The signed-in frame is `src/app/app/layout.tsx` with `shell/`: one sidebar, beside the page from 1024px and a drawer over it
below. `/app` is the Inbox and `/app/lists/[listId]` any other list. The sidebar and the page both read `loadLists()`, which React's
`cache` runs once for each request. Changes go to the copy on the device (section 5). Menus and dialogs use the browser's own popover and `<dialog>` (`shell/modal.tsx`). Colours are semantic
tokens in `globals.css` (`docs/specs/003-core-tasks/ui.md`).

Calculations with dates and time zones live in `src/lib/dates/` (ADR 0013): `local-date.ts` for calendar dates and `zoned.ts` for instants
in a zone. Only this folder imports `temporal-polyfill`, which an ESLint rule checks; callers get text and `Date`. "Now", the zone and the
week start are always arguments. Its tests run the shared cases in `contracts/test-vectors/timezones/`, with the machine in two zones
(`src/test/machine-zones.ts`).

`src/modules/recurrence/domain/` works out repeating dates when they are read (ADR 0014). It is pure and knows only calendar dates; the caller puts
the clock time on them with `localToInstant`. `rule-text.ts` reads and writes the supported part of RFC 5545 and refuses the rest, `occurrences.ts`
answers questions about dates, and `rule-words.ts` says a rule in English. It goes straight to the range asked for, except that a rule with a count is
counted from its start. Its tests run the shared cases in `contracts/test-vectors/recurrence/` and compare random rules with `rrule-temporal`, which
only tests may import.

Shared database code lives in `src/lib/db/`: `client.ts` (`getDb()`, a `pg` connection pool, ADR 0009; a
transaction is a `Db` too, so queries take either), `schema.ts`, and `app-meta.ts`. Migrations are generated into `drizzle/` with `pnpm db:generate` and applied with
`pnpm db:migrate`. Integration tests run against `TEST_DATABASE_URL` and migrate it
first (`src/test/global-setup.ts`): the Neon `test` branch on our machines, and a Postgres of its own in each CI job (ADR 0016). Production (Neon `main`) is migrated by the Vercel production build:
`vercel.json` sets the build command to `pnpm vercel-build` (`scripts/vercel-build.mts`), which runs
`pnpm db:migrate` and then `pnpm build` when `VERCEL_ENV` is `production`, and only `pnpm build` otherwise.
A failed migration fails the build, so the previous deployment keeps serving. `pnpm build` itself never
migrates, so local, CI and preview builds leave the schema alone; previews use Neon `dev`, which the developer
migrates. Because a migration runs while the old code still serves, every migration follows expand/contract
(ADR 0005).

Key `tasks` columns: `list_id`, `parent_id` (set on a subtask), `column_id`, `title`, `notes`, `priority` (0 to 3),
`position` (fractional index, `collate "C"`), `completed_at` (there is no `status`), `deleted_at`, `deletion_id` and the
generated `search` column (ADR 0011; its words must be split as `toTsQuery` splits a search). Indexes start with `(user_id, ...)`, except the search index
and `task_tags (task_id)`.

Dates on `tasks` (ADR 0013): `due_date date` or `due_at timestamptz`, never both, `start_date` or `start_at` of the same kind, and `time_zone` (IANA) with a timed
date. A `date` is text in the code, never a JavaScript `Date`, which would depend on the server's zone. For repeats (ADR 0014) there are
`occurrence_date` and `repeat_of` on `tasks`, and in `db/schedule-schema.ts` `task_repeats` (the rule), `task_occurrences` (occurrences
that were moved, skipped or completed ahead) and `schedule_undos`. Rows of these three go with their task. An open task has an `occurrence_date` only while it repeats. Occurrences
from before `repeats_from` are over, except those with a `moved` row. `task_repeats` also has the clock time, the zone and the start that every occurrence has unless it
was moved: the task's row cannot say that, because its current occurrence can be a moved one.

The database keeps these rules itself, whatever the code does:

- Keys between lists, tasks and tags include `user_id`, for example `(list_id, user_id)`, so a row cannot link to another
  user's row. A task's column must belong to the task's list.
- A user has at most one Inbox. Tag names are unique per user, ignoring case. Lengths and priorities have check constraints.
- A task has one kind of due date, a start only with a due date of that kind and not after it, and a zone exactly when it is timed.
  Subtasks have no dates. The years 1970 to 2099 are checked by the service only.
- A folder, list, column, parent task or repeating task that is still in use cannot be deleted: the service must move or delete what
  is in it, or clear `repeat_of`, first. Deleting a user still deletes everything they own.

A board is read by `src/modules/tasks/service/board.ts`: the first 50 open tasks and the count of every column in one go, and later pages one column
at a time. `deleteColumn` is there too, not in `lists`: it locks the list, takes the tasks out of the column and deletes the column, in one transaction (ADR 0012).
A list and its board share one order, so a card's place in a column is its place in the list.

The trash is `src/modules/trash`, without tables: `service/trash.ts` deletes, restores, deletes for good and empties, and
`service/trash-page.ts` reads pages of 50 over lists and tasks together. It opens the transaction, locks the list and the Inbox (all lists
to empty the trash), and calls the `service/in-transaction.ts` of `lists` and `tasks` (ADR 0012). Rows deleted together share a
`deletion_id`, the id of the item the user deleted. Deleting writes tasks before their subtasks, as `completeTask` does, which takes no lock on the list.

## 4. Request paths

- **Reads in the UI:** Server Components query through module services for the first load; the client then
  serves from IndexedDB and keeps it fresh through sync.
- **Writes:** the client applies the change locally (optimistic), queues a mutation, and pushes it to
  `/api/sync/push`. The server validates, applies, appends to the change log, and returns the new cursor.
- **Database driver:** `pg` with a small pool for each function instance, through Neon's pooled address. Migrations use
  the direct address in `DATABASE_URL` (ADR 0009).

## 5. Sync

Why: ADR 0003. The messages and all merge rules: `contracts/sync-protocol.md`. How fast it is: `docs/specs/005-offline-sync/speed.md`. Since
005-T4c the copy is the only way to save tasks, lists and tags; there is no switch any more. **To go back** right after that release, promote the deployment before it in Vercel:
it was built with the copy on, and has the older way of saving as a reserve. Later, revert the merge.

```mermaid
sequenceDiagram
  participant C as Device (IndexedDB)
  participant S as Server
  participant D as Postgres
  C->>C: show the change at once, keep it as waiting
  C->>S: POST /api/sync/push {userId, deviceId, changes[]}
  loop each change, in a transaction of its own
    S->>D: was this id handled before? else merge or run the action, and note the answer
    D->>D: triggers mark the rows, and number them at the commit
  end
  S-->>C: {results[], serverTime}
  C->>S: GET /api/sync/pull?userId&since=cursor
  S->>D: rows marked after the cursor, as they are now
  S-->>C: {rows[], cursor, hasMore, serverTime}
  C->>C: take over the rows, forget the changes that were answered
```

- **What changed:** `sync_changes` has one row for each synced row, with the number of its last change. Triggers write it (migration 0007), for every service. The
  number comes from `sync_counters` at the commit: nothing else is locked after it, and lower numbers never appear after higher ones.
- **Once only:** `sync_mutations` keeps the answer to each change. The same change again gets the same answer. These rows are not cleaned up yet.
- **Merging:** `field_clocks` on each synced row has the clock of each group of fields. `src/modules/sync/domain/merge.ts` decides, on the server and for what a device shows.
- **Layers:** `sync/service/push.ts` opens the transaction and takes the locks, and `apply.ts` runs one change. Each module offers a `SyncedStore`
  (`sync/domain/store.ts`) for its things. Occurrences go through the same services as on the screen, inside the transaction of the push.
- **Locks:** a push waits for other pushes of the user (an advisory lock), then locks all their lists in order, then rows. A deadlock with something else is tried again.
- **Pull:** pages of up to 500 rows and about 2 MB. A cursor that the server cannot know makes the device start again.
- **On the device** (`src/app/app/sync/`): one IndexedDB database for each user, with the rows in 64 blocks, the cursor, the outbox and what was refused. Rows and the cursor
  that came with them are stored together, and only if no other tab was faster. A first download is stored when it is whole.
- **Tabs:** a Web Lock lets one tab sync at a time, and a BroadcastChannel tells the others to read what changed. Neither is needed for the data to be right.
- **What waiting changes show** (`src/app/app/sync/predict/`): the copy with them on top, worked out anew from the confirmed rows each time, so nothing has to be taken back.
  It uses the domain functions of the server. `sync/service/prediction.integration.test.ts` compares it with what the server then makes of the same changes.
- **How the screens get it:** the page comes from the server as before. Once the copy has synced, or is complete and the server cannot be reached, `sync/take-over.ts`
  gives it to the task store in place of what the server sends (`screen/from-copy.ts` makes the same shapes), and opens `actions/action-gate.ts` for changes. `actions/actions.ts`
  names all of them, and `sync/actions/` makes them. From then on, links only change the address, and `screen/screens.tsx` shows the page for it without a request (ADR 0017).
  Only the settings, deleting for good and emptying the trash still ask the server.
- **Before there is a copy:** changes wait at the gate, in the memory of the page. If the copy cannot be opened or downloaded, or after a minute, the gate refuses all of them, so
  each one says in its own place that it was not saved and keeps what was typed. Trying one again, or the button of `sync/status/saving-notice.tsx`, tries to get the copy again.
  While something waits, the browser asks before the page closes, and signing out in another tab stops. If this page has to go all the same, because the user signed out or someone else signed in, it stays without its copy and says so. A browser that cannot keep a copy can only read: pages and
  `/api/web` still come from the server.
- **Opening without a connection** (ADR 0017): `scripts/write-service-worker.mts` writes `public/sw.js` after each build. The worker keeps the files of the app and the empty page
  `/frame`, and answers with that at `/` and under `/app` if the server does not begin to answer within four seconds. `src/app/frame/` draws itself from the copy, for the last
  user in `sync/offline/profile.ts`, and shows "You are offline" if there is no complete copy.
- **Signing out** (`sync/account/`): first save what is typed, then no tab may write any more, then send what waits or ask, then end the session, then delete the database. The
  block only counts while a tab holds the Web Lock of the sign-out, so a tab that crashes blocks nobody. `localStorage` notes how far it came, and the next page finishes it,
  also the signed-out page. A BroadcastChannel sends the other tabs away.
- **Not solved: going back to a backup of the database.** The numbers of the changes go back too. A device that is ahead starts again, but only until the server has passed its number
  again; after that it would keep rows that are gone. Before a backup is ever put back, all devices have to be made to start again (to be decided with the restore drill, section 10).
- **Depends on the order of arrival:** if a task is completed on two devices, and one of its subtasks is reopened on a third at a time between the two, the subtask ends open or completed,
  whichever change arrives last. All devices still show the same. Every direct change follows the clocks; only this effect on subtasks does not. The human
  decided on 2026-12-30 to leave it so.
- **Tests:** `sync/actions/device-actions.integration.test.ts` makes about 80 changes with the services of the server (`src/test/server-actions.ts`) and with those on the device, and compares the answers and all pages after each.
  `sync/service/simulator.integration.test.ts` lets three devices with the code of the browser change things over a network that loses, repeats and delays requests,
  while browsers are closed. `device-clock.integration.test.ts` has a device that learns only while sending that its clock is wrong.

## 6. Reminder and job pipeline (planned, Phase 5)

```mermaid
flowchart LR
  W[Write task/reminder] -->|same transaction| J[(jobs: fire_at, status)]
  T[Cloudflare cron every minute] -->|HMAC-signed POST| DSP[/api/internal/dispatch/]
  DSP -->|SELECT ... FOR UPDATE SKIP LOCKED LIMIT n| J
  DSP --> CH{channel}
  CH --> WP[Web Push]
  CH --> EM[Email via Resend]
  CH --> WH[Webhook]
  DSP -->|success| DL[(deliveries: unique job_id+channel)]
  DSP -->|failure| RT[retry with backoff + jitter]
  RT -->|max attempts| DEAD[status = dead]
```

- Jobs are written in the same transaction as the reminder (**transactional outbox**), so a crash cannot
  leave a reminder without a job.
- Delivery is **at-least-once**; a unique `(job_id, channel)` row in `deliveries` makes handlers idempotent.
- Repeating reminders schedule the next occurrence when the current one fires.
- The same pipeline delivers outgoing webhooks (Phase 7).
- Metric: delay between `fire_at` and delivery, tracked against the SLO in PLAN.md.

## 7. Public API (planned, Phase 7)

- `/api/v1/...` REST, JSON, described by an OpenAPI document generated from Zod schemas.
- Auth: personal access tokens with scopes, stored as hashes; shown once on creation.
- Cursor pagination (`?cursor=&limit=`), `Idempotency-Key` header on POST, token-bucket rate limit per token
  (state in Postgres first; move to Redis only if measurements require it).
- Webhooks: signed with HMAC-SHA256 over timestamp + body; receivers reject old timestamps (replay protection).

### Native clients

Desktop, Android and iOS are separate repos. They use the same `/api/sync` and `/api/v1` endpoints as the web
app, sign in through the server's OAuth provider flow (`contracts/auth-native.md`), and must pass the shared test
vectors in `contracts/test-vectors/`. Any change to an endpoint, sync message or merge rule is a contract change
(see `contracts/README.md`).

## 8. Integrations (planned, Phase 8)

Every integration is a thin client of `/api/v1`. No integration reads the database directly.

| Integration | Mechanism |
|---|---|
| Email-to-task | Cloudflare Email Routing → Worker → `POST /api/v1/tasks` |
| Slack | Slack app installed to own workspace; slash command + message shortcut; verify Slack request signatures |
| MCP | MCP server exposing task tools to AI assistants, authenticated by a scoped token |
| Calendar | Read-only ICS feed with a secret URL; Google Calendar API for two-way sync later |
| Gmail | Google Workspace add-on (test deployment for own account) |
| Outlook | Office add-in (sideloaded for own mailbox) |

## 9. Security

- Google OAuth via Better Auth; HTTP-only, secure, same-site session cookies.
- Tenant isolation: every service function takes `userId`. Each service runs `describeIsolation(service, cases)`
  (`src/test/tenancy.ts`) in its integration tests. User A seeds data with unique markers, then user B calls the
  function. B's result must contain neither A's id nor a marker, and A's rows must be unchanged. An exported
  function with no case fails the run.
- Signed-in e2e tests use the `signedInUser` fixture (`e2e/fixtures/auth.ts`): it saves a user in the app's
  database and adds a session cookie signed with the app's secret, so no test signs in through Google.
- Input validation with Zod at every boundary; output never includes another user's ids.
- Third-party tokens encrypted at rest (AES-GCM, key in env).
- Internal endpoints (dispatcher) require an HMAC signature from the Worker.
- Secrets only in env vars; `.env.example` lists names, never values.

## 10. Observability and operations

- Better Stack for errors (sent by the Sentry SDK to a Better Stack endpoint, see ADR 0004), logs and uptime checks.
  Structured JSON logs with request id and user id (no personal content).
- Metrics: request latency, sync push/pull latency, reminder delay, job failures, dead jobs.
- Neon branches for previews; restore drill from point-in-time recovery once per phase milestone.
- Migrations follow expand/contract so deploys never need downtime.

## 11. Open questions

Track here until each gets an ADR:

- RLS in Postgres vs application-level scoping only.
- Exact HLC encoding and where it lives: proposed in ADR 0003 and spec 005 (per field).
- Rate-limit storage once traffic exists.
- Native mobile app (React Native) for widgets and location reminders, or stay PWA-only.
