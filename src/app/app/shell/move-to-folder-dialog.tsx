"use client";

import { useState } from "react";
import type { Folder, List } from "@/modules/lists/domain/lists";
import { Dialog } from "./dialog";
import { focusRing } from "./styles";

export function MoveToFolderDialog({
  list,
  folders,
  busy,
  error,
  onMove,
  onClose,
}: {
  list: List;
  folders: Folder[];
  busy: boolean;
  error: string | null;
  onMove: (folderId: string | null) => void;
  onClose: () => void;
}) {
  const [folderId, setFolderId] = useState(list.folderId ?? "");

  return (
    <Dialog
      title={`Move “${list.name}”`}
      action="Move"
      busy={busy}
      error={error}
      onConfirm={() => (folderId === (list.folderId ?? "") ? onClose() : onMove(folderId || null))}
      onClose={onClose}
    >
      <label htmlFor="move-to-folder" className="block font-medium text-ink-primary">
        Folder
      </label>
      <select
        id="move-to-folder"
        value={folderId}
        onChange={(event) => setFolderId(event.target.value)}
        className={`mt-2 h-11 w-full rounded-lg border border-border-control bg-surface-card px-3 text-ink-primary ${focusRing}`}
      >
        <option value="">No folder (top level)</option>
        {folders.map((folder) => (
          <option key={folder.id} value={folder.id}>
            {folder.name}
          </option>
        ))}
      </select>
    </Dialog>
  );
}
