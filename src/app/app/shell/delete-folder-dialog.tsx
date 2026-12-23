import type { Folder } from "@/modules/lists/domain/lists";
import { Dialog } from "./dialog";

/** Asks before a folder is deleted. Unlike a list or a task, it does not go to the trash. */
export function DeleteFolderDialog({
  folder,
  ...dialog
}: {
  folder: Folder;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog {...dialog} title={`Delete folder “${folder.name}”?`} action="Delete folder" danger>
      Its lists will be kept, outside the folder.
    </Dialog>
  );
}
