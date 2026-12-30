import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { explain, readPlan } from "./explain";
import { PAGE_QUERIES, type Target } from "./page-queries";

const id = uuidv7();
const now = new Date();
const target: Target = {
  userId: id,
  bigList: id,
  doneList: id,
  bigTag: id,
  smallTag: id,
  middle: { open: { position: "a0", id }, completed: { completedAt: now, id }, tagged: { id }, trash: { deletedAt: now, id } },
  foundIds: [id],
  trashedIds: [id],
  repeatingIds: [id],
  lastChange: { seq: 1, entity: "task", id: "00000000-0000-7000-8000-000000000001" },
  downloadedIds: ["00000000-0000-7000-8000-000000000001"],
};

/** A connection that answers every query without rows, and an explained one with a plan. */
function fakeClient() {
  const query = vi.fn<(query: string | { text: string }, params?: unknown[]) => Promise<{ rows: object[] }>>(async (query) => ({
    rows: typeof query === "string" ? [{ "QUERY PLAN": "Limit" }, { "QUERY PLAN": "  ->  Sort" }] : [],
  }));
  return { query, client: { query } as unknown as PoolClient };
}

describe("explain", () => {
  it.each(PAGE_QUERIES)("explains the one statement that the app sends, with its values: $page, $name", async ({ run, statement }) => {
    const { query, client } = fakeClient();

    expect(await explain(client, (db) => run(db, target), { analyze: true, statement })).toBe("Limit\n  ->  Sort");

    if (statement === undefined) expect(query).toHaveBeenCalledTimes(2);
    const [sent, params] = query.mock.calls[statement ?? 0];
    const [explained, explainedParams] = query.mock.calls.at(-1) ?? [];
    expect(explained).toBe(`explain (analyze, buffers) ${typeof sent === "string" ? sent : sent.text}`);
    expect(explainedParams).toEqual(params);
  });

  it("refuses work that sends no statement, or more than one", async () => {
    const { client } = fakeClient();
    await expect(explain(client, async () => {})).rejects.toThrow("got 0");
    await expect(explain(client, (db) => Promise.all([db.execute("select 1"), db.execute("select 2")]))).rejects.toThrow(
      "got 2",
    );
  });
});

describe("readPlan", () => {
  it("finds the indexes and the time", () => {
    const plan = [
      "Limit  (cost=0.41..9.10 rows=101 width=80) (actual time=0.050..0.300 rows=101 loops=1)",
      "  ->  Index Scan Backward using task_tags_pkey on task_tags  (cost=0.41..8.00 rows=9 width=16)",
      "  ->  Index Only Scan using tasks_open_idx on tasks subtasks  (cost=0.41..8.00 rows=9 width=16)",
      "  ->  Bitmap Heap Scan on tasks  (cost=0.41..8.00 rows=9 width=16)",
      "        ->  Bitmap Index Scan on tasks_search_idx  (cost=0.00..8.00 rows=9 width=0)",
      "  ->  Seq Scan on task_tags task_tags_1  (cost=0.00..8.00 rows=9 width=16)",
      "Planning Time: 0.500 ms",
      "Execution Time: 1.250 ms",
    ].join("\n");
    expect(readPlan(plan)).toEqual({
      indexes: ["task_tags_pkey", "tasks_open_idx", "tasks_search_idx"],
      scansTasks: false,
      milliseconds: 1.75,
    });
  });

  it.each(["Seq Scan on tasks  (cost=0.00", "  ->  Parallel Seq Scan on tasks parents  (cost=0.00"])(
    "sees that %j reads the whole table",
    (plan) => {
      expect(readPlan(plan)).toEqual({ indexes: [], scansTasks: true, milliseconds: undefined });
    },
  );
});
