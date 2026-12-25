# 005: Offline and sync, plan

- **Status:** approved by human, 2026-12-25
- **Spec:** ./spec.md

## Approach

**The server decides, the device predicts (ADR 0003).** The browser already keeps what the server confirmed apart from the changes that are still being
saved, and shows the second applied to the first (`TaskStore`). We keep that idea and move both parts into IndexedDB. So a device never has to
merge: it takes over what the server says and applies its waiting changes again on top.

```
user changes something
  -> outbox (IndexedDB) -> shown at once
  -> push: the server merges, in one transaction for each change
  -> pull: rows that changed since the cursor -> confirmed copy -> the change leaves the outbox
```

**Two kinds of change.**

| Kind | Examples | Merged by |
|---|---|---|
| Fields | title, notes, priority, completed, dates with the repeat rule, place, trash, tag on or off | the later one wins, for each field or group of fields |
| Actions | complete or skip an occurrence, change a rule from a date on, delete a column | our services, with rules of their own |

An action touches several rows that must fit together, so the server runs it with the code of phases 2 and 3. It names what it was meant for, such as
the date of the occurrence. If that is over already, it changes nothing.

**Later and earlier.** Each change has a hybrid logical clock (HLC): the device's time, a counter, and the device's id. A device that has seen a change
always makes later ones, even if its clock is behind. If a clock is more than five minutes ahead, the server uses its own time instead.

**What changed since.** Each user has a counter. Every transaction takes the next number for the rows it changed, as the last thing before the commit. A device
asks for all rows above its number. The counter is locked until the commit is done, so numbers become visible in order. A plain `bigserial` would
not do that: number 8 can be committed before 7, and a device that read 8 would never see 7.

**Notes that collide.** A change of notes says which version it started from. If the server has another one, both were written without knowing
of each other, and the text that loses is stored as an earlier version of the task.

## Data changes (migration 0007, all additions)

| Table | Holds |
|---|---|
| `sync_counters` | one row for each user: the last number, and the latest clock that counted |
| `sync_changes` | one row for each synced row, by user, kind and id: its last number. If the row itself is not there, it is gone. It does not grow with the number of edits |
| `sync_mutations` | the id of each change that was handled, with its result, also which tag a new one became |
| `note_versions` | text of notes that lost, until dismissed |
| `field_clocks jsonb` on tasks, lists, folders, columns and tags | the HLC of each field; empty for existing rows, which counts as the oldest |

Database triggers mark rows in `sync_changes`, once for each statement, and give them their number at the commit. A service that is added later cannot forget it. The cost is logic that
is not visible in the TypeScript, so `src/modules/sync/AGENTS.md` says it, and a test writes to every synced table and expects a number.

## API changes

- `POST /api/sync/push` and `GET /api/sync/pull`, as in `contracts/sync-protocol.md`, with the session cookie, Zod and limits on size.
- Contract changes, all in drafts (0.x): actions next to `upsert`, groups of fields, `folder` and `column` as kinds, versions of notes, the rule for clocks
  that are ahead, "the trash wins".
- The server actions for tasks, lists and tags go away at the end. Settings and deleting for good keep theirs.

## In the browser

- `src/app/app/sync/`: the database on the device, the outbox, and the engine that pushes and pulls. One tab does it for all (Web Locks), and tells the
  others (BroadcastChannel). It runs after a change, when the page becomes visible or gets a connection, and every minute while visible.
- `TaskStore` gets lists, folders, columns and tags too, so everything on the screen comes from one place.
- The first visit still gets its page from the server, as fast as now, while the copy is downloaded.

**Opening without a connection.** The Next.js guide for our version says that its own offline support does not cover loading a page, and that this
needs a service worker. Ours stores the files of the app and one empty frame without user data, and answers any `/app` address with that frame when the
server cannot be reached. The page then draws itself from the device. T1 tries this first, in a throwaway branch, because it is the part we know least.

## Dependencies

- `idb` (about 1.2 kB): IndexedDB with promises. By hand, it is easy to get transactions wrong.
- `fake-indexeddb`, for tests only.
- Service worker: our own small file, or Serwist. The trial in T1 decides, and says why.

## System design concepts used

Local-first, optimistic UI, change log with a cursor, idempotency keys, field-level last-write-wins, hybrid logical clocks, tombstones, eventual
consistency, a transactional counter in place of a sequence.

## Risks and edge cases

| Risk | What we do |
|---|---|
| Lost or doubled changes | the simulator below, before anything of it goes live |
| Deadlocks between the counter and the locks on lists | the counter is locked last, at the commit; a push first waits for other pushes, then locks all lists in order; a retry for the rest |
| The app is stuck on an old version in the service worker | file names have a hash, the worker checks for updates, and there is a tested way to switch it off |
| The browser deletes the copy to save space | ask for permanent storage; the server still has everything that was sent. The rules of Safari are checked in T1 |
| Polling keeps the free database awake and uses function calls | only while visible; we compare with the free limits in T3 |
| 10,000 tasks in memory make changes slow | measured in T6; the dates of repeating tasks are already known to cost time |
| Something goes wrong after the release | reading from the device goes live only in T4, when all parts are there |

## Test strategy

- **Simulator (the centre of this phase):** two or three devices and the real server code, with random changes, and requests that are lost,
  repeated, late or in another order. At the end all must hold the same. Each failure prints its seed, so it can be repeated. It runs in CI.
- Unit: HLC and merge with the shared cases, and random ones with `fast-check`.
- Integration: every kind of change, isolation between users, all tables noted by the triggers, numbers in order with parallel transactions.
- e2e: opening offline, changes offline and then online, two browsers, two tabs, signing out with waiting changes, a new version of the app.

## ADRs

- 0003, local-first sync: rewritten with the decisions above, proposed.
- 0017, the copy on the device and opening offline: after the trial in T1.
