import { z } from "zod";
import { CONTRACTS_VERSION, ENTITIES } from "@/modules/sync/domain/protocol";
import type { Change } from "./device-db";

const VERSION = "Daybook-Contracts-Version";

/** After this, the request counts as lost. It may still arrive, which does no harm. */
const TIMEOUT_MS = 30_000;

const rowSchema = z.union([
  z.object({ entity: z.enum(ENTITIES), id: z.string(), gone: z.literal(true) }),
  z.object({ entity: z.enum(ENTITIES), id: z.string(), fields: z.record(z.string(), z.unknown()), clocks: z.record(z.string(), z.string()) }),
]);

const pullSchema = z.object({ rows: z.array(rowSchema), cursor: z.string(), hasMore: z.boolean(), serverTime: z.number() });

const resultSchema = z.discriminatedUnion("status", [
  z.object({ id: z.string(), status: z.literal("done") }),
  z.object({ id: z.string(), status: z.literal("merged"), mergedInto: z.string() }),
  z.object({ id: z.string(), status: z.literal("rejected"), code: z.enum(["invalid", "not_found", "gone", "out_of_date", "taken"]) }),
]);

const pushSchema = z.object({ results: z.array(resultSchema), serverTime: z.number() });

export type PulledRow = z.infer<typeof rowSchema>;
export type PushResult = z.infer<typeof resultSchema>;

/** `refused`: the request as a whole. `update_needed`: this page is too old for the server. */
export type Failure = "unreachable" | "signed_out" | "other_user" | "update_needed" | "cursor_expired" | "refused";

export type Answer<Data> = ({ ok: true } & Data) | { ok: false; error: Failure };

/** What the engine needs of a server, so that a test can put a bad network in between. */
export type SyncServer = {
  push(batch: { deviceId: string; changes: Change[] }): Promise<Answer<z.infer<typeof pushSchema>>>;
  pull(since: string | null): Promise<Answer<z.infer<typeof pullSchema>>>;
};

const FAILURES: Partial<Record<string, Failure>> = {
  signed_out: "signed_out",
  other_user: "other_user",
  contracts_version_unsupported: "update_needed",
  cursor_expired: "cursor_expired",
  invalid: "refused",
  too_large: "refused",
};

async function ask<Data extends object>(schema: z.ZodType<Data>, url: string, init: RequestInit = {}): Promise<Answer<Data>> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: { ...init.headers, [VERSION]: CONTRACTS_VERSION },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Without it, something else answered, such as the sign-in page of a hotel's Wi-Fi.
    if (!response.headers.has(VERSION)) return { ok: false, error: "unreachable" };
    const body: unknown = await response.json();
    if (response.ok) return { ok: true, ...schema.parse(body) };
    const error = typeof body === "object" && body !== null && "error" in body ? String(body.error) : "";
    return { ok: false, error: FAILURES[error] ?? "unreachable" };
  } catch {
    return { ok: false, error: "unreachable" };
  }
}

/** `/api/sync` for the user whose copy this device has (`contracts/sync-protocol.md`). */
export const serverFor = (userId: string): SyncServer => ({
  push: (batch) =>
    ask(pushSchema, "/api/sync/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...batch }),
    }),
  pull: (since) => ask(pullSchema, `/api/sync/pull?${new URLSearchParams(since === null ? { userId } : { userId, since })}`),
});
