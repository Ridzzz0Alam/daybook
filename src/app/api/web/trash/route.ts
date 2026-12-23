import { getTrash } from "@/modules/trash/service/trash-page";
import { respond } from "../respond";

/** A page of the trash. It starts after the item that `id` and `deletedAt` name, or at the beginning. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  return respond((userId) => getTrash(userId, { after: query.has("id") ? Object.fromEntries(query) : undefined }));
}
