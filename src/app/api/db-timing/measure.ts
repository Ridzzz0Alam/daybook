// Temporary (003-T1): compares database drivers on a Vercel preview for ADR 0009. Removed before the merge.
import { neon, Pool as WebSocketPool } from "@neondatabase/serverless";
import { attachDatabasePool } from "@vercel/functions";
import { Pool as PgPool } from "pg";

type Client = { query: (text: string) => Promise<unknown>; release: () => void };
type AnyPool = { query: (text: string) => Promise<unknown>; connect: () => Promise<Client>; end: () => Promise<void> };

const FIRST_QUERIES = 10;
const WARM_QUERIES = 40;
const TRANSACTIONS = 15;

async function time(work: () => Promise<unknown>): Promise<number> {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

async function repeat(count: number, work: () => Promise<unknown>): Promise<number[]> {
  const times: number[] = [];
  for (let i = 0; i < count; i++) times.push(await time(work));
  return times;
}

function summary(times: number[]) {
  const sorted = times.toSorted((a, b) => a - b);
  const round = (ms: number) => Math.round(ms * 10) / 10;
  return {
    median: round(sorted[Math.floor(sorted.length / 2)]),
    p90: round(sorted[Math.floor(sorted.length * 0.9)]),
    max: round(sorted[sorted.length - 1]),
  };
}

async function transaction(pool: AnyPool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select 1");
    await client.query("select 2");
    await client.query("commit");
  } finally {
    client.release();
  }
}

async function measurePool(create: () => AnyPool) {
  // A new pool each time: what the first request on a cold instance pays on top of starting up.
  const first: number[] = [];
  for (let i = 0; i < FIRST_QUERIES; i++) {
    const pool = create();
    first.push(await time(() => pool.query("select 1")));
    await pool.end();
  }
  const pool = create();
  await pool.query("select 1");
  const warm = await repeat(WARM_QUERIES, () => pool.query("select 1"));
  const fourSteps = await repeat(TRANSACTIONS, () => transaction(pool));
  await pool.end();
  return { firstQuery: summary(first), warmQuery: summary(warm), transaction: summary(fourSteps) };
}

export async function measureDrivers(directUrl: string) {
  const pooled = new URL(directUrl);
  pooled.hostname = pooled.hostname.replace(/^([^.]+?)(-pooler)?\./, "$1-pooler.");
  const connectionString = pooled.href;

  const http = neon(directUrl);
  const httpFirst = await time(() => http.query("select 1"));
  const httpWarm = await repeat(WARM_QUERIES, () => http.query("select 1"));

  const pg = await measurePool(() => {
    const pool = new PgPool({ connectionString, max: 1, idleTimeoutMillis: 5000 });
    attachDatabasePool(pool);
    return pool;
  });
  const webSocket = await measurePool(() => new WebSocketPool({ connectionString, max: 1 }));
  return {
    http: { veryFirstQuery: Math.round(httpFirst * 10) / 10, warmQuery: summary(httpWarm) },
    pg,
    webSocket,
  };
}
