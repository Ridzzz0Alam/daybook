import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";

export type DbStatus = "ok" | "unreachable";

/**
 * Long enough for Neon to wake a suspended compute (usually well under a second), short enough that an
 * uptime monitor gets a 503 instead of hanging.
 */
export const DB_CHECK_TIMEOUT_MS = 3000;

export function pingDatabase(db: Db): PromiseLike<unknown> {
  return db.execute(sql`select 1`);
}

/** Runs the ping and reports "unreachable" if it throws, rejects, or does not settle within the timeout. */
export async function checkDatabase(
  ping: () => PromiseLike<unknown>,
  timeoutMs: number = DB_CHECK_TIMEOUT_MS,
): Promise<DbStatus> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  try {
    const answered = Promise.resolve()
      .then(ping)
      .then(() => "ok" as const);
    const outcome = await Promise.race([answered, timedOut]);
    if (outcome === "timeout") {
      console.error(`Health check: database did not answer within ${timeoutMs} ms`);
      return "unreachable";
    }
    return "ok";
  } catch (error) {
    // Only the message: the full error object can carry driver internals we do not want in logs.
    console.error(`Health check: database ping failed: ${error instanceof Error ? error.message : "unknown error"}`);
    return "unreachable";
  } finally {
    clearTimeout(timer);
  }
}

export function healthResponse(db: DbStatus): Response {
  const healthy = db === "ok";
  return Response.json(
    { status: healthy ? "ok" : "error", db },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
