import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isErrorTestEnabled } from "@/lib/error-test";

// POST only, so crawlers and link prefetching cannot trigger it while it is enabled.
export async function POST(): Promise<never> {
  await connection();
  if (!isErrorTestEnabled()) notFound();
  throw new Error("Daybook test error from the server (ERROR_TEST_ENABLED)");
}
