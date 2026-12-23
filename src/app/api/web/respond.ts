import type { ServiceResult } from "@/lib/service-result";
import { getSession } from "@/modules/auth/service/session";

const STATUS = { invalid: 400, not_found: 404 };

/** Runs a read for the signed-in user. The answer is theirs alone, so nothing may keep it. */
export async function respond<Data extends object>(
  read: (userId: string) => Promise<ServiceResult<Data>>,
): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store" };
  const session = await getSession();
  if (!session) return Response.json({ error: "signed_out" }, { status: 401, headers });
  const result = await read(session.userId);
  if (!result.ok) return Response.json({ error: result.error }, { status: STATUS[result.error], headers });
  return Response.json(result, { headers });
}
