import type { Tag } from "@/modules/tags/domain/tags";
import { Dialog } from "../shell/dialog";

/** Asks before a tag is deleted. It does not go to the trash. */
export function DeleteTagDialog({
  tag,
  ...dialog
}: {
  tag: Tag;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog {...dialog} title={`Delete tag “#${tag.name}”?`} action="Delete tag" danger>
      This removes the tag from all tasks. The tasks themselves will not be deleted.
    </Dialog>
  );
}
