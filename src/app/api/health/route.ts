import { connection } from "next/server";
import { getDb } from "@/lib/db/client";
import { checkDatabase, healthResponse, pingDatabase } from "@/lib/health";

export async function GET(): Promise<Response> {
  // With Cache Components on, a GET handler can be prerendered at build time; this keeps the check per request.
  await connection();
  return healthResponse(await checkDatabase(() => pingDatabase(getDb())));
}
