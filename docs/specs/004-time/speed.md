# 004: Time, speed

Measured on 2026-12-25 on Neon `test`, with `pnpm speed:seed` and `pnpm speed:explain`. The spec's limit is 50 ms for each query, and it must use an index.

Postgres 18.7, two users with 10000 tasks each. Of those, 3000 have a date and 300 repeat, each of these with one date skipped and one moved. The dates are spread
over two years, with "today" in the middle. Each query ran once before it was measured. The time is planning and running in the database, without the network.

| Query | Indexes | Reads the whole `tasks` table | Time |
|---|---|---|---|
| Calendar: month, six weeks | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.7 ms |
| Calendar: agenda, 30 days | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.5 ms |
| Calendar: timeline, 28 days | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.6 ms |
| Calendar: week | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.1 ms |
| Calendar: three days | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.1 ms |
| Calendar: day | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.0 ms |
| Calendar: 366 days, the most in one request | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 6.7 ms |
| Calendar: overdue tasks | tasks_due_date_idx, tasks_due_at_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 5.5 ms |
| Calendar: rules of the repeating tasks | task_repeats_user_id_idx, tasks_id_user_id_key | no | 1.4 ms |
| Calendar: skipped and moved dates | task_repeats_user_id_idx | no | 0.9 ms |
| Calendar: tasks with later dates only, 300 at most | tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 2.5 ms |

- **Changed because of this:** "rules of the repeating tasks" read the whole `tasks` table in 4.5 ms. Now it looks the rows up by their ids.
- "Skipped and moved dates" used `task_occurrences_pkey` in an earlier run. That table is so small here (1200 rows) that reading all of it costs Postgres as much, so it takes one or the other.
- `src/test/speed/page-queries.integration.test.ts` checks the indexes with every CI run, on 4000 tasks for each user. Not that of
  "overdue", which finds half of all dates here, nor of the small table above: there Postgres may choose either way. `calendar.integration.test.ts` shows that the indexes fit "overdue".

## Repeats

- 365 dates in 2099 of a daily rule from 2000 take under 50 ms: `occurrences.test.ts`.
- The browser works out the later dates of repeating tasks. On the laptop, the 300 of this user take about 110 ms for six weeks (2007 dates) and about 960 ms for 366 days (25108 dates).
  Nearly all of it is changing times between zones. It happens again after each change of a task. The spec has no limit for this, and a few dozen repeating tasks are far from it.
  If it matters one day: keep the dates of tasks that did not change.

## Plans

### Calendar: month, six weeks

```text
Nested Loop  (cost=131.10..4327.04 rows=169 width=200) (actual time=0.167..1.321 rows=151.00 loops=1)
  Buffers: shared hit=1070
  ->  Bitmap Heap Scan on tasks  (cost=122.80..1514.88 rows=169 width=152) (actual time=0.145..0.627 rows=151.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-01-11'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2027-01-11 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2027-01-11'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2027-01-11 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2027-01-11'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2027-01-11 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 503
        Heap Blocks: exact=396
        Buffers: shared hit=416
        ->  BitmapOr  (cost=122.80..122.80 rows=1168 width=0) (actual time=0.097..0.097 rows=0.00 loops=1)
              Buffers: shared hit=20
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..9.23 rows=76 width=0) (actual time=0.024..0.024 rows=75.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-01-11'::date))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..9.19 rows=73 width=0) (actual time=0.009..0.009 rows=76.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2027-01-11 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.041..0.042 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.022 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=151)
        Buffers: shared hit=320
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.12 loops=151)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 151
              Buffers: shared hit=320
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.21 loops=151)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=334
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.21 loops=151)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 151
                Buffers: shared hit=334
Planning Time: 0.314 ms
Execution Time: 1.391 ms
```

### Calendar: agenda, 30 days

```text
Nested Loop  (cost=130.53..3599.25 rows=126 width=200) (actual time=0.169..1.110 rows=108.00 loops=1)
  Buffers: shared hit=882
  ->  Bitmap Heap Scan on tasks  (cost=122.23..1502.61 rows=126 width=152) (actual time=0.147..0.617 rows=108.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-30'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-30 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-30'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-30 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-30'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-30 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 509
        Heap Blocks: exact=396
        Buffers: shared hit=415
        ->  BitmapOr  (cost=122.23..122.23 rows=1126 width=0) (actual time=0.095..0.096 rows=0.00 loops=1)
              Buffers: shared hit=19
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..8.96 rows=54 width=0) (actual time=0.021..0.021 rows=54.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-30'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..8.94 rows=53 width=0) (actual time=0.010..0.010 rows=54.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-30 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.042..0.042 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.022 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=108)
        Buffers: shared hit=228
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.11 loops=108)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 108
              Buffers: shared hit=228
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.21 loops=108)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=239
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.21 loops=108)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 108
                Buffers: shared hit=239
Planning Time: 0.318 ms
Execution Time: 1.181 ms
```

### Calendar: timeline, 28 days

```text
Nested Loop  (cost=130.45..3497.51 rows=120 width=200) (actual time=0.171..1.177 rows=102.00 loops=1)
  Buffers: shared hit=856
  ->  Bitmap Heap Scan on tasks  (cost=122.15..1500.71 rows=120 width=152) (actual time=0.149..0.688 rows=102.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-28'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-28 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-28'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-28 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-28'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-28 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 509
        Heap Blocks: exact=396
        Buffers: shared hit=415
        ->  BitmapOr  (cost=122.15..122.15 rows=1120 width=0) (actual time=0.096..0.097 rows=0.00 loops=1)
              Buffers: shared hit=19
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..8.92 rows=51 width=0) (actual time=0.020..0.020 rows=50.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-28'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..8.90 rows=50 width=0) (actual time=0.010..0.010 rows=52.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-28 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.044..0.044 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.022 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=102)
        Buffers: shared hit=214
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.10 loops=102)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 102
              Buffers: shared hit=214
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.23 loops=102)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=227
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.23 loops=102)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 102
                Buffers: shared hit=227
Planning Time: 0.332 ms
Execution Time: 1.248 ms
```

### Calendar: week

```text
Nested Loop  (cost=121.42..2181.80 rows=43 width=200) (actual time=0.199..0.729 rows=24.00 loops=1)
  Buffers: shared hit=516
  ->  Bitmap Heap Scan on tasks  (cost=113.12..1466.28 rows=43 width=152) (actual time=0.170..0.565 rows=24.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-07'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-07 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-07'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-07 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-07'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-07 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 526
        Heap Blocks: exact=391
        Buffers: shared hit=410
        ->  BitmapOr  (cost=113.12..113.12 rows=1044 width=0) (actual time=0.093..0.094 rows=0.00 loops=1)
              Buffers: shared hit=19
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..4.43 rows=12 width=0) (actual time=0.018..0.018 rows=10.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-07'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..4.44 rows=13 width=0) (actual time=0.009..0.009 rows=14.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-07 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.044..0.044 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.022 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.003..0.003 rows=1.00 loops=24)
        Buffers: shared hit=52
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.002..0.002 rows=0.17 loops=24)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 24
              Buffers: shared hit=52
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.003..0.003 rows=0.25 loops=24)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=54
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.002..0.002 rows=0.25 loops=24)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 24
                Buffers: shared hit=54
Planning Time: 0.351 ms
Execution Time: 0.796 ms
```

### Calendar: three days

```text
Nested Loop  (cost=121.23..1943.72 rows=29 width=200) (actual time=0.224..0.722 rows=14.00 loops=1)
  Buffers: shared hit=469
  ->  Bitmap Heap Scan on tasks  (cost=112.93..1461.16 rows=29 width=152) (actual time=0.199..0.604 rows=14.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-03'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-03 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-03'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-03 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-03'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-03 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 526
        Heap Blocks: exact=390
        Buffers: shared hit=409
        ->  BitmapOr  (cost=112.93..112.93 rows=1030 width=0) (actual time=0.112..0.113 rows=0.00 loops=1)
              Buffers: shared hit=19
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..4.36 rows=6 width=0) (actual time=0.018..0.018 rows=2.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-03'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..4.34 rows=5 width=0) (actual time=0.026..0.026 rows=8.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-03 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.046..0.046 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.021..0.021 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.003..0.003 rows=1.00 loops=14)
        Buffers: shared hit=28
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.003..0.003 rows=0.00 loops=14)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 14
              Buffers: shared hit=28
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.004..0.004 rows=0.29 loops=14)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=32
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.002..0.002 rows=0.29 loops=14)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 14
                Buffers: shared hit=32
Planning Time: 0.340 ms
Execution Time: 0.787 ms
```

### Calendar: day

```text
Nested Loop  (cost=121.15..1841.65 rows=23 width=200) (actual time=0.210..0.619 rows=4.00 loops=1)
  Buffers: shared hit=428
  ->  Bitmap Heap Scan on tasks  (cost=112.85..1458.93 rows=23 width=152) (actual time=0.183..0.562 rows=4.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-01'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-01 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-01'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-01 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-01'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-01 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 530
        Heap Blocks: exact=389
        Buffers: shared hit=408
        ->  BitmapOr  (cost=112.85..112.85 rows=1024 width=0) (actual time=0.089..0.090 rows=0.00 loops=1)
              Buffers: shared hit=19
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..4.32 rows=3 width=0) (actual time=0.016..0.016 rows=0.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-01'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..4.31 rows=2 width=0) (actual time=0.010..0.010 rows=4.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-01 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.043..0.043 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.021..0.021 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.004..0.004 rows=1.00 loops=4)
        Buffers: shared hit=8
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.003..0.003 rows=0.00 loops=4)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 4
              Buffers: shared hit=8
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.007..0.007 rows=1.00 loops=4)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=12
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.004..0.005 rows=1.00 loops=4)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 4
                Buffers: shared hit=12
Planning Time: 0.337 ms
Execution Time: 0.688 ms
```

### Calendar: 366 days, the most in one request

```text
Nested Loop  (cost=266.39..22849.90 rows=1270 width=200) (actual time=0.225..6.255 rows=1324.00 loops=1)
  Buffers: shared hit=6177
  ->  Bitmap Heap Scan on tasks  (cost=258.09..1717.10 rows=1270 width=152) (actual time=0.205..1.217 rows=1324.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-12-01'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2027-12-01 23:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2027-12-01'::date)) OR ((due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2027-12-01 23:00:00+00'::timestamp with time zone)) OR ((start_date <= '2027-12-01'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2027-12-01 23:00:00+00'::timestamp with time zone) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 270
        Heap Blocks: exact=413
        Buffers: shared hit=445
        ->  BitmapOr  (cost=258.09..258.09 rows=2303 width=0) (actual time=0.153..0.155 rows=0.00 loops=1)
              Buffers: shared hit=32
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..76.31 rows=642 width=0) (actual time=0.064..0.064 rows=661.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-12-01'::date))
                    Index Searches: 1
                    Buffers: shared hit=9
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..76.31 rows=642 width=0) (actual time=0.032..0.032 rows=663.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at >= '2026-11-30 23:00:00+00'::timestamp with time zone) AND (due_at < '2027-12-01 23:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=9
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.034..0.034 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.023 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=7
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=1324)
        Buffers: shared hit=2812
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.12 loops=1324)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 1324
              Buffers: shared hit=2812
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.21 loops=1324)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=2920
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.21 loops=1324)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 1324
                Buffers: shared hit=2920
Planning Time: 0.320 ms
Execution Time: 6.404 ms
```

### Calendar: overdue tasks

```text
Nested Loop  (cost=158.26..17360.21 rows=950 width=200) (actual time=0.162..5.110 rows=1011.00 loops=1)
  Buffers: shared hit=4692
  ->  Bitmap Heap Scan on tasks  (cost=149.95..1552.21 rows=950 width=152) (actual time=0.137..0.847 rows=1011.00 loops=1)
        Recheck Cond: (((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date < '2026-12-01'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at <= '2026-12-01 11:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)))
        Filter: (completed_at IS NULL)
        Rows Removed by Filter: 336
        Heap Blocks: exact=255
        Buffers: shared hit=271
        ->  BitmapOr  (cost=149.95..149.95 rows=1292 width=0) (actual time=0.104..0.104 rows=0.00 loops=1)
              Buffers: shared hit=16
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..74.73 rows=645 width=0) (actual time=0.068..0.068 rows=673.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_date < '2026-12-01'::date))
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..74.75 rows=647 width=0) (actual time=0.035..0.035 rows=674.00 loops=1)
                    Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (due_at <= '2026-12-01 11:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=1011)
        Buffers: shared hit=2192
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.17 loops=1011)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 1011
              Buffers: shared hit=2192
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.20 loops=1011)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=2229
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.20 loops=1011)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 1011
                Buffers: shared hit=2229
Planning Time: 0.289 ms
Execution Time: 5.238 ms
```

### Calendar: rules of the repeating tasks

```text
Hash Join  (cost=77.44..96.48 rows=1 width=73) (actual time=0.836..0.982 rows=300.00 loops=1)
  Hash Cond: (task_repeats.task_id = tasks.id)
  Buffers: shared hit=614
  InitPlan 1
    ->  Index Scan using task_repeats_user_id_idx on task_repeats task_repeats_1  (cost=0.15..18.40 rows=300 width=16) (actual time=0.003..0.069 rows=300.00 loops=1)
          Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
          Index Searches: 1
          Buffers: shared hit=6
  ->  Index Scan using task_repeats_user_id_idx on task_repeats  (cost=0.15..18.40 rows=300 width=69) (actual time=0.008..0.065 rows=300.00 loops=1)
        Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
        Index Searches: 1
        Buffers: shared hit=6
  ->  Hash  (cost=58.84..58.84 rows=4 width=20) (actual time=0.823..0.823 rows=300.00 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 24kB
        Buffers: shared hit=608
        ->  Index Scan using tasks_id_user_id_key on tasks  (cost=0.29..58.84 rows=4 width=20) (actual time=0.111..0.775 rows=300.00 loops=1)
              Index Cond: ((id = ANY ((InitPlan 1).col1)) AND (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid))
              Filter: (deleted_at IS NULL)
              Index Searches: 131
              Buffers: shared hit=608
Planning:
  Buffers: shared hit=17
Planning Time: 0.341 ms
Execution Time: 1.036 ms
```

### Calendar: skipped and moved dates

```text
Sort  (cost=67.62..67.64 rows=10 width=55) (actual time=0.706..0.734 rows=600.00 loops=1)
  Sort Key: task_occurrences.original_date
  Sort Method: quicksort  Memory: 55kB
  Buffers: shared hit=25
  InitPlan 1
    ->  Index Scan using task_repeats_user_id_idx on task_repeats  (cost=0.15..18.40 rows=300 width=16) (actual time=0.013..0.082 rows=300.00 loops=1)
          Index Cond: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
          Index Searches: 1
          Buffers: shared hit=6
  ->  Seq Scan on task_occurrences  (cost=0.00..49.05 rows=10 width=55) (actual time=0.127..0.578 rows=600.00 loops=1)
        Filter: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (task_id = ANY ((InitPlan 1).col1)))
        Rows Removed by Filter: 602
        Buffers: shared hit=25
Planning Time: 0.106 ms
Execution Time: 0.789 ms
```

### Calendar: tasks with later dates only, 300 at most

```text
Nested Loop  (cost=8.59..3075.86 rows=128 width=200) (actual time=0.051..2.016 rows=300.00 loops=1)
  Buffers: shared hit=1816
  ->  Index Scan using tasks_pkey on tasks  (cost=0.29..945.94 rows=128 width=152) (actual time=0.030..0.774 rows=300.00 loops=1)
        Index Cond: (id = ANY ('{300 ids}'::uuid[]))
        Filter: ((deleted_at IS NULL) AND (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid))
        Index Searches: 85
        Buffers: shared hit=506
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=300)
        Buffers: shared hit=650
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.17 loops=300)
              Index Cond: ((user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 300
              Buffers: shared hit=650
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.20 loops=300)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=660
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.20 loops=300)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2ade4-62a0-75cc-9822-436a1b8ffbbb'::uuid)
                Index Searches: 300
                Buffers: shared hit=660
Planning Time: 0.367 ms
Execution Time: 2.084 ms
```
