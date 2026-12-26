"use client";

import type { ReactNode, Ref } from "react";
import type { Folder, List } from "@/modules/lists/domain/lists";
import { useActions } from "../store/tasks-provider";
import { ActionMenu } from "../../shell/action-menu";
import { MoveToFolderDialog } from "../../shell/move-to-folder-dialog";
import { NameForm } from "../../shell/name-form";
import { useChanges } from "../../shell/use-changes";
import { useDelete } from "../../trash/use-delete";

/** The name of the open list. For every list but the Inbox there is a menu to rename it or put it in a folder. */
export function ListHeader({
  list,
  folders,
  headingRef,
  children,
}: {
  list: List;
  folders: Folder[];
  headingRef: Ref<HTMLHeadingElement>;
  /** Goes between the name and the menu. */
  children: ReactNode;
}) {
  const { editing, error, busy, open, close, run } = useChanges();
  const { deleteList } = useDelete();
  const actions = useActions();
  const menuId = `list-actions-${list.id}`;
  const { id } = list;

  if (editing?.kind === "rename") {
    return (
      <>
        <h1 ref={headingRef} className="sr-only">
          {list.name}
        </h1>
        <NameForm
          label="List name"
          initialName={list.name}
          error={error}
          busy={busy}
          onSave={(name) =>
            run(() => actions.changeListName({ id, name }), { announce: "Renamed.", focusId: menuId })
          }
          onCancel={() => close(menuId)}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <h1 ref={headingRef} tabIndex={-1} className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight outline-none">
        {list.name}
      </h1>
      {children}
      {list.isInbox ? null : (
        <ActionMenu
          id={menuId}
          label={`Actions for this list, ${list.name}`}
          actions={[
            { label: "Rename", onSelect: () => open({ kind: "rename", id }) },
            { label: "Move to folder…", onSelect: () => open({ kind: "move-list", id }) },
            {
              label: "Delete list",
              onSelect: () =>
                run(() => deleteList(list), { announce: "", focusId: menuId, goTo: "/app", refresh: true }),
            },
          ]}
        />
      )}
      {error && !editing ? (
        <p role="alert" className="order-last basis-full rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      {editing?.kind === "move-list" ? (
        <MoveToFolderDialog
          list={list}
          folders={folders}
          busy={busy}
          error={error}
          onMove={(folderId) =>
            run(() => actions.changeListPlace({ id, folderId, target: { place: "end" } }), {
              announce: `Moved “${list.name}”.`,
              focusId: menuId,
            })
          }
          onClose={() => close(menuId)}
        />
      ) : null}
    </div>
  );
}
