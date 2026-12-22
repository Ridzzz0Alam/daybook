import { connection } from "next/server";
import { getEnv } from "@/lib/env";
import { measureDrivers } from "./measure";

const instanceStart = Date.now();
let requests = 0;

// Temporary (003-T1): answers on Vercel previews only. Returns timings and nothing else.
export async function GET(): Promise<Response> {
  await connection();
  if (process.env.VERCEL_ENV !== "preview") return new Response(null, { status: 404 });
  requests += 1;
  const timings = await measureDrivers(getEnv().DATABASE_URL);
  return Response.json(
    {
      region: process.env.VERCEL_REGION,
      requestOnThisInstance: requests,
      instanceAgeMs: Date.now() - instanceStart,
      ...timings,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
