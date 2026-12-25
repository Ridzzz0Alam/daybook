import { MOST_BYTES, MOST_CHANGES } from "@/modules/sync/domain/protocol";
import { pushChanges } from "@/modules/sync/service/push";
import { respond } from "../respond";

const refused = (error: "invalid" | "too_large") => ({ ok: false as const, error });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Takes the waiting changes of a device. */
export async function POST(request: Request): Promise<Response> {
  return respond(request, async (userId) => {
    // Another site cannot send this type without asking first, which it is not allowed to.
    if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return refused("invalid");
    if (Number(request.headers.get("Content-Length")) > MOST_BYTES) return refused("too_large");
    const text = await request.text();
    if (Buffer.byteLength(text) > MOST_BYTES) return refused("too_large");
    const body = parseJson(text);
    const changes = typeof body === "object" && body !== null && "changes" in body ? body.changes : null;
    if (Array.isArray(changes) && changes.length > MOST_CHANGES) return refused("too_large");
    return pushChanges(userId, body);
  });
}
