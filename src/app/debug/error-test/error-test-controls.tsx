import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isErrorTestEnabled } from "@/lib/error-test";
import { ErrorTestButtons } from "./error-test-buttons";

/** Second layer behind src/proxy.ts: renders the controls only while the flag is on, read per request. */
export async function ErrorTestControls() {
  await connection();
  if (!isErrorTestEnabled()) notFound();

  return (
    <>
      <p>Each button sends one test error to Better Stack.</p>
      <ErrorTestButtons />
    </>
  );
}
