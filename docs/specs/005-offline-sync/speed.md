# 005: Offline and sync, speed

Measured on 2026-12-30 with 10,000 tasks: 3,000 with a date, 300 of them repeating. All targets of the spec are met, one of them only after a fix.

## In the browser

Production build on the laptop, with a local database and Playwright's Chromium without a window. Three runs for opening, adding and completing. The numbers are the slowest of all.
Not measured: a phone, and the live site with its longer way to the server.

| What | Target | Slowest |
|---|---|---|
| First download at 10 Mbit/s and 40 ms latency, until the copy shows (22 requests, 577 kB) | 5 s | 4.0 s |
| Adding a task during that download | 100 ms | 40 ms |
| Opening from the copy, offline: Inbox / list of 5,000 / month | 1 s | 0.27 / 0.25 / 0.28 s |
| Opening from the copy, offline: agenda with 1,228 rows | 1 s | 0.78 s |
| Opening with a connection, until the copy shows | none | 0.92 s |
| Adding a task: Inbox / list of 5,000 | 100 ms | 21 / 25 ms |
| Completing a task: Inbox / list of 5,000 | 100 ms | 21 / 22 ms |
| Changing a title: month / week / timeline | 100 ms | 35 / 19 / 21 ms |
| Changing a title: agenda with 1,228 rows | 100 ms | **170 ms before the fix, 68 ms after** |

Adding and completing: from the key or the click until the frame with the change is drawn. Changing a title: from the call that makes the change until the new title is in the page.

**The agenda.** It has a row for every overdue task, 1,107 here. After each change, all rows worked out their date text again, and changing an instant between time zones is slow.
Now `dueText`, `instantToLocal` and `todayIn` remember their last answer. A task that did not change is the same object, so its text is looked up. The rows themselves are still drawn
again each time. If more than about 1,500 tasks are overdue, this may miss 100 ms again; then the agenda needs what the lists have: only the rows that can be seen.

## In the database

Postgres 18.7 on Neon `test`, two users with 10,000 tasks each, with `pnpm speed:seed` and `pnpm speed:explain`. The slower of two runs, planning and running, without the network.
Receiving when nothing changed is the first two queries: 0.2 ms together (target 10 ms).

| Query | Indexes | Reads the whole `tasks` table | Time |
|---|---|---|---|
| Sync: number of the last change | none | no | 0.1 ms |
| Sync: what changed, when nothing did | sync_changes_seq_idx | no | 0.1 ms |
| Sync: first page of a download | sync_changes_seq_idx | no | 0.2 ms |
| Sync: tasks of that page | tasks_id_user_id_key | no | 0.5 ms |
| Sync: tags of those tasks | none | no | 0.5 ms |

`task_tags` is small here, about 4,000 rows, so Postgres reads all of it. It may use an index when the table grows. `page-queries.integration.test.ts` checks
the indexes of the first queries in every CI run, but not that of "tasks of that page": with the 4,000 tasks for each user there, reading the whole table costs about the same, and Postgres chose either.

## The simulator, for longer

200 new seeds (1001 to 1050, 2001 to 2050, 3001 to 3050, 4001 to 4050), each with three devices, one of them a day ahead, and 120 steps over a network that loses, repeats and
delays requests. All 200 ended with the same data on every device and the server. CI runs six seeds. Another one: `SYNC_SEEDS=1001,1002`.

## Plans

### Sync: number of the last change

```text
Seq Scan on sync_counters  (cost=0.00..2.16 rows=1 width=40) (actual time=0.015..0.016 rows=1.00 loops=1)
  Filter: (user_id = '01a2c7a2-97db-742c-a215-45f69164af39'::uuid)
  Rows Removed by Filter: 92
  Buffers: shared hit=1
Planning Time: 0.049 ms
Execution Time: 0.036 ms
```

### Sync: what changed, when nothing did

```text
Limit  (cost=0.41..4.43 rows=1 width=29) (actual time=0.023..0.023 rows=0.00 loops=1)
  Buffers: shared hit=5
  ->  Index Only Scan using sync_changes_seq_idx on sync_changes  (cost=0.41..4.43 rows=1 width=29) (actual time=0.022..0.022 rows=0.00 loops=1)
        Index Cond: ((user_id = '01a2c7a2-97db-742c-a215-45f69164af39'::uuid) AND (seq IS NOT NULL) AND (ROW(seq, entity, id) > ROW('1'::bigint, 'task'::text, '019c82dc-4680-7541-ae4f-f132067755cd'::uuid)))
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=5
Planning Time: 0.079 ms
Execution Time: 0.049 ms
```

### Sync: first page of a download

```text
Limit  (cost=0.41..113.28 rows=501 width=29) (actual time=0.020..0.118 rows=501.00 loops=1)
  Buffers: shared hit=12
  ->  Index Only Scan using sync_changes_seq_idx on sync_changes  (cost=0.41..2256.71 rows=10015 width=29) (actual time=0.019..0.079 rows=501.00 loops=1)
        Index Cond: ((user_id = '01a2c7a2-97db-742c-a215-45f69164af39'::uuid) AND (seq IS NOT NULL))
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=12
Planning Time: 0.078 ms
Execution Time: 0.161 ms
```

### Sync: tasks of that page

```text
Bitmap Heap Scan on tasks  (cost=563.43..1116.79 rows=236 width=250) (actual time=0.103..0.220 rows=500.00 loops=1)
  Recheck Cond: ((id = ANY ('{500 ids}'::uuid[])) AND (user_id = '01a2c7a2-97db-742c-a215-45f69164af39'::uuid))
  Heap Blocks: exact=26
  Buffers: shared hit=36
  ->  Bitmap Index Scan on tasks_id_user_id_key  (cost=0.00..562.12 rows=236 width=0) (actual time=0.092..0.092 rows=500.00 loops=1)
        Index Cond: ((id = ANY ('{500 ids}'::uuid[])) AND (user_id = '01a2c7a2-97db-742c-a215-45f69164af39'::uuid))
        Index Searches: 2
        Buffers: shared hit=10
Planning Time: 0.228 ms
Execution Time: 0.264 ms
```

### Sync: tags of those tasks

```text
Seq Scan on task_tags  (cost=1.25..112.18 rows=249 width=32) (actual time=0.024..0.268 rows=103.00 loops=1)
  Filter: ((user_id = '01a2c7a2-97db-742c-a215-45f69164af39'::uuid) AND (task_id = ANY ('{500 ids}'::uuid[])))
  Rows Removed by Filter: 4007
  Buffers: shared hit=39
Planning Time: 0.201 ms
Execution Time: 0.290 ms
```
