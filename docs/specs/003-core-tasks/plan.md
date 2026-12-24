# 003: Core tasks, plan

- **Status:** approved by human, 2026-12-22
- **Spec:** ./spec.md

## Approach

Three modules own the data, and a fourth coordinates them:

| Module | Owns | May import |
|---|---|---|
| `lists` | folders, lists (with the Inbox), board columns | `auth` schema |
| `tags` | tags | `auth` schema |
| `tasks` | tasks, subtasks, `task_tags`, search | `lists` and `tags` |
| `trash` | no tables: delete, restore, delete for good, trash page | `lists` and `tasks` |

`task_tags` moves from `tags` (ARCHITECTURE.md, section 2) to `tasks`: a tag page needs tasks and their tags in one
query, and only the owning module may query a table.

**Transactions (ADR 0009, 0012).** The client changes from Neon HTTP to a connection pool, so that a use case can read,
decide and write in one transaction. When a transaction crosses modules (deleting a list with its tasks), the
coordinating service opens it and passes it to the other modules' service functions.

**Order (ADR 0010).** Each task has a `position`, a short text key that sorts between its neighbours' keys. A move sends
"after task X", "before task X", "at the start" or "at the end", never a key. The server locks the list row, reads the neighbour, and
writes one new key. The lock makes two simultaneous moves take turns, so they cannot get the same key. Neighbours include
completed and deleted tasks, so reopening or restoring a task never causes a clash either.

**Lists on screen.** The server renders the first page of a list. The client keeps the loaded tasks in one store, renders
only the visible rows, and gets further pages from a `GET` route handler. Changes go through server actions. The client
applies a change at once and rolls it back with a message if the action fails. The store sends
changes one at a time, which keeps quick moves in order (Next.js alone does not when the address changes meanwhile, found in T6).
Next.js also queues server actions, which is why pages are not loaded through them.

**Trash.** Deleting sets `deleted_at` and `deletion_id`, the id of the item the user deleted. A deleted list and the tasks
that went with it share one `deletion_id`. So restoring means "everything with this `deletion_id`", the trash page
shows rows whose `deletion_id` is their own id, and tasks deleted earlier keep theirs and are not touched.

Deleting a list for good must not take those earlier tasks with it, although they still hold its `list_id`. In the same
transaction, before the list row goes, they move to the top of the Inbox with `column_id` null, and stay in the trash.
A subtask among them whose parent is being deleted for good also gets `parent_id` null.

**Search (ADR 0011).** Postgres full-text search on a generated column, with title words weighted above notes.

**Delivery.** T1 to T6 give usable lists and tasks on production. Then come order (T7), trash (T8), tags (T9), search
(T10), the board (T11) and the speed proof (T12). No delete button appears before T8.

## Modules and files affected

- `src/lib/db/client.ts`: the pool, plus a `Db` type that a transaction also satisfies. `src/test/global-setup.ts` and
  `test-database.ts` follow. `src/modules/auth/service/auth.ts`: `transaction: true`.
- `src/modules/{lists,tasks,tags,trash}/`: `domain/`, `service/`, `db/` (`trash` has no `db/`).
- `src/app/app/`: shell with sidebar; `lists/[listId]`, `tags/[tagId]`, `search`, `trash`. `/app` shows the Inbox.
  `ui.md` (T0) confirms the routes, and opens a task as `?task=<id>` on them.
- `src/app/api/web/`: `GET` handlers for further pages.
- `scripts/seed-tasks.mts`: the 10,000-task seed. Refuses to run unless the target is the Neon `test` branch.
- Docs: ARCHITECTURE.md (modules, data model, drivers, no separate checklist items), AGENTS.md (module list), DEVLOG.

New dependencies, each added in the task that needs it, at a version old enough for pnpm's release-age rule:

| Package | Why | Task |
|---|---|---|
| `pg`, `@types/pg`, `@vercel/functions` | pooled connections with transactions, closed before Vercel suspends a function | T1 |
| `@tanstack/react-virtual` | render only the visible rows | T6 |
| `fractional-indexing` | the position keys; small, no dependencies, public domain | T3 |
| `@hello-pangea/dnd` | dragging by mouse, touch and keyboard, with screen reader messages | T7 |

## Data changes

Two migrations, both only adding things (expand only, ADR 0005). The first is hand-written SQL: the `unaccent`
extension and a text search configuration `daybook`. The second creates all tables, so later tasks change no schema.

Every table has `id uuid pk` (UUIDv7), `user_id uuid not null references users on delete cascade`, `created_at` and
`updated_at`, except `task_tags`. Keys between our tables include `user_id`, for example `(list_id, user_id)` →
`lists (id, user_id)`, so the database itself refuses a task in another user's list.

- `folders`: `name`, `position`.
- `lists`: `name`, `position`, `folder_id null`, `is_inbox`, `view` (`list` or `board`), `deleted_at`, `deletion_id`.
  Unique `(user_id) where is_inbox`: a second Inbox is impossible, also with two tabs.
- `list_columns`: `list_id`, `name`, `position`.
- `tasks`: `list_id`, `parent_id null`, `column_id null`, `title`, `notes` (default empty), `priority smallint` (0 to 3),
  `position`, `completed_at`, `deleted_at`, `deletion_id`, `search tsvector` (generated). A column must belong to the
  task's list, by foreign key. The key to `lists` does not cascade: deleting a list that still has tasks fails, so a
  forgotten task is an error and not a silent loss. There is no `status`: `completed_at` says it. Date columns come in Phase 3.
- `tags`: `name`; unique `(user_id, lower(name))`.
- `task_tags`: `tag_id`, `task_id`, `user_id`; primary key `(tag_id, task_id)`.

`position` uses `collate "C"`, because the keys sort by byte. Length limits are check constraints as well as Zod rules.

| Index on `tasks` | For |
|---|---|
| `(user_id, list_id, position, id)` where open, not deleted, no parent | a list page, a board |
| `(user_id, list_id, completed_at desc, id)` where completed, not deleted, no parent | the "Completed" section |
| `(user_id, list_id, position)` | neighbours for a move |
| `(user_id, parent_id, position)` where `parent_id` is not null | subtasks |
| `(user_id, deleted_at desc, id)` where `deletion_id = id` | trash (`lists` has the same) |
| `(user_id, deletion_id)` where deleted | restoring or deleting for good everything that was deleted together |
| GIN `(search)` | search |
| `task_tags (task_id)`, and its primary key | a task's tags, a tag's tasks |

Tried on 2026-12-22 on Neon `test` (Postgres 18), with 20,000 rows for two users in temporary tables, rolled back:

| Query | Plan | Time in the database |
|---|---|---|
| List page of 100, from the middle | index scan | 0.3 ms |
| Completed page of 100 | index scan | 0.5 ms |
| Neighbour for a move | index-only scan | 0.1 ms |
| Trash page of 50 | index-only scan | 0.1 ms |
| Search matching 392 tasks | bitmap scan on the GIN index | 1.4 ms |
| Search matching all 9,800 live tasks | sequential scan | 8.4 ms |

The last row is why the spec now allows a scan there: when most rows match, an index only adds work. T12 repeats this on
the real tables. The tag page was not tried, nor the subtask and `deletion_id` indexes in their
current form, which came from the review.

## API changes

No public API, so `contracts/` does not change. Internal only:

- **Server actions** for every change. Each checks the session, validates with Zod and calls one service function.
- **`GET /api/web/...`** for further pages of a list, its completed tasks, a tag, a search and the trash. Keyset
  cursors: "after this position and id", never an offset. 401 when signed out.
- **Results:** `{ ok: true, ... }` or `{ ok: false, error }`, where `error` is `invalid` (with field names) or `not_found`.
  Another user's id and an unknown id both give `not_found`.
- **New task ids come from the browser** (`uuidv7()`), so a retried "add" does not create a second task. If the id
  already exists for another user, the answer is `not_found` and nothing is stored.

## System design concepts used

- **Relational modelling:** composite foreign keys that make cross-user links impossible.
- **Composite and partial indexes**, proven with `EXPLAIN ANALYZE`.
- **Fractional indexing:** one row written for each move, against renumbering the list.
- **Pessimistic locking** of one list row, against retrying on conflict.
- **Keyset pagination**, against `OFFSET`, which skips or repeats rows when the list changes.
- **Soft deletes** with a shared deletion id. Phase 4 turns them into tombstones.
- **Full-text search** with a generated column and a GIN index.
- **Optimistic UI** with rollback, and **list virtualisation**.
- **Connection pooling** in serverless functions.

## Risks and edge cases

- **Driver choice.** From the developer's laptop to Neon `test`: HTTP 31 ms per query, WebSocket 138 ms to connect and
  then 33 ms, a four-step transaction 133 ms. That distance dominates; Vercel runs next to the database. T1 measures on
  a Vercel preview before deciding (ADR 0009).
- **Dragging in a virtualised list** is the hardest UI part. `@hello-pangea/dnd` documents virtual lists, keyboard use and
  React 19, but its last release is from February 2025. T7 starts with a trial on 5,000 tasks. If it fails the spec's
  criteria, the fallback is `@dnd-kit/react`, which is active but not yet at 1.0. The trial passed (DEVLOG), so the fallback was not needed. "Move up", "Move down" and "Move to"
  menu items are built either way.
- **Position keys grow** when many moves hit the same gap. T4 tests 1,000 such moves and records the longest key. No
  clean-up of long keys is built.
- **Deadlocks:** a move between two lists locks both, always in id order.
- **A move and a page load at once:** the client's store is keyed by task id, so a task that comes twice shows once.
- **Search input** is split on spaces, ASCII punctuation in a word becomes spaces (T11a), and each word is quoted before
  Postgres parses it. Tried with quotes, backslashes,
  `:*`, `&`, `<->` and brackets: no errors. A search with no words left returns nothing. Titles and notes refuse the NUL
  character, which Postgres cannot store.
- **Search finds word beginnings, not middles:** "voice" does not find "invoice".
- **Adding an extension on production** happens in the migration. The same role could do it on `test`.
- **`notes` in list pages:** pages do not include notes. The task detail loads them.

## Test strategy

- **Unit:** name, title and notes rules; search input to query; move targets; the client store (add, move, roll back,
  merge pages without duplicates).
- **Integration (Neon `test`):**
  - Every service function, including `not_found` for another user's ids, and `describeIsolation` for every export.
  - Order: 1,000 moves into one gap; two moves at once into the same place; a move writes one task row.
  - All or nothing: a forced failure halfway through deleting a list, moving a task with subtasks, and restoring.
  - Two Inbox creations at once. Paging to the end while tasks change.
  - Trash: every restore rule in the spec, as a table of cases.
- **E2E (Playwright, production build):** add, edit, complete, reorder by mouse and by keyboard, failed move, board,
  tags, search, undo, restore, empty trash. Layout, dragging and the main path of each feature run at 360px and desktop
  width; the other tests run at one size.
- **Speed (T12):** seeded data, recorded plans, row count in the page and frame times while dragging. The frame check
  runs by hand on the developer's laptop, not in CI, where timing is unreliable.
- **By hand:** a screen reader pass on list, board and drag.

## ADRs

All accepted with this plan. In 0009, T1's measurements still settle the driver:

- 0009: pooled Postgres connections. Replaces 0007's expected choice of driver.
- 0010: fractional indexing with a lock on the list.
- 0011: Postgres full-text search, language-neutral.
- 0012: transactions across modules.
