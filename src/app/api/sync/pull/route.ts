import { pullChanges } from "@/modules/sync/service/pull";
import { respond } from "../respond";

/** Gives a device what changed since its cursor. */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  return respond(request, (userId) =>
    pullChanges(userId, { since: searchParams.get("since"), forUser: searchParams.get("userId") }),
  );
}
