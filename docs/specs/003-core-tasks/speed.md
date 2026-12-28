# 003: Core tasks, speed

Measured on 2026-12-24 on Neon `test`, with `pnpm speed:seed` and `pnpm speed:explain`. The spec's limit is 50 ms for each query.

Postgres 18.7 (70668ff2), two users with 10000 tasks each. Each query ran once before it was measured.
The time is planning and running in the database, without the network.

| Query | Indexes | Reads the whole `tasks` table | Time |
|---|---|---|---|
| List: open tasks, first page | tasks_open_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.8 ms |
| List: open tasks, from the middle | tasks_open_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.9 ms |
| List: completed tasks, first page | tasks_completed_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.6 ms |
| List: completed tasks, from the middle | tasks_completed_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 2.5 ms |
| List: number of completed tasks | tasks_completed_idx | no | 0.5 ms |
| List: open tasks of each list (sidebar) | tasks_open_idx | no | 1.1 ms |
| Board: first tasks of each column | tasks_open_idx, tasks_id_user_id_key, tasks_subtasks_idx, task_tags_task_id_idx | no | 6.5 ms |
| Board: number of tasks in each column | tasks_open_idx | no | 1.9 ms |
| Tag: tag on 1 in 200 tasks, first page | task_tags_pkey, tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.9 ms |
| Tag: tag on 1 in 10 tasks, first page | task_tags_pkey, tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.0 ms |
| Tag: tag on 1 in 10 tasks, from the middle | task_tags_pkey, tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.1 ms |
| Tag: number of tasks, tag on 1 in 10 | tasks_id_user_id_key | no | 1.8 ms |
| Search: word in 1 in 200 tasks | tasks_search_idx, tasks_pkey | no | 0.6 ms |
| Search: word in 4 in 100 tasks | tasks_search_idx, tasks_pkey | no | 1.5 ms |
| Search: word in every task (may read the whole table) | tasks_search_idx, tasks_pkey | no | 12.6 ms |
| Search: tasks of one page of matches | tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.9 ms |
| Trash: deleted tasks, first page | tasks_trash_idx | no | 0.2 ms |
| Trash: deleted tasks, from the middle | tasks_trash_idx | no | 0.3 ms |
| Trash: deleted lists | lists_trash_idx | no | 0.1 ms |
| Trash: number of tasks deleted with each item | tasks_deletion_idx | no | 0.3 ms |

## Frames while dragging

Measured on 2026-12-28 on the developer's laptop (Core i7-1265U, Iris Xe, 60 Hz, plugged in, nothing else running): a production build with
the copy on the device, a visible window of Playwright's Chromium, and simulated mouse movement. The list had 5,000 open and 5,000 completed
tasks, the board 5,000 open tasks in six columns, 4,000 of them in one. Each drag was picking up, moving, scrolling at the edge and dropping.
The spec's limit is 50 ms for each frame, and 200 task rows in the page.

| Window | Runs of each | List: longest frame | List: rows | Board: longest frame | Board: cards |
|---|---|---|---|---|---|
| 1280px | 3 | 17.5 ms, without the two exceptions below | 35 | 17.4 ms | 60 |
| 1900px | 3 | 17.4 ms | 37 | 33.4 ms | 66 |
| 2560px | 3 | 33.4 ms | 45 | 17.5 ms | 85 |

Two exceptions, accepted by the human on 2026-12-28:

- **The first pick-up ever in a new browser profile takes one frame of 67 to 100 ms**, every time. It is the same with 5 tasks as with 5,000, so it
  does not come from the length of the list. A recording shows Chrome's graphics process busy with drawing meanwhile, and no script of Daybook. Chrome
  keeps the result in the profile: after a restart the first pick-up took 34 ms at most (12 of 12). That fits the preparing of shaders for the lifted row.
- **One frame of 133 ms while scrolling, in 1 of 24 list runs** (1280px). No script was running, and it did not come back in 14 more runs with a
  recording. The cause is not known.

## Plans

### List: open tasks, first page

```text
Limit  (cost=8.71..1879.48 rows=101 width=192) (actual time=0.037..0.500 rows=101.00 loops=1)
  Buffers: shared hit=529
  ->  Nested Loop  (cost=8.71..27310.76 rows=1474 width=192) (actual time=0.036..0.491 rows=101.00 loops=1)
        Buffers: shared hit=529
        ->  Index Scan using tasks_open_idx on tasks  (cost=0.41..2783.40 rows=1474 width=144) (actual time=0.018..0.138 rows=101.00 loops=1)
              Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid))
              Index Searches: 1
              Buffers: shared hit=105
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                    Filter: (deleted_at IS NULL)
                    Index Searches: 101
                    Buffers: shared hit=202
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.20 loops=101)
                Sort Key: task_tags.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=222
                ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.20 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=222
Planning Time: 0.198 ms
Execution Time: 0.558 ms
```

### List: open tasks, from the middle

```text
Limit  (cost=8.71..1905.18 rows=101 width=192) (actual time=0.048..0.546 rows=101.00 loops=1)
  Buffers: shared hit=530
  ->  Nested Loop  (cost=8.71..19630.56 rows=1045 width=192) (actual time=0.047..0.537 rows=101.00 loops=1)
        Buffers: shared hit=530
        ->  Index Scan using tasks_open_idx on tasks  (cost=0.41..2241.76 rows=1045 width=144) (actual time=0.028..0.170 rows=101.00 loops=1)
              Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid) AND (ROW("position", id) > ROW('bdJ'::text, '0195a80d-5180-74c0-a997-510193d1b65c'::uuid)))
              Index Searches: 1
              Buffers: shared hit=105
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                    Filter: (deleted_at IS NULL)
                    Index Searches: 101
                    Buffers: shared hit=202
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.21 loops=101)
                Sort Key: task_tags.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=223
                ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.21 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=223
Planning Time: 0.269 ms
Execution Time: 0.597 ms
```

### List: completed tasks, first page

```text
Limit  (cost=8.58..1985.06 rows=101 width=192) (actual time=0.044..0.394 rows=101.00 loops=1)
  Buffers: shared hit=455
  ->  Nested Loop  (cost=8.58..3589.72 rows=183 width=192) (actual time=0.043..0.385 rows=101.00 loops=1)
        Buffers: shared hit=455
        ->  Index Scan using tasks_completed_idx on tasks  (cost=0.28..544.60 rows=183 width=144) (actual time=0.023..0.083 rows=101.00 loops=1)
              Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941fce-4780-77b3-b337-09d68dc644cf'::uuid))
              Index Searches: 1
              Buffers: shared hit=26
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                    Filter: (deleted_at IS NULL)
                    Index Searches: 101
                    Buffers: shared hit=202
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.001..0.001 rows=0.25 loops=101)
                Sort Key: task_tags.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=227
                ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.25 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=227
Planning Time: 0.207 ms
Execution Time: 0.442 ms
```

### List: completed tasks, from the middle

```text
Limit  (cost=420.85..562.46 rows=17 width=192) (actual time=1.999..2.175 rows=101.00 loops=1)
  Buffers: shared hit=2475
  ->  Result  (cost=420.85..562.46 rows=17 width=192) (actual time=1.998..2.166 rows=101.00 loops=1)
        Buffers: shared hit=2475
        ->  Sort  (cost=420.85..420.90 rows=17 width=160) (actual time=1.974..1.980 rows=101.00 loops=1)
              Sort Key: tasks.completed_at DESC, tasks.id
              Sort Method: top-N heapsort  Memory: 38kB
              Buffers: shared hit=2251
              ->  Nested Loop  (cost=147.76..420.51 rows=17 width=160) (actual time=0.146..1.774 rows=1000.00 loops=1)
                    Buffers: shared hit=2251
                    ->  Bitmap Heap Scan on tasks  (cost=139.45..279.02 rows=17 width=144) (actual time=0.137..0.488 rows=1000.00 loops=1)
                          Recheck Cond: (((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941fce-4780-77b3-b337-09d68dc644cf'::uuid) AND (completed_at < '2026-11-27 20:53:00+00'::timestamp with time zone) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone) AND (deleted_at IS NULL) AND (parent_id IS NULL)) OR ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941fce-4780-77b3-b337-09d68dc644cf'::uuid) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone) AND (id > '0197e867-b480-7103-a1ca-b4c9ccfe53ce'::uuid) AND (deleted_at IS NULL) AND (parent_id IS NULL)))
                          Heap Blocks: exact=215
                          Buffers: shared hit=251
                          ->  BitmapOr  (cost=139.45..139.45 rows=41 width=0) (actual time=0.114..0.114 rows=0.00 loops=1)
                                Buffers: shared hit=36
                                ->  Bitmap Index Scan on tasks_completed_idx  (cost=0.00..4.74 rows=26 width=0) (actual time=0.063..0.063 rows=1000.00 loops=1)
                                      Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941fce-4780-77b3-b337-09d68dc644cf'::uuid) AND (completed_at < '2026-11-27 20:53:00+00'::timestamp with time zone) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone))
                                      Index Searches: 1
                                      Buffers: shared hit=18
                                ->  Bitmap Index Scan on tasks_completed_idx  (cost=0.00..134.71 rows=15 width=0) (actual time=0.050..0.050 rows=1000.00 loops=1)
                                      Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941fce-4780-77b3-b337-09d68dc644cf'::uuid) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone) AND (id > '0197e867-b480-7103-a1ca-b4c9ccfe53ce'::uuid))
                                      Index Searches: 1
                                      Buffers: shared hit=18
                    ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=1000)
                          Buffers: shared hit=2000
                          ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=1000)
                                Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                                Filter: (deleted_at IS NULL)
                                Index Searches: 1000
                                Buffers: shared hit=2000
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.001..0.001 rows=0.22 loops=101)
                Sort Key: task_tags.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=224
                ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.22 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=224
Planning Time: 0.258 ms
Execution Time: 2.247 ms
```

### List: number of completed tasks

```text
Aggregate  (cost=24.40..24.41 rows=1 width=8) (actual time=0.322..0.322 rows=1.00 loops=1)
  Buffers: shared hit=35
  ->  Index Only Scan using tasks_completed_idx on tasks  (cost=0.28..23.94 rows=183 width=0) (actual time=0.022..0.216 rows=2000.00 loops=1)
        Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941fce-4780-77b3-b337-09d68dc644cf'::uuid))
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=35
Planning Time: 0.108 ms
Execution Time: 0.351 ms
```

### List: open tasks of each list (sidebar)

```text
GroupAggregate  (cost=0.41..813.58 rows=75 width=24) (actual time=0.102..0.967 rows=3.00 loops=1)
  Group Key: list_id
  Buffers: shared hit=77
  ->  Index Only Scan using tasks_open_idx on tasks  (cost=0.41..781.63 rows=6241 width=16) (actual time=0.018..0.578 rows=6000.00 loops=1)
        Index Cond: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=77
Planning Time: 0.106 ms
Execution Time: 0.991 ms
```

### Board: first tasks of each column

```text
Sort  (cost=1408.38..1408.39 rows=1 width=192) (actual time=6.171..6.187 rows=255.00 loops=1)
  Sort Key: tasks."position" COLLATE "C", tasks.id
  Sort Method: quicksort  Memory: 59kB
  Buffers: shared hit=2051
  InitPlan 2
    ->  Subquery Scan on ranked  (cost=1284.87..1332.75 rows=1474 width=16) (actual time=4.073..4.674 rows=255.00 loops=1)
          Buffers: shared hit=519
          ->  WindowAgg  (cost=1284.87..1318.01 rows=1474 width=48) (actual time=4.071..4.651 rows=255.00 loops=1)
                Window: w1 AS (PARTITION BY tasks_1.column_id ORDER BY tasks_1."position", tasks_1.id ROWS UNBOUNDED PRECEDING)
                Run Condition: (row_number() OVER w1 <= '51'::bigint)
                Storage: Memory  Maximum Storage: 17kB
                Buffers: shared hit=519
                ->  Sort  (cost=1284.85..1288.53 rows=1474 width=40) (actual time=4.061..4.290 rows=5000.00 loops=1)
                      Sort Key: tasks_1.column_id, tasks_1."position" COLLATE "C", tasks_1.id
                      Sort Method: quicksort  Memory: 450kB
                      Buffers: shared hit=519
                      ->  Bitmap Heap Scan on tasks tasks_1  (cost=175.52..1207.27 rows=1474 width=40) (actual time=0.290..1.192 rows=5000.00 loops=1)
                            Recheck Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid) AND (completed_at IS NULL) AND (deleted_at IS NULL) AND (parent_id IS NULL))
                            Heap Blocks: exact=458
                            Buffers: shared hit=519
                            ->  Bitmap Index Scan on tasks_open_idx  (cost=0.00..175.15 rows=1474 width=0) (actual time=0.252..0.252 rows=5000.00 loops=1)
                                  Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid))
                                  Index Searches: 1
                                  Buffers: shared hit=61
  ->  Nested Loop  (cost=8.59..75.62 rows=1 width=192) (actual time=4.781..6.075 rows=255.00 loops=1)
        Buffers: shared hit=2051
        ->  Index Scan using tasks_id_user_id_key on tasks  (cost=0.29..58.98 rows=1 width=144) (actual time=4.747..5.285 rows=255.00 loops=1)
              Index Cond: ((id = ANY ((InitPlan 2).col1)) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
              Filter: ((deleted_at IS NULL) AND (parent_id IS NULL) AND (completed_at IS NULL) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid))
              Index Searches: 90
              Buffers: shared hit=980
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=255)
              Buffers: shared hit=510
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=255)
                    Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                    Filter: (deleted_at IS NULL)
                    Index Searches: 255
                    Buffers: shared hit=510
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.001..0.001 rows=0.20 loops=255)
                Sort Key: task_tags.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=561
                ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.20 loops=255)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 255
                      Buffers: shared hit=561
Planning Time: 0.276 ms
Execution Time: 6.264 ms
```

### Board: number of tasks in each column

```text
HashAggregate  (cost=1214.64..1214.72 rows=8 width=24) (actual time=1.686..1.688 rows=5.00 loops=1)
  Group Key: column_id
  Batches: 1  Memory Usage: 32kB
  Buffers: shared hit=519
  ->  Bitmap Heap Scan on tasks  (cost=175.52..1207.27 rows=1474 width=16) (actual time=0.305..1.116 rows=5000.00 loops=1)
        Recheck Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid) AND (completed_at IS NULL) AND (deleted_at IS NULL) AND (parent_id IS NULL))
        Heap Blocks: exact=458
        Buffers: shared hit=519
        ->  Bitmap Index Scan on tasks_open_idx  (cost=0.00..175.15 rows=1474 width=0) (actual time=0.268..0.268 rows=5000.00 loops=1)
              Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (list_id = '01941f97-5900-7270-9845-e401200de8e8'::uuid))
              Index Searches: 1
              Buffers: shared hit=61
Planning Time: 0.127 ms
Execution Time: 1.738 ms
```

### Tag: tag on 1 in 200 tasks, first page

```text
Limit  (cost=446.13..637.72 rows=23 width=208) (actual time=0.315..0.430 rows=45.00 loops=1)
  Buffers: shared hit=403
  ->  Result  (cost=446.13..637.72 rows=23 width=208) (actual time=0.314..0.425 rows=45.00 loops=1)
        Buffers: shared hit=403
        ->  Sort  (cost=446.13..446.18 rows=23 width=176) (actual time=0.305..0.308 rows=45.00 loops=1)
              Sort Key: tasks.id DESC
              Sort Method: quicksort  Memory: 34kB
              Buffers: shared hit=268
              ->  Nested Loop  (cost=17.25..445.61 rows=23 width=176) (actual time=0.036..0.289 rows=45.00 loops=1)
                    Buffers: shared hit=268
                    ->  Nested Loop  (cost=8.95..254.19 rows=23 width=160) (actual time=0.028..0.204 rows=45.00 loops=1)
                          Buffers: shared hit=172
                          ->  Bitmap Heap Scan on task_tags  (cost=8.66..50.50 rows=25 width=16) (actual time=0.020..0.043 rows=50.00 loops=1)
                                Recheck Cond: (tag_id = '019c834a-2380-743b-aa03-06342dcff0a5'::uuid)
                                Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                                Heap Blocks: exact=19
                                Buffers: shared hit=22
                                ->  Bitmap Index Scan on task_tags_pkey  (cost=0.00..8.66 rows=50 width=0) (actual time=0.009..0.009 rows=50.00 loops=1)
                                      Index Cond: (tag_id = '019c834a-2380-743b-aa03-06342dcff0a5'::uuid)
                                      Index Searches: 1
                                      Buffers: shared hit=3
                          ->  Index Scan using tasks_pkey on tasks  (cost=0.29..8.15 rows=1 width=144) (actual time=0.003..0.003 rows=0.90 loops=50)
                                Index Cond: (id = task_tags.task_id)
                                Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                                Rows Removed by Filter: 0
                                Index Searches: 50
                                Buffers: shared hit=150
                    ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=45)
                          Buffers: shared hit=96
                          ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.13 loops=45)
                                Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                                Filter: (deleted_at IS NULL)
                                Index Searches: 45
                                Buffers: shared hit=96
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=45)
                Sort Key: task_tags_1.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=135
                ->  Index Scan using task_tags_task_id_idx on task_tags task_tags_1  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=45)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 45
                      Buffers: shared hit=135
Planning:
  Buffers: shared hit=18
Planning Time: 0.371 ms
Execution Time: 0.488 ms
```

### Tag: tag on 1 in 10 tasks, first page

```text
Limit  (cost=8.87..2311.48 rows=101 width=208) (actual time=0.035..0.565 rows=101.00 loops=1)
  Buffers: shared hit=814
  ->  Nested Loop  (cost=8.87..10313.62 rows=452 width=208) (actual time=0.034..0.556 rows=101.00 loops=1)
        Buffers: shared hit=814
        ->  Nested Loop  (cost=0.57..2792.34 rows=452 width=160) (actual time=0.017..0.229 rows=101.00 loops=1)
              Buffers: shared hit=309
              ->  Index Scan Backward using task_tags_pkey on task_tags  (cost=0.28..258.89 rows=499 width=16) (actual time=0.010..0.043 rows=101.00 loops=1)
                    Index Cond: (tag_id = '019c8313-3500-72fc-b08b-3a71a21e964c'::uuid)
                    Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=6
              ->  Index Scan using tasks_pkey on tasks  (cost=0.29..5.08 rows=1 width=144) (actual time=0.002..0.002 rows=1.00 loops=101)
                    Index Cond: (id = task_tags.task_id)
                    Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                    Index Searches: 101
                    Buffers: shared hit=303
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                    Filter: (deleted_at IS NULL)
                    Index Searches: 101
                    Buffers: shared hit=202
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=101)
                Sort Key: task_tags_1.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=303
                ->  Index Scan using task_tags_task_id_idx on task_tags task_tags_1  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=303
Planning:
  Buffers: shared hit=18
Planning Time: 0.359 ms
Execution Time: 0.620 ms
```

### Tag: tag on 1 in 10 tasks, from the middle

```text
Limit  (cost=8.87..2511.71 rows=101 width=208) (actual time=0.044..0.629 rows=101.00 loops=1)
  Buffers: shared hit=852
  ->  Nested Loop  (cost=8.87..4989.76 rows=201 width=208) (actual time=0.043..0.620 rows=101.00 loops=1)
        Buffers: shared hit=852
        ->  Nested Loop  (cost=0.57..1645.12 rows=201 width=160) (actual time=0.025..0.258 rows=101.00 loops=1)
              Buffers: shared hit=327
              ->  Index Scan Backward using task_tags_pkey on task_tags  (cost=0.28..204.86 rows=222 width=16) (actual time=0.013..0.050 rows=107.00 loops=1)
                    Index Cond: ((tag_id = '019c8313-3500-72fc-b08b-3a71a21e964c'::uuid) AND (task_id < '0197d818-e680-7407-a743-027f5559b8a3'::uuid))
                    Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=6
              ->  Index Scan using tasks_pkey on tasks  (cost=0.29..6.49 rows=1 width=144) (actual time=0.002..0.002 rows=0.94 loops=107)
                    Index Cond: (id = task_tags.task_id)
                    Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                    Rows Removed by Filter: 0
                    Index Searches: 107
                    Buffers: shared hit=321
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=222
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.20 loops=101)
                    Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
                    Filter: (deleted_at IS NULL)
                    Index Searches: 101
                    Buffers: shared hit=222
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=1.00 loops=101)
                Sort Key: task_tags_1.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=303
                ->  Index Scan using task_tags_task_id_idx on task_tags task_tags_1  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=303
Planning:
  Buffers: shared hit=18
Planning Time: 0.379 ms
Execution Time: 0.685 ms
```

### Tag: number of tasks, tag on 1 in 10

```text
Aggregate  (cost=159.63..159.64 rows=1 width=8) (actual time=1.609..1.610 rows=1.00 loops=1)
  Buffers: shared hit=710
  InitPlan 1
    ->  Seq Scan on task_tags  (cost=0.00..100.65 rows=499 width=16) (actual time=0.016..0.253 rows=1000.00 loops=1)
          Filter: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (tag_id = '019c8313-3500-72fc-b08b-3a71a21e964c'::uuid))
          Rows Removed by Filter: 3110
          Buffers: shared hit=39
  ->  Index Scan using tasks_id_user_id_key on tasks  (cost=0.29..58.97 rows=4 width=0) (actual time=0.354..1.560 rows=900.00 loops=1)
        Index Cond: ((id = ANY ((InitPlan 1).col1)) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
        Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL))
        Rows Removed by Filter: 100
        Index Searches: 46
        Buffers: shared hit=710
Planning Time: 0.138 ms
Execution Time: 1.647 ms
```

### Search: word in 1 in 200 tasks

```text
Limit  (cost=1931.52..1931.77 rows=101 width=40) (actual time=0.228..0.234 rows=45.00 loops=1)
  Buffers: shared hit=118
  ->  Sort  (cost=1931.52..1931.97 rows=181 width=40) (actual time=0.228..0.230 rows=45.00 loops=1)
        Sort Key: ((tasks.search @@ '''passport'':*A'::tsquery)) DESC, tasks.id DESC
        Sort Method: quicksort  Memory: 28kB
        Buffers: shared hit=118
        ->  Nested Loop Left Join  (cost=23.66..1924.73 rows=181 width=40) (actual time=0.044..0.208 rows=45.00 loops=1)
              Buffers: shared hit=118
              ->  Bitmap Heap Scan on tasks  (cost=23.36..793.46 rows=181 width=168) (actual time=0.039..0.163 rows=45.00 loops=1)
                    Recheck Cond: (search @@ '''passport'':*'::tsquery)
                    Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                    Rows Removed by Filter: 55
                    Heap Blocks: exact=100
                    Buffers: shared hit=103
                    ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..23.31 rows=423 width=0) (actual time=0.025..0.025 rows=100.00 loops=1)
                          Index Cond: (search @@ '''passport'':*'::tsquery)
                          Index Searches: 1
                          Buffers: shared hit=3
              ->  Memoize  (cost=0.30..6.75 rows=1 width=38) (actual time=0.001..0.001 rows=0.11 loops=45)
                    Cache Key: tasks.parent_id
                    Cache Mode: logical
                    Hits: 39  Misses: 6  Evictions: 0  Overflows: 0  Memory Usage: 1kB
                    Buffers: shared hit=15
                    ->  Index Scan using tasks_pkey on tasks parents  (cost=0.29..6.74 rows=1 width=38) (actual time=0.003..0.003 rows=0.83 loops=6)
                          Index Cond: (id = tasks.parent_id)
                          Filter: ((deleted_at IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                          Index Searches: 5
                          Buffers: shared hit=15
Planning:
  Buffers: shared hit=10
Planning Time: 0.288 ms
Execution Time: 0.276 ms
```

### Search: word in 4 in 100 tasks

```text
Limit  (cost=1931.52..1931.77 rows=101 width=40) (actual time=1.161..1.174 rows=101.00 loops=1)
  Buffers: shared hit=856
  ->  Sort  (cost=1931.52..1931.97 rows=181 width=40) (actual time=1.160..1.165 rows=101.00 loops=1)
        Sort Key: ((tasks.search @@ '''invoice'':*A'::tsquery)) DESC, tasks.id DESC
        Sort Method: top-N heapsort  Memory: 39kB
        Buffers: shared hit=856
        ->  Nested Loop Left Join  (cost=23.66..1924.73 rows=181 width=40) (actual time=0.233..1.046 rows=360.00 loops=1)
              Buffers: shared hit=856
              ->  Bitmap Heap Scan on tasks  (cost=23.36..793.46 rows=181 width=168) (actual time=0.228..0.838 rows=360.00 loops=1)
                    Recheck Cond: (search @@ '''invoice'':*'::tsquery)
                    Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                    Rows Removed by Filter: 441
                    Heap Blocks: exact=793
                    Buffers: shared hit=796
                    ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..23.31 rows=423 width=0) (actual time=0.168..0.168 rows=801.00 loops=1)
                          Index Cond: (search @@ '''invoice'':*'::tsquery)
                          Index Searches: 1
                          Buffers: shared hit=3
              ->  Memoize  (cost=0.30..6.75 rows=1 width=38) (actual time=0.000..0.000 rows=0.11 loops=360)
                    Cache Key: tasks.parent_id
                    Cache Mode: logical
                    Hits: 339  Misses: 21  Evictions: 0  Overflows: 0  Memory Usage: 4kB
                    Buffers: shared hit=60
                    ->  Index Scan using tasks_pkey on tasks parents  (cost=0.29..6.74 rows=1 width=38) (actual time=0.003..0.003 rows=0.95 loops=21)
                          Index Cond: (id = tasks.parent_id)
                          Filter: ((deleted_at IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                          Index Searches: 20
                          Buffers: shared hit=60
Planning:
  Buffers: shared hit=10
Planning Time: 0.300 ms
Execution Time: 1.217 ms
```

### Search: word in every task (may read the whole table)

```text
Limit  (cost=1931.52..1931.77 rows=101 width=40) (actual time=12.223..12.236 rows=101.00 loops=1)
  Buffers: shared hit=2445
  ->  Sort  (cost=1931.52..1931.97 rows=181 width=40) (actual time=12.221..12.227 rows=101.00 loops=1)
        Sort Key: ((tasks.search @@ '''task'':*A'::tsquery)) DESC, tasks.id DESC
        Sort Method: top-N heapsort  Memory: 39kB
        Buffers: shared hit=2445
        ->  Nested Loop Left Join  (cost=23.66..1924.73 rows=181 width=40) (actual time=1.297..8.661 rows=9000.00 loops=1)
              Buffers: shared hit=2445
              ->  Bitmap Heap Scan on tasks  (cost=23.36..793.46 rows=181 width=168) (actual time=1.290..4.410 rows=9000.00 loops=1)
                    Recheck Cond: (search @@ '''task'':*'::tsquery)
                    Filter: ((deleted_at IS NULL) AND (repeat_of IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                    Rows Removed by Filter: 11000
                    Heap Blocks: exact=937
                    Buffers: shared hit=945
                    ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..23.31 rows=423 width=0) (actual time=1.215..1.215 rows=20000.00 loops=1)
                          Index Cond: (search @@ '''task'':*'::tsquery)
                          Index Searches: 1
                          Buffers: shared hit=8
              ->  Memoize  (cost=0.30..6.75 rows=1 width=38) (actual time=0.000..0.000 rows=0.11 loops=9000)
                    Cache Key: tasks.parent_id
                    Cache Mode: logical
                    Hits: 8499  Misses: 501  Evictions: 0  Overflows: 0  Memory Usage: 75kB
                    Buffers: shared hit=1500
                    ->  Index Scan using tasks_pkey on tasks parents  (cost=0.29..6.74 rows=1 width=38) (actual time=0.002..0.002 rows=1.00 loops=501)
                          Index Cond: (id = tasks.parent_id)
                          Filter: ((deleted_at IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
                          Index Searches: 500
                          Buffers: shared hit=1500
Planning:
  Buffers: shared hit=10
Planning Time: 0.278 ms
Execution Time: 12.283 ms
```

### Search: tasks of one page of matches

```text
Nested Loop  (cost=8.59..1179.37 rows=43 width=192) (actual time=0.051..0.575 rows=100.00 loops=1)
  Buffers: shared hit=565
  ->  Index Scan using tasks_pkey on tasks  (cost=0.29..463.85 rows=43 width=144) (actual time=0.031..0.269 rows=100.00 loops=1)
        Index Cond: (id = ANY ('{100 ids}'::uuid[]))
        Filter: ((deleted_at IS NULL) AND (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid))
        Index Searches: 21
        Buffers: shared hit=165
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=100)
        Buffers: shared hit=200
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=100)
              Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (parent_id = tasks.id))
              Filter: (deleted_at IS NULL)
              Index Searches: 100
              Buffers: shared hit=200
  SubPlan 1
    ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.001..0.001 rows=0.00 loops=100)
          Sort Key: task_tags.tag_id
          Sort Method: quicksort  Memory: 25kB
          Buffers: shared hit=200
          ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.00 loops=100)
                Index Cond: (task_id = tasks.id)
                Filter: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
                Index Searches: 100
                Buffers: shared hit=200
Planning Time: 0.265 ms
Execution Time: 0.619 ms
```

### Trash: deleted tasks, first page

```text
Limit  (cost=0.28..161.58 rows=50 width=78) (actual time=0.023..0.085 rows=51.00 loops=1)
  Buffers: shared hit=42
  ->  Index Scan using tasks_trash_idx on tasks  (cost=0.28..161.58 rows=50 width=78) (actual time=0.022..0.080 rows=51.00 loops=1)
        Index Cond: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
        Index Searches: 1
        Buffers: shared hit=42
Planning Time: 0.109 ms
Execution Time: 0.112 ms
```

### Trash: deleted tasks, from the middle

```text
Limit  (cost=0.28..8.30 rows=1 width=78) (actual time=0.025..0.078 rows=51.00 loops=1)
  Buffers: shared hit=43
  ->  Index Scan using tasks_trash_idx on tasks  (cost=0.28..8.30 rows=1 width=78) (actual time=0.024..0.073 rows=51.00 loops=1)
        Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (deleted_at <= '2026-11-27 20:55:00+00'::timestamp with time zone))
        Filter: ((deleted_at < '2026-11-27 20:55:00+00'::timestamp with time zone) OR (id > '0197e7f9-d780-73ea-9995-2b72e277386c'::uuid))
        Rows Removed by Filter: 1
        Index Searches: 1
        Buffers: shared hit=43
Planning Time: 0.144 ms
Execution Time: 0.107 ms
```

### Trash: deleted lists

```text
Limit  (cost=0.26..8.28 rows=1 width=28) (actual time=0.018..0.019 rows=1.00 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using lists_trash_idx on lists  (cost=0.26..8.28 rows=1 width=28) (actual time=0.017..0.018 rows=1.00 loops=1)
        Index Cond: (user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid)
        Index Searches: 1
        Buffers: shared hit=3
Planning Time: 0.087 ms
Execution Time: 0.043 ms
```

### Trash: number of tasks deleted with each item

```text
GroupAggregate  (cost=0.28..33.15 rows=2 width=32) (actual time=0.034..0.094 rows=50.00 loops=1)
  Group Key: deletion_id
  Buffers: shared hit=41
  ->  Index Scan using tasks_deletion_idx on tasks  (cost=0.28..33.12 rows=2 width=32) (actual time=0.027..0.078 rows=50.00 loops=1)
        Index Cond: ((user_id = '01a2a92e-cf98-70c9-9088-e2581c9c9ac9'::uuid) AND (deletion_id = ANY ('{50 ids}'::uuid[])))
        Index Searches: 1
        Buffers: shared hit=41
Planning Time: 0.154 ms
Execution Time: 0.128 ms
```
