# 004: Time, speed

Measured on 2026-12-25 on Neon `test`, with `pnpm speed:seed` and `pnpm speed:explain`. The spec's limit is 50 ms for each query, and it must use an index.

Postgres 18.7, two users with 10000 tasks each. Of those, 3000 have a date and 300 repeat, each of these with one date skipped and one moved. The dates are spread
over two years, with "today" in the middle. Each query ran once before it was measured, and this is the slower of two runs. The time is planning and running in the database, without the network.

| Query | Indexes | Reads the whole `tasks` table | Time |
|---|---|---|---|
| Calendar: month, six weeks | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.7 ms |
| Calendar: agenda, 30 days | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.5 ms |
| Calendar: timeline, 28 days | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.6 ms |
| Calendar: week | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.2 ms |
| Calendar: three days | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.1 ms |
| Calendar: day | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.1 ms |
| Calendar: the user's settings | none | no | 0.1 ms |
| Calendar: 366 days, the most in one request | tasks_due_date_idx, tasks_due_at_idx, tasks_start_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 11.0 ms |
| Calendar: overdue tasks | tasks_due_date_idx, tasks_due_at_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 5.0 ms |
| Calendar: rules of the repeating tasks | tasks_id_user_id_key | no | 1.5 ms |
| Calendar: skipped and moved dates | none | no | 0.9 ms |
| Calendar: tasks with later dates only, 300 at most | tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 2.6 ms |

- **Changed because of this:** "rules of the repeating tasks" read the whole `tasks` table in 4.5 ms. Now it looks the rows up by their ids.
- Two tables are so small that Postgres reads all of them instead of using their primary keys: the settings (one row for each user), and the skipped and moved dates (1200 rows here).
  For the latter it did use `task_occurrences_pkey` in an earlier run. Both would use the key when they grow.
- `src/test/speed/page-queries.integration.test.ts` checks the indexes with every CI run, on 4000 tasks for each user. Not that of
  "overdue", which finds half of all dates here, nor of the small table above: there Postgres may choose either way. `calendar.integration.test.ts` shows that the indexes fit "overdue".

The queries of spec 003 were measured again with this data: 16 ms at most. Its own `speed.md` keeps the numbers from before there were dates.

All repeating tasks here are at their first date and have no end. Rules with a number of times, or with much behind them, were not measured.

## Repeats

- 365 dates in 2099 of a daily rule from 2000 take under 50 ms: `occurrences.test.ts`.
- The browser works out the later dates of repeating tasks. On the laptop, the 300 of this user take about 110 ms for six weeks (2007 dates) and about 960 ms for 366 days (25108 dates).
  Read from the code, not measured: each time is changed between zones three or four times. It happens again after each change of a task. The spec has no limit for this, and a few dozen repeating tasks are far from it.
  If it matters one day: keep the dates of tasks that did not change.

## Plans

### Calendar: month, six weeks

```text
Nested Loop  (cost=131.06..4761.19 rows=166 width=200) (actual time=0.171..1.306 rows=151.00 loops=1)
  Buffers: shared hit=1070
  ->  Bitmap Heap Scan on tasks  (cost=122.76..1998.95 rows=166 width=152) (actual time=0.149..0.647 rows=151.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-01-11'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2027-01-12 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2027-01-11'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2027-01-12 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2027-01-11'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2027-01-12 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 503
        Heap Blocks: exact=395
        Buffers: shared hit=416
        ->  BitmapOr  (cost=122.76..122.76 rows=1165 width=0) (actual time=0.100..0.101 rows=0.00 loops=1)
              Buffers: shared hit=21
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..9.18 rows=72 width=0) (actual time=0.022..0.022 rows=74.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-01-11'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..9.21 rows=74 width=0) (actual time=0.012..0.012 rows=77.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2027-01-12 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=3
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.044..0.044 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.022 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=151)
        Buffers: shared hit=320
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.12 loops=151)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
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
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 151
                Buffers: shared hit=334
Planning Time: 0.319 ms
Execution Time: 1.377 ms
```

### Calendar: agenda, 30 days

```text
Nested Loop  (cost=130.50..4033.14 rows=124 width=200) (actual time=0.161..1.132 rows=109.00 loops=1)
  Buffers: shared hit=887
  ->  Bitmap Heap Scan on tasks  (cost=122.20..1969.78 rows=124 width=152) (actual time=0.140..0.631 rows=109.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-30'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-31 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-30'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-31 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-30'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-31 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 508
        Heap Blocks: exact=395
        Buffers: shared hit=415
        ->  BitmapOr  (cost=122.20..122.20 rows=1123 width=0) (actual time=0.093..0.093 rows=0.00 loops=1)
              Buffers: shared hit=20
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..8.94 rows=53 width=0) (actual time=0.020..0.020 rows=53.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-30'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..8.93 rows=52 width=0) (actual time=0.008..0.008 rows=55.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-31 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.044..0.044 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.021..0.021 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=109)
        Buffers: shared hit=230
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.11 loops=109)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 109
              Buffers: shared hit=230
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.22 loops=109)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=242
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.22 loops=109)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 109
                Buffers: shared hit=242
Planning Time: 0.319 ms
Execution Time: 1.200 ms
```

### Calendar: timeline, 28 days

```text
Nested Loop  (cost=130.41..3913.15 rows=117 width=200) (actual time=0.164..1.173 rows=103.00 loops=1)
  Buffers: shared hit=861
  ->  Bitmap Heap Scan on tasks  (cost=122.11..1966.27 rows=117 width=152) (actual time=0.144..0.634 rows=103.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-28'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-29 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-28'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-29 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-28'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-29 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 508
        Heap Blocks: exact=395
        Buffers: shared hit=415
        ->  BitmapOr  (cost=122.11..122.11 rows=1117 width=0) (actual time=0.096..0.097 rows=0.00 loops=1)
              Buffers: shared hit=20
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..8.89 rows=49 width=0) (actual time=0.020..0.020 rows=50.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-28'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..8.89 rows=49 width=0) (actual time=0.008..0.008 rows=52.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-29 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.046..0.046 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.021..0.021 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=103)
        Buffers: shared hit=216
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.10 loops=103)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 103
              Buffers: shared hit=216
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.003..0.003 rows=0.23 loops=103)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=230
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.002..0.002 rows=0.23 loops=103)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 103
                Buffers: shared hit=230
Planning Time: 0.316 ms
Execution Time: 1.239 ms
```

### Calendar: week

```text
Nested Loop  (cost=121.41..2618.03 rows=43 width=200) (actual time=0.200..0.768 rows=24.00 loops=1)
  Buffers: shared hit=514
  ->  Bitmap Heap Scan on tasks  (cost=113.11..1902.51 rows=43 width=152) (actual time=0.172..0.598 rows=24.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-07'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-08 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-07'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-08 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-07'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-08 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 526
        Heap Blocks: exact=388
        Buffers: shared hit=408
        ->  BitmapOr  (cost=113.11..113.11 rows=1043 width=0) (actual time=0.095..0.096 rows=0.00 loops=1)
              Buffers: shared hit=20
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..4.43 rows=12 width=0) (actual time=0.019..0.019 rows=12.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-07'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..4.43 rows=12 width=0) (actual time=0.006..0.006 rows=12.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-08 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.048..0.048 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.021..0.021 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.003..0.003 rows=1.00 loops=24)
        Buffers: shared hit=52
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.002..0.002 rows=0.17 loops=24)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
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
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 24
                Buffers: shared hit=54
Planning Time: 0.332 ms
Execution Time: 0.833 ms
```

### Calendar: three days

```text
Nested Loop  (cost=121.22..2373.98 rows=29 width=200) (actual time=0.222..0.675 rows=12.00 loops=1)
  Buffers: shared hit=459
  ->  Bitmap Heap Scan on tasks  (cost=112.92..1891.42 rows=29 width=152) (actual time=0.198..0.576 rows=12.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-03'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-04 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-03'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-04 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-03'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-04 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 528
        Heap Blocks: exact=387
        Buffers: shared hit=407
        ->  BitmapOr  (cost=112.92..112.92 rows=1029 width=0) (actual time=0.106..0.107 rows=0.00 loops=1)
              Buffers: shared hit=20
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..4.34 rows=5 width=0) (actual time=0.017..0.017 rows=5.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-03'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..4.34 rows=5 width=0) (actual time=0.005..0.005 rows=5.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-04 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.045..0.045 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.038..0.038 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.003..0.003 rows=1.00 loops=12)
        Buffers: shared hit=24
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.002..0.002 rows=0.00 loops=12)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 12
              Buffers: shared hit=24
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.004..0.004 rows=0.33 loops=12)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=28
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.003..0.003 rows=0.33 loops=12)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 12
                Buffers: shared hit=28
Planning Time: 0.332 ms
Execution Time: 0.736 ms
```

### Calendar: day

```text
Nested Loop  (cost=121.14..2252.53 rows=22 width=200) (actual time=0.218..0.660 rows=4.00 loops=1)
  Buffers: shared hit=427
  ->  Bitmap Heap Scan on tasks  (cost=112.84..1886.45 rows=22 width=152) (actual time=0.190..0.598 rows=4.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-01'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-02 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-01'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-02 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2026-12-01'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2026-12-02 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 530
        Heap Blocks: exact=387
        Buffers: shared hit=407
        ->  BitmapOr  (cost=112.84..112.84 rows=1023 width=0) (actual time=0.092..0.092 rows=0.00 loops=1)
              Buffers: shared hit=20
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..4.31 rows=2 width=0) (actual time=0.017..0.017 rows=2.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2026-12-01'::date))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..4.31 rows=2 width=0) (actual time=0.005..0.005 rows=2.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2026-12-02 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=2
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.048..0.048 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.021..0.021 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.005..0.005 rows=1.00 loops=4)
        Buffers: shared hit=8
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.004..0.004 rows=0.00 loops=4)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 4
              Buffers: shared hit=8
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.007..0.007 rows=1.00 loops=4)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=12
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.005..0.005 rows=1.00 loops=4)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 4
                Buffers: shared hit=12
Planning Time: 0.332 ms
Execution Time: 0.721 ms
```

### Calendar: the user's settings

```text
Seq Scan on user_settings  (cost=0.00..1.10 rows=1 width=9) (actual time=0.015..0.016 rows=1.00 loops=1)
  Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
  Rows Removed by Filter: 9
  Buffers: shared hit=1
Planning Time: 0.064 ms
Execution Time: 0.040 ms
```

### Calendar: 366 days, the most in one request

```text
Nested Loop  (cost=266.33..23580.64 rows=1266 width=200) (actual time=0.234..8.777 rows=1324.00 loops=1)
  Buffers: shared hit=6176
  ->  Bitmap Heap Scan on tasks  (cost=258.03..2514.40 rows=1266 width=152) (actual time=0.211..1.265 rows=1324.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-12-01'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2027-12-02 00:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (deleted_at IS NULL) AND ((start_date IS NOT NULL) OR (start_at IS NOT NULL))))
        Filter: (((due_date >= '2026-12-01'::date) AND (due_date <= '2027-12-01'::date)) OR ((due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2027-12-02 00:00:00+00'::timestamp with time zone)) OR ((start_date <= '2027-12-01'::date) AND (due_date >= '2026-12-01'::date)) OR ((start_at < '2027-12-02 00:00:00+00'::timestamp with time zone) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone)))
        Rows Removed by Filter: 270
        Heap Blocks: exact=412
        Buffers: shared hit=444
        ->  BitmapOr  (cost=258.03..258.03 rows=2299 width=0) (actual time=0.158..0.160 rows=0.00 loops=1)
              Buffers: shared hit=32
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..76.29 rows=641 width=0) (actual time=0.066..0.066 rows=660.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date >= '2026-12-01'::date) AND (due_date <= '2027-12-01'::date))
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..76.27 rows=639 width=0) (actual time=0.035..0.036 rows=664.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at >= '2026-12-01 00:00:00+00'::timestamp with time zone) AND (due_at < '2027-12-02 00:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.035..0.035 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
              ->  Bitmap Index Scan on tasks_start_idx  (cost=0.00..52.10 rows=510 width=0) (actual time=0.022..0.022 rows=534.00 loops=1)
                    Index Cond: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=8
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.003..0.003 rows=1.00 loops=1324)
        Buffers: shared hit=2812
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.003..0.003 rows=0.12 loops=1324)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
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
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 1324
                Buffers: shared hit=2920
Planning Time: 0.419 ms
Execution Time: 10.627 ms
```

### Calendar: overdue tasks

```text
Nested Loop  (cost=158.28..17926.53 rows=952 width=200) (actual time=0.154..4.637 rows=1009.00 loops=1)
  Buffers: shared hit=4682
  ->  Bitmap Heap Scan on tasks  (cost=149.98..2085.25 rows=952 width=152) (actual time=0.131..0.809 rows=1009.00 loops=1)
        Recheck Cond: (((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date < '2026-12-01'::date) AND (deleted_at IS NULL)) OR ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at <= '2026-12-01 11:00:00+00'::timestamp with time zone) AND (deleted_at IS NULL)))
        Filter: (completed_at IS NULL)
        Rows Removed by Filter: 336
        Heap Blocks: exact=255
        Buffers: shared hit=271
        ->  BitmapOr  (cost=149.98..149.98 rows=1294 width=0) (actual time=0.097..0.098 rows=0.00 loops=1)
              Buffers: shared hit=16
              ->  Bitmap Index Scan on tasks_due_date_idx  (cost=0.00..74.74 rows=646 width=0) (actual time=0.062..0.062 rows=673.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_date < '2026-12-01'::date))
                    Index Searches: 1
                    Buffers: shared hit=7
              ->  Bitmap Index Scan on tasks_due_at_idx  (cost=0.00..74.76 rows=648 width=0) (actual time=0.035..0.035 rows=672.00 loops=1)
                    Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (due_at <= '2026-12-01 11:00:00+00'::timestamp with time zone))
                    Index Searches: 1
                    Buffers: shared hit=9
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=1009)
        Buffers: shared hit=2188
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.17 loops=1009)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 1009
              Buffers: shared hit=2188
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.20 loops=1009)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=2223
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.20 loops=1009)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 1009
                Buffers: shared hit=2223
Planning Time: 0.276 ms
Execution Time: 4.761 ms
```

### Calendar: rules of the repeating tasks

```text
Hash Join  (cost=85.85..112.17 rows=1 width=73) (actual time=0.942..1.050 rows=300.00 loops=1)
  Hash Cond: (task_repeats.task_id = tasks.id)
  Buffers: shared hit=840
  InitPlan 1
    ->  Seq Scan on task_repeats task_repeats_1  (cost=0.00..25.54 rows=300 width=16) (actual time=0.005..0.054 rows=300.00 loops=1)
          Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
          Rows Removed by Filter: 303
          Buffers: shared hit=18
  ->  Seq Scan on task_repeats  (cost=0.00..25.54 rows=300 width=69) (actual time=0.019..0.063 rows=300.00 loops=1)
        Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
        Rows Removed by Filter: 303
        Buffers: shared hit=18
  ->  Hash  (cost=60.26..60.26 rows=4 width=20) (actual time=0.918..0.919 rows=300.00 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 24kB
        Buffers: shared hit=822
        ->  Index Scan using tasks_id_user_id_key on tasks  (cost=0.41..60.26 rows=4 width=20) (actual time=0.126..0.872 rows=300.00 loops=1)
              Index Cond: ((id = ANY ((InitPlan 1).col1)) AND (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid))
              Filter: (deleted_at IS NULL)
              Index Searches: 153
              Buffers: shared hit=822
Planning:
  Buffers: shared hit=19
Planning Time: 0.315 ms
Execution Time: 1.143 ms
```

### Calendar: skipped and moved dates

```text
Sort  (cost=84.75..84.78 rows=10 width=55) (actual time=0.700..0.727 rows=600.00 loops=1)
  Sort Key: task_occurrences.original_date
  Sort Method: quicksort  Memory: 55kB
  Buffers: shared hit=47
  InitPlan 1
    ->  Seq Scan on task_repeats  (cost=0.00..25.54 rows=300 width=16) (actual time=0.013..0.068 rows=300.00 loops=1)
          Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
          Rows Removed by Filter: 303
          Buffers: shared hit=18
  ->  Seq Scan on task_occurrences  (cost=0.00..59.05 rows=10 width=55) (actual time=0.127..0.574 rows=600.00 loops=1)
        Filter: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (task_id = ANY ((InitPlan 1).col1)))
        Rows Removed by Filter: 602
        Buffers: shared hit=47
Planning Time: 0.104 ms
Execution Time: 0.781 ms
```

### Calendar: tasks with later dates only, 300 at most

```text
Nested Loop  (cost=8.59..3121.90 rows=128 width=200) (actual time=0.092..2.104 rows=300.00 loops=1)
  Buffers: shared hit=1911
  ->  Index Scan using tasks_pkey on tasks  (cost=0.29..991.98 rows=128 width=152) (actual time=0.068..0.831 rows=300.00 loops=1)
        Index Cond: (id = ANY ('{300 ids}'::uuid[]))
        Filter: ((deleted_at IS NULL) AND (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid))
        Index Searches: 136
        Buffers: shared hit=601
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=300)
        Buffers: shared hit=650
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.17 loops=300)
              Index Cond: ((user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid) AND (parent_id = tasks.id))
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
                Filter: (user_id = '01a2adee-9869-72c9-aa78-9490963968c3'::uuid)
                Index Searches: 300
                Buffers: shared hit=660
Planning Time: 0.421 ms
Execution Time: 2.177 ms
```
