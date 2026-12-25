import { getSession } from "@/modules/auth/service/session";
import { CONTRACTS_VERSION, isSupportedVersion } from "@/modules/sync/domain/protocol";

type Failure = { ok: false; error: string };

const STATUS: Partial<Record<string, number>> = { cursor_expired: 409, other_user: 409, too_large: 413 };

/** The answer is for one user alone, so nothing may keep it. */
const headers = { "Cache-Control": "private, no-store", "Daybook-Contracts-Version": CONTRACTS_VERSION };

/** Runs a push or pull for the signed-in user (`contracts/sync-protocol.md`, "Errors and limits"). */
export async function respond(
  request: Request,
  run: (userId: string) => Promise<({ ok: true } & object) | Failure>,
): Promise<Response> {
  const session = await getSession();
  if (!session) return Response.json({ error: "signed_out" }, { status: 401, headers });
  if (!isSupportedVersion(request.headers.get("Daybook-Contracts-Version"))) {
    return Response.json({ error: "contracts_version_unsupported" }, { status: 426, headers });
  }
  const result = await run(session.userId);
  if (!result.ok) {
    const { error } = result as Failure;
    return Response.json({ error }, { status: STATUS[error] ?? 400, headers });
  }
  // The status says it already; JSON leaves out what is undefined.
  return Response.json({ ...result, ok: undefined }, { headers });
}
