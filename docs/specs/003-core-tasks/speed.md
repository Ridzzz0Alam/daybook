# 003: Core tasks, speed

Measured on 2026-12-24 on Neon `test`, with `pnpm speed:seed` and `pnpm speed:explain`. The spec's limit is 50 ms for each query.

Postgres 18.7 (70668ff2), two users with 10000 tasks each. Each query ran once before it was measured.
The time is planning and running in the database, without the network.

| Query | Indexes | Reads the whole `tasks` table | Time |
|---|---|---|---|
| List: open tasks, first page | tasks_open_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.7 ms |
| List: open tasks, from the middle | tasks_open_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.8 ms |
| List: completed tasks, first page | tasks_completed_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.6 ms |
| List: completed tasks, from the middle | tasks_completed_idx, tasks_subtasks_idx, task_tags_task_id_idx | no | 2.4 ms |
| List: number of completed tasks | tasks_completed_idx | no | 0.4 ms |
| List: open tasks of each list (sidebar) | tasks_open_idx | no | 1.1 ms |
| Board: first tasks of each column | tasks_open_idx, tasks_id_user_id_key, tasks_subtasks_idx, task_tags_task_id_idx | no | 6.0 ms |
| Board: number of tasks in each column | tasks_open_idx | no | 1.8 ms |
| Tag: tag on 1 in 200 tasks, first page | task_tags_pkey, tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.8 ms |
| Tag: tag on 1 in 10 tasks, first page | task_tags_pkey, tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.9 ms |
| Tag: tag on 1 in 10 tasks, from the middle | task_tags_pkey, tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 1.0 ms |
| Tag: number of tasks, tag on 1 in 10 | tasks_id_user_id_key | no | 1.5 ms |
| Search: word in 1 in 200 tasks | tasks_search_idx, tasks_pkey | no | 0.5 ms |
| Search: word in 4 in 100 tasks | tasks_search_idx, tasks_pkey | no | 1.4 ms |
| Search: word in every task (may read the whole table) | tasks_search_idx, tasks_pkey | no | 11.5 ms |
| Search: tasks of one page of matches | tasks_pkey, tasks_subtasks_idx, task_tags_task_id_idx | no | 0.8 ms |
| Trash: deleted tasks, first page | tasks_trash_idx | no | 0.2 ms |
| Trash: deleted tasks, from the middle | tasks_trash_idx | no | 0.2 ms |
| Trash: deleted lists | none | no | 0.1 ms |
| Trash: number of tasks deleted with each item | tasks_deletion_idx | no | 0.2 ms |

The sidebar's counts do not always use the index. When many tasks have changed since the last vacuum, Postgres reads the whole table instead,
because it would have to look up most of those rows there anyway: 2.8 ms with 3,000 changed tasks. The human accepted this on 2026-12-24. Counting each
list by its id always uses the index, but the lists must then be loaded first, which costs one more round trip.

The number of tasks with a tag read the whole table too, in 3.5 ms. It now looks the tasks up by their ids.

## Plans

### List: open tasks, first page

```text
Limit  (cost=8.71..1879.56 rows=101 width=152) (actual time=0.039..0.484 rows=101.00 loops=1)
  Buffers: shared hit=529
  ->  Nested Loop  (cost=8.71..27404.64 rows=1479 width=152) (actual time=0.038..0.475 rows=101.00 loops=1)
        Buffers: shared hit=529
        ->  Index Scan using tasks_open_idx on tasks  (cost=0.41..2794.08 rows=1479 width=104) (actual time=0.020..0.126 rows=101.00 loops=1)
              Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid))
              Index Searches: 1
              Buffers: shared hit=105
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=222
Planning Time: 0.181 ms
Execution Time: 0.539 ms
```

### List: open tasks, from the middle

```text
Limit  (cost=8.71..1905.25 rows=101 width=152) (actual time=0.046..0.536 rows=101.00 loops=1)
  Buffers: shared hit=530
  ->  Nested Loop  (cost=8.71..19762.79 rows=1052 width=152) (actual time=0.045..0.525 rows=101.00 loops=1)
        Buffers: shared hit=530
        ->  Index Scan using tasks_open_idx on tasks  (cost=0.41..2257.51 rows=1052 width=104) (actual time=0.027..0.150 rows=101.00 loops=1)
              Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid) AND (ROW("position", id) > ROW('bdJ'::text, '0195a80d-5180-75e1-87c5-64d4ae52e60c'::uuid)))
              Index Searches: 1
              Buffers: shared hit=105
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=223
Planning Time: 0.221 ms
Execution Time: 0.586 ms
```

### List: completed tasks, first page

```text
Limit  (cost=8.58..1984.29 rows=101 width=152) (actual time=0.038..0.409 rows=101.00 loops=1)
  Buffers: shared hit=456
  ->  Nested Loop  (cost=8.58..3607.89 rows=184 width=152) (actual time=0.037..0.400 rows=101.00 loops=1)
        Buffers: shared hit=456
        ->  Index Scan using tasks_completed_idx on tasks  (cost=0.28..546.13 rows=184 width=104) (actual time=0.020..0.106 rows=101.00 loops=1)
              Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941fce-4780-7475-8f03-d170490df378'::uuid))
              Index Searches: 1
              Buffers: shared hit=27
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=227
Planning Time: 0.175 ms
Execution Time: 0.450 ms
```

### List: completed tasks, from the middle

```text
Limit  (cost=420.84..562.45 rows=17 width=152) (actual time=1.826..2.072 rows=101.00 loops=1)
  Buffers: shared hit=2475
  ->  Result  (cost=420.84..562.45 rows=17 width=152) (actual time=1.825..2.062 rows=101.00 loops=1)
        Buffers: shared hit=2475
        ->  Sort  (cost=420.84..420.88 rows=17 width=120) (actual time=1.800..1.806 rows=101.00 loops=1)
              Sort Key: tasks.completed_at DESC, tasks.id
              Sort Method: top-N heapsort  Memory: 38kB
              Buffers: shared hit=2251
              ->  Nested Loop  (cost=147.76..420.49 rows=17 width=120) (actual time=0.148..1.625 rows=1000.00 loops=1)
                    Buffers: shared hit=2251
                    ->  Bitmap Heap Scan on tasks  (cost=139.45..279.01 rows=17 width=104) (actual time=0.139..0.440 rows=1000.00 loops=1)
                          Recheck Cond: (((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941fce-4780-7475-8f03-d170490df378'::uuid) AND (completed_at < '2026-11-27 20:53:00+00'::timestamp with time zone) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone) AND (deleted_at IS NULL) AND (parent_id IS NULL)) OR ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941fce-4780-7475-8f03-d170490df378'::uuid) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone) AND (id > '0197e867-b480-7278-b03f-9ed115f7c28e'::uuid) AND (deleted_at IS NULL) AND (parent_id IS NULL)))
                          Heap Blocks: exact=215
                          Buffers: shared hit=251
                          ->  BitmapOr  (cost=139.45..139.45 rows=41 width=0) (actual time=0.117..0.117 rows=0.00 loops=1)
                                Buffers: shared hit=36
                                ->  Bitmap Index Scan on tasks_completed_idx  (cost=0.00..4.74 rows=26 width=0) (actual time=0.065..0.065 rows=1000.00 loops=1)
                                      Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941fce-4780-7475-8f03-d170490df378'::uuid) AND (completed_at < '2026-11-27 20:53:00+00'::timestamp with time zone) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone))
                                      Index Searches: 1
                                      Buffers: shared hit=18
                                ->  Bitmap Index Scan on tasks_completed_idx  (cost=0.00..134.71 rows=15 width=0) (actual time=0.051..0.051 rows=1000.00 loops=1)
                                      Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941fce-4780-7475-8f03-d170490df378'::uuid) AND (completed_at IS NOT NULL) AND (completed_at <= '2026-11-27 20:53:00+00'::timestamp with time zone) AND (id > '0197e867-b480-7278-b03f-9ed115f7c28e'::uuid))
                                      Index Searches: 1
                                      Buffers: shared hit=18
                    ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=1000)
                          Buffers: shared hit=2000
                          ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=1000)
                                Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
                                Filter: (deleted_at IS NULL)
                                Index Searches: 1000
                                Buffers: shared hit=2000
        SubPlan 1
          ->  Sort  (cost=8.31..8.32 rows=1 width=16) (actual time=0.002..0.002 rows=0.22 loops=101)
                Sort Key: task_tags.tag_id
                Sort Method: quicksort  Memory: 25kB
                Buffers: shared hit=224
                ->  Index Scan using task_tags_task_id_idx on task_tags  (cost=0.28..8.30 rows=1 width=16) (actual time=0.001..0.001 rows=0.22 loops=101)
                      Index Cond: (task_id = tasks.id)
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=224
Planning Time: 0.233 ms
Execution Time: 2.140 ms
```

### List: number of completed tasks

```text
Aggregate  (cost=24.42..24.43 rows=1 width=8) (actual time=0.314..0.315 rows=1.00 loops=1)
  Buffers: shared hit=35
  ->  Index Only Scan using tasks_completed_idx on tasks  (cost=0.28..23.96 rows=184 width=0) (actual time=0.018..0.211 rows=2000.00 loops=1)
        Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941fce-4780-7475-8f03-d170490df378'::uuid))
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=35
Planning Time: 0.087 ms
Execution Time: 0.338 ms
```

### List: open tasks of each list (sidebar)

```text
GroupAggregate  (cost=0.41..813.34 rows=44 width=24) (actual time=0.110..0.976 rows=3.00 loops=1)
  Group Key: list_id
  Buffers: shared hit=77
  ->  Index Only Scan using tasks_open_idx on tasks  (cost=0.41..781.68 rows=6244 width=16) (actual time=0.021..0.590 rows=6000.00 loops=1)
        Index Cond: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
        Heap Fetches: 0
        Index Searches: 1
        Buffers: shared hit=77
Planning Time: 0.110 ms
Execution Time: 1.009 ms
```

### Board: first tasks of each column

```text
Sort  (cost=1407.39..1407.40 rows=1 width=152) (actual time=5.710..5.726 rows=255.00 loops=1)
  Sort Key: tasks."position" COLLATE "C", tasks.id
  Sort Method: quicksort  Memory: 59kB
  Buffers: shared hit=2050
  InitPlan 2
    ->  Subquery Scan on ranked  (cost=1283.89..1331.94 rows=1479 width=16) (actual time=3.691..4.308 rows=255.00 loops=1)
          Buffers: shared hit=518
          ->  WindowAgg  (cost=1283.89..1317.15 rows=1479 width=48) (actual time=3.690..4.286 rows=255.00 loops=1)
                Window: w1 AS (PARTITION BY tasks_1.column_id ORDER BY tasks_1."position", tasks_1.id ROWS UNBOUNDED PRECEDING)
                Run Condition: (row_number() OVER w1 <= '51'::bigint)
                Storage: Memory  Maximum Storage: 17kB
                Buffers: shared hit=518
                ->  Sort  (cost=1283.87..1287.57 rows=1479 width=40) (actual time=3.683..3.928 rows=5000.00 loops=1)
                      Sort Key: tasks_1.column_id, tasks_1."position" COLLATE "C", tasks_1.id
                      Sort Method: quicksort  Memory: 450kB
                      Buffers: shared hit=518
                      ->  Bitmap Heap Scan on tasks tasks_1  (cost=175.57..1206.00 rows=1479 width=40) (actual time=0.269..1.079 rows=5000.00 loops=1)
                            Recheck Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid) AND (completed_at IS NULL) AND (deleted_at IS NULL) AND (parent_id IS NULL))
                            Heap Blocks: exact=457
                            Buffers: shared hit=518
                            ->  Bitmap Index Scan on tasks_open_idx  (cost=0.00..175.20 rows=1479 width=0) (actual time=0.232..0.232 rows=5000.00 loops=1)
                                  Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid))
                                  Index Searches: 1
                                  Buffers: shared hit=61
  ->  Nested Loop  (cost=8.59..75.44 rows=1 width=152) (actual time=4.402..5.621 rows=255.00 loops=1)
        Buffers: shared hit=2050
        ->  Index Scan using tasks_id_user_id_key on tasks  (cost=0.29..58.80 rows=1 width=104) (actual time=4.373..4.850 rows=255.00 loops=1)
              Index Cond: ((id = ANY ((InitPlan 2).col1)) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
              Filter: ((deleted_at IS NULL) AND (parent_id IS NULL) AND (completed_at IS NULL) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid))
              Index Searches: 100
              Buffers: shared hit=979
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=255)
              Buffers: shared hit=510
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=255)
                    Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 255
                      Buffers: shared hit=561
Planning Time: 0.237 ms
Execution Time: 5.810 ms
```

### Board: number of tasks in each column

```text
HashAggregate  (cost=1213.39..1213.47 rows=8 width=24) (actual time=1.666..1.668 rows=5.00 loops=1)
  Group Key: column_id
  Batches: 1  Memory Usage: 32kB
  Buffers: shared hit=518
  ->  Bitmap Heap Scan on tasks  (cost=175.57..1206.00 rows=1479 width=16) (actual time=0.341..1.090 rows=5000.00 loops=1)
        Recheck Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid) AND (completed_at IS NULL) AND (deleted_at IS NULL) AND (parent_id IS NULL))
        Heap Blocks: exact=457
        Buffers: shared hit=518
        ->  Bitmap Index Scan on tasks_open_idx  (cost=0.00..175.20 rows=1479 width=0) (actual time=0.298..0.298 rows=5000.00 loops=1)
              Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (list_id = '01941f97-5900-76b4-9cf3-d95ef7bb32ff'::uuid))
              Index Searches: 1
              Buffers: shared hit=61
Planning Time: 0.107 ms
Execution Time: 1.715 ms
```

### Tag: tag on 1 in 200 tasks, first page

```text
Limit  (cost=446.13..637.72 rows=23 width=168) (actual time=0.302..0.414 rows=45.00 loops=1)
  Buffers: shared hit=402
  ->  Result  (cost=446.13..637.72 rows=23 width=168) (actual time=0.301..0.410 rows=45.00 loops=1)
        Buffers: shared hit=402
        ->  Sort  (cost=446.13..446.18 rows=23 width=136) (actual time=0.277..0.280 rows=45.00 loops=1)
              Sort Key: tasks.id DESC
              Sort Method: quicksort  Memory: 34kB
              Buffers: shared hit=267
              ->  Nested Loop  (cost=17.25..445.61 rows=23 width=136) (actual time=0.032..0.262 rows=45.00 loops=1)
                    Buffers: shared hit=267
                    ->  Nested Loop  (cost=8.95..254.19 rows=23 width=120) (actual time=0.025..0.181 rows=45.00 loops=1)
                          Buffers: shared hit=171
                          ->  Bitmap Heap Scan on task_tags  (cost=8.66..50.50 rows=25 width=16) (actual time=0.018..0.040 rows=50.00 loops=1)
                                Recheck Cond: (tag_id = '019c834a-2380-7641-870e-98513e7ab830'::uuid)
                                Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                                Heap Blocks: exact=19
                                Buffers: shared hit=21
                                ->  Bitmap Index Scan on task_tags_pkey  (cost=0.00..8.66 rows=50 width=0) (actual time=0.007..0.007 rows=50.00 loops=1)
                                      Index Cond: (tag_id = '019c834a-2380-7641-870e-98513e7ab830'::uuid)
                                      Index Searches: 1
                                      Buffers: shared hit=2
                          ->  Index Scan using tasks_pkey on tasks  (cost=0.29..8.15 rows=1 width=104) (actual time=0.003..0.003 rows=0.90 loops=50)
                                Index Cond: (id = task_tags.task_id)
                                Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                                Rows Removed by Filter: 0
                                Index Searches: 50
                                Buffers: shared hit=150
                    ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.002 rows=1.00 loops=45)
                          Buffers: shared hit=96
                          ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.13 loops=45)
                                Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 45
                      Buffers: shared hit=135
Planning:
  Buffers: shared hit=12
Planning Time: 0.321 ms
Execution Time: 0.464 ms
```

### Tag: tag on 1 in 10 tasks, first page

```text
Limit  (cost=8.87..2312.47 rows=101 width=168) (actual time=0.034..0.560 rows=101.00 loops=1)
  Buffers: shared hit=814
  ->  Nested Loop  (cost=8.87..10318.04 rows=452 width=168) (actual time=0.033..0.551 rows=101.00 loops=1)
        Buffers: shared hit=814
        ->  Nested Loop  (cost=0.57..2796.76 rows=452 width=120) (actual time=0.017..0.230 rows=101.00 loops=1)
              Buffers: shared hit=309
              ->  Index Scan Backward using task_tags_pkey on task_tags  (cost=0.28..259.01 rows=500 width=16) (actual time=0.010..0.043 rows=101.00 loops=1)
                    Index Cond: (tag_id = '019c8313-3500-759b-a505-13774d291d74'::uuid)
                    Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=6
              ->  Index Scan using tasks_pkey on tasks  (cost=0.29..5.08 rows=1 width=104) (actual time=0.002..0.002 rows=1.00 loops=101)
                    Index Cond: (id = task_tags.task_id)
                    Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                    Index Searches: 101
                    Buffers: shared hit=303
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=202
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=101)
                    Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=303
Planning:
  Buffers: shared hit=12
Planning Time: 0.311 ms
Execution Time: 0.607 ms
```

### Tag: tag on 1 in 10 tasks, from the middle

```text
Limit  (cost=8.87..2511.77 rows=101 width=168) (actual time=0.040..0.603 rows=101.00 loops=1)
  Buffers: shared hit=852
  ->  Nested Loop  (cost=8.87..4989.88 rows=201 width=168) (actual time=0.039..0.594 rows=101.00 loops=1)
        Buffers: shared hit=852
        ->  Nested Loop  (cost=0.57..1645.24 rows=201 width=120) (actual time=0.022..0.241 rows=101.00 loops=1)
              Buffers: shared hit=327
              ->  Index Scan Backward using task_tags_pkey on task_tags  (cost=0.28..204.98 rows=222 width=16) (actual time=0.012..0.045 rows=107.00 loops=1)
                    Index Cond: ((tag_id = '019c8313-3500-759b-a505-13774d291d74'::uuid) AND (task_id < '0197d818-e680-7230-bef5-38fc788ae6c3'::uuid))
                    Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                    Index Searches: 1
                    Buffers: shared hit=6
              ->  Index Scan using tasks_pkey on tasks  (cost=0.29..6.49 rows=1 width=104) (actual time=0.002..0.002 rows=0.94 loops=107)
                    Index Cond: (id = task_tags.task_id)
                    Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                    Rows Removed by Filter: 0
                    Index Searches: 107
                    Buffers: shared hit=321
        ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=101)
              Buffers: shared hit=222
              ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.20 loops=101)
                    Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                      Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                      Index Searches: 101
                      Buffers: shared hit=303
Planning:
  Buffers: shared hit=12
Planning Time: 0.331 ms
Execution Time: 0.652 ms
```

### Tag: number of tasks, tag on 1 in 10

```text
Aggregate  (cost=159.30..159.31 rows=1 width=8) (actual time=1.343..1.344 rows=1.00 loops=1)
  Buffers: shared hit=691
  InitPlan 1
    ->  Seq Scan on task_tags  (cost=0.00..100.50 rows=500 width=16) (actual time=0.011..0.226 rows=1000.00 loops=1)
          Filter: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (tag_id = '019c8313-3500-759b-a505-13774d291d74'::uuid))
          Rows Removed by Filter: 3100
          Buffers: shared hit=39
  ->  Index Scan using tasks_id_user_id_key on tasks  (cost=0.29..58.79 rows=4 width=0) (actual time=0.319..1.294 rows=900.00 loops=1)
        Index Cond: ((id = ANY ((InitPlan 1).col1)) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
        Filter: (deleted_at IS NULL)
        Rows Removed by Filter: 100
        Index Searches: 30
        Buffers: shared hit=691
Planning Time: 0.109 ms
Execution Time: 1.374 ms
```

### Search: word in 1 in 200 tasks

```text
Limit  (cost=1924.47..1924.72 rows=101 width=40) (actual time=0.186..0.192 rows=45.00 loops=1)
  Buffers: shared hit=118
  ->  Sort  (cost=1924.47..1924.92 rows=181 width=40) (actual time=0.186..0.188 rows=45.00 loops=1)
        Sort Key: ((tasks.search @@ '''passport'':*A'::tsquery)) DESC, tasks.id DESC
        Sort Method: quicksort  Memory: 28kB
        Buffers: shared hit=118
        ->  Nested Loop Left Join  (cost=23.65..1917.68 rows=181 width=40) (actual time=0.040..0.167 rows=45.00 loops=1)
              Buffers: shared hit=118
              ->  Bitmap Heap Scan on tasks  (cost=23.35..793.12 rows=181 width=168) (actual time=0.035..0.126 rows=45.00 loops=1)
                    Recheck Cond: (search @@ '''passport'':*'::tsquery)
                    Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                    Rows Removed by Filter: 55
                    Heap Blocks: exact=100
                    Buffers: shared hit=103
                    ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..23.31 rows=422 width=0) (actual time=0.023..0.023 rows=100.00 loops=1)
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
                          Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                          Index Searches: 5
                          Buffers: shared hit=15
Planning:
  Buffers: shared hit=10
Planning Time: 0.247 ms
Execution Time: 0.226 ms
```

### Search: word in 4 in 100 tasks

```text
Limit  (cost=1924.47..1924.72 rows=101 width=40) (actual time=1.051..1.064 rows=101.00 loops=1)
  Buffers: shared hit=855
  ->  Sort  (cost=1924.47..1924.92 rows=181 width=40) (actual time=1.050..1.055 rows=101.00 loops=1)
        Sort Key: ((tasks.search @@ '''invoice'':*A'::tsquery)) DESC, tasks.id DESC
        Sort Method: top-N heapsort  Memory: 39kB
        Buffers: shared hit=855
        ->  Nested Loop Left Join  (cost=23.65..1917.68 rows=181 width=40) (actual time=0.277..0.936 rows=360.00 loops=1)
              Buffers: shared hit=855
              ->  Bitmap Heap Scan on tasks  (cost=23.35..793.12 rows=181 width=168) (actual time=0.271..0.738 rows=360.00 loops=1)
                    Recheck Cond: (search @@ '''invoice'':*'::tsquery)
                    Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                    Rows Removed by Filter: 441
                    Heap Blocks: exact=792
                    Buffers: shared hit=795
                    ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..23.31 rows=422 width=0) (actual time=0.183..0.183 rows=801.00 loops=1)
                          Index Cond: (search @@ '''invoice'':*'::tsquery)
                          Index Searches: 1
                          Buffers: shared hit=3
              ->  Memoize  (cost=0.30..6.75 rows=1 width=38) (actual time=0.000..0.000 rows=0.11 loops=360)
                    Cache Key: tasks.parent_id
                    Cache Mode: logical
                    Hits: 339  Misses: 21  Evictions: 0  Overflows: 0  Memory Usage: 4kB
                    Buffers: shared hit=60
                    ->  Index Scan using tasks_pkey on tasks parents  (cost=0.29..6.74 rows=1 width=38) (actual time=0.002..0.002 rows=0.95 loops=21)
                          Index Cond: (id = tasks.parent_id)
                          Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                          Index Searches: 20
                          Buffers: shared hit=60
Planning:
  Buffers: shared hit=10
Planning Time: 0.253 ms
Execution Time: 1.104 ms
```

### Search: word in every task (may read the whole table)

```text
Limit  (cost=1924.47..1924.72 rows=101 width=40) (actual time=11.224..11.238 rows=101.00 loops=1)
  Buffers: shared hit=2443
  ->  Sort  (cost=1924.47..1924.92 rows=181 width=40) (actual time=11.223..11.229 rows=101.00 loops=1)
        Sort Key: ((tasks.search @@ '''task'':*A'::tsquery)) DESC, tasks.id DESC
        Sort Method: top-N heapsort  Memory: 39kB
        Buffers: shared hit=2443
        ->  Nested Loop Left Join  (cost=23.65..1917.68 rows=181 width=40) (actual time=1.192..7.673 rows=9000.00 loops=1)
              Buffers: shared hit=2443
              ->  Bitmap Heap Scan on tasks  (cost=23.35..793.12 rows=181 width=168) (actual time=1.186..3.908 rows=9000.00 loops=1)
                    Recheck Cond: (search @@ '''task'':*'::tsquery)
                    Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                    Rows Removed by Filter: 11000
                    Heap Blocks: exact=935
                    Buffers: shared hit=943
                    ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..23.31 rows=422 width=0) (actual time=1.112..1.112 rows=20000.00 loops=1)
                          Index Cond: (search @@ '''task'':*'::tsquery)
                          Index Searches: 1
                          Buffers: shared hit=8
              ->  Memoize  (cost=0.30..6.75 rows=1 width=38) (actual time=0.000..0.000 rows=0.11 loops=9000)
                    Cache Key: tasks.parent_id
                    Cache Mode: logical
                    Hits: 8499  Misses: 501  Evictions: 0  Overflows: 0  Memory Usage: 75kB
                    Buffers: shared hit=1500
                    ->  Index Scan using tasks_pkey on tasks parents  (cost=0.29..6.74 rows=1 width=38) (actual time=0.001..0.001 rows=1.00 loops=501)
                          Index Cond: (id = tasks.parent_id)
                          Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
                          Index Searches: 500
                          Buffers: shared hit=1500
Planning:
  Buffers: shared hit=10
Planning Time: 0.253 ms
Execution Time: 11.283 ms
```

### Search: tasks of one page of matches

```text
Nested Loop  (cost=8.59..1171.90 rows=43 width=152) (actual time=0.048..0.551 rows=100.00 loops=1)
  Buffers: shared hit=586
  ->  Index Scan using tasks_pkey on tasks  (cost=0.29..456.38 rows=43 width=104) (actual time=0.030..0.243 rows=100.00 loops=1)
        Index Cond: (id = ANY ('{100 ids}'::uuid[]))
        Filter: ((deleted_at IS NULL) AND (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid))
        Index Searches: 43
        Buffers: shared hit=186
  ->  Aggregate  (cost=8.30..8.31 rows=1 width=16) (actual time=0.001..0.001 rows=1.00 loops=100)
        Buffers: shared hit=200
        ->  Index Scan using tasks_subtasks_idx on tasks subtasks  (cost=0.28..8.30 rows=1 width=8) (actual time=0.001..0.001 rows=0.00 loops=100)
              Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (parent_id = tasks.id))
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
                Filter: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
                Index Searches: 100
                Buffers: shared hit=200
Planning Time: 0.224 ms
Execution Time: 0.595 ms
```

### Trash: deleted tasks, first page

```text
Limit  (cost=0.28..162.02 rows=50 width=78) (actual time=0.020..0.075 rows=51.00 loops=1)
  Buffers: shared hit=42
  ->  Index Scan using tasks_trash_idx on tasks  (cost=0.28..162.02 rows=50 width=78) (actual time=0.019..0.070 rows=51.00 loops=1)
        Index Cond: (user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid)
        Index Searches: 1
        Buffers: shared hit=42
Planning Time: 0.092 ms
Execution Time: 0.099 ms
```

### Trash: deleted tasks, from the middle

```text
Limit  (cost=0.28..8.30 rows=1 width=78) (actual time=0.022..0.072 rows=51.00 loops=1)
  Buffers: shared hit=43
  ->  Index Scan using tasks_trash_idx on tasks  (cost=0.28..8.30 rows=1 width=78) (actual time=0.021..0.067 rows=51.00 loops=1)
        Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (deleted_at <= '2026-11-27 20:55:00+00'::timestamp with time zone))
        Filter: ((deleted_at < '2026-11-27 20:55:00+00'::timestamp with time zone) OR (id > '0197e7f9-d780-74ca-adbd-d1e2ff7ea936'::uuid))
        Rows Removed by Filter: 1
        Index Searches: 1
        Buffers: shared hit=43
Planning Time: 0.127 ms
Execution Time: 0.098 ms
```

### Trash: deleted lists

```text
Limit  (cost=7.90..7.90 rows=1 width=28) (actual time=0.032..0.033 rows=1.00 loops=1)
  Buffers: shared hit=6
  ->  Sort  (cost=7.90..7.90 rows=1 width=28) (actual time=0.031..0.031 rows=1.00 loops=1)
        Sort Key: deleted_at DESC, id
        Sort Method: quicksort  Memory: 25kB
        Buffers: shared hit=6
        ->  Seq Scan on lists  (cost=0.00..7.89 rows=1 width=28) (actual time=0.016..0.025 rows=1.00 loops=1)
              Filter: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (deletion_id = id))
              Rows Removed by Filter: 125
              Buffers: shared hit=6
Planning Time: 0.087 ms
Execution Time: 0.055 ms
```

### Trash: number of tasks deleted with each item

```text
GroupAggregate  (cost=0.28..33.16 rows=2 width=32) (actual time=0.029..0.080 rows=50.00 loops=1)
  Group Key: deletion_id
  Buffers: shared hit=41
  ->  Index Scan using tasks_deletion_idx on tasks  (cost=0.28..33.12 rows=2 width=32) (actual time=0.024..0.064 rows=50.00 loops=1)
        Index Cond: ((user_id = '01a2a7ba-2990-716b-9c34-3870e717bc70'::uuid) AND (deletion_id = ANY ('{50 ids}'::uuid[])))
        Index Searches: 1
        Buffers: shared hit=41
Planning Time: 0.129 ms
Execution Time: 0.110 ms
```
