import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";
import type { Db } from "@/lib/db/client";

type Statement = { text: string; params: unknown[] };

/**
 * Runs a query of the app, and then asks Postgres how it runs exactly that SQL with the same values. With `analyze`,
 * Postgres runs it once more and measures it: what it read is then in memory already. If the query sends several
 * statements, `statement` says which one is meant, from 0.
 */
export async function explain(
  client: PoolClient,
  query: (db: Db) => Promise<unknown>,
  { analyze = false, statement: nth }: { analyze?: boolean; statement?: number } = {},
): Promise<string> {
  const statements: Statement[] = [];
  const db = drizzle({ client, logger: { logQuery: (text, params) => statements.push({ text, params }) } });
  await query(db);
  const statement = statements[nth ?? 0];
  if (!statement || (nth === undefined && statements.length > 1)) throw new Error(`Expected one statement, got ${statements.length}`);
  const { rows } = await client.query<{ "QUERY PLAN": string }>(
    `explain ${analyze ? "(analyze, buffers) " : ""}${statement.text}`,
    statement.params,
  );
  return rows.map((row) => row["QUERY PLAN"]).join("\n");
}

export type PlanFacts = {
  indexes: string[];
  /** Whether it reads the whole `tasks` table, under any alias. */
  scansTasks: boolean;
  /** Planning and running together. Not there without `analyze`. */
  milliseconds: number | undefined;
};

export function readPlan(plan: string): PlanFacts {
  const indexes = [...plan.matchAll(/Index(?: Only)? Scan(?: Backward)? using (\S+)|Bitmap Index Scan on (\S+)/g)];
  const times = ["Planning", "Execution"].map((step) => plan.match(new RegExp(`^${step} Time: ([\\d.]+) ms`, "m"))?.[1]);
  return {
    indexes: [...new Set(indexes.map(([, scan, bitmap]) => scan ?? bitmap))],
    scansTasks: /Seq Scan on tasks\b/.test(plan),
    milliseconds: times.every((time) => time !== undefined) ? times.reduce((sum, time) => sum + Number(time), 0) : undefined,
  };
}
