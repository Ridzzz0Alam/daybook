import { connection } from "next/server";

/**
 * For the frequent uptime monitor: whether the app answers, without the database. Neon sleeps after five minutes without a query, and its
 * free hours do not last a month if something asks every three minutes. `/api/health` also checks the database.
 */
export async function GET(): Promise<Response> {
  // Otherwise the answer could be made at build time, and would say nothing about the functions.
  await connection();
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
