"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { Folder, List } from "@/modules/lists/domain/lists";
import * as actions from "../lists/actions";
import type { CountsSnapshot } from "../tasks/receive";
import { useDelete } from "../trash/use-delete";
import { ActionMenu } from "./action-menu";
import { DeleteFolderDialog } from "./delete-folder-dialog";
import { ChevronIcon, PlusIcon } from "./icons";
import { MoveToFolderDialog } from "./move-to-folder-dialog";
import { NameForm } from "./name-form";
import { ListNavItem } from "./list-nav-item";
import { type Direction, stepTarget } from "./neighbours";
import { insetFocusRing, sidebarRow } from "./styles";
import { NEW_LIST, useChanges } from "./use-changes";

const NEW_FOLDER = "new-folder";
const menuId = (id: string) => `actions-${id}`;
const listPath = (id: string) => `/app/lists/${id}`;

const addButton = `inline-flex h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary lg:h-10 ${insetFocusRing}`;

/** Folders first, each with its lists, then the lists in no folder. */
export function ListsSection({ folders, lists, counts }: { folders: Folder[]; lists: List[]; counts: CountsSnapshot }) {
  const { editing, error, busy, open, close, run } = useChanges();
  const { deleteList } = useDelete();
  const [closedFolders, setClosedFolders] = useState<ReadonlySet<string>>(new Set());
  const listsIn = (folderId: string | null) => lists.filter((list) => list.folderId === folderId);

  // Going to a list opens its folder. After that the user may close it.
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    const folderId = lists.find((list) => listPath(list.id) === pathname)?.folderId;
    if (folderId) setFolderOpen(folderId, true);
  }

  function setFolderOpen(id: string, isOpen: boolean) {
    setClosedFolders((current) => {
      const next = new Set(current);
      if (isOpen) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function move(kind: "list" | "folder", item: Folder | List, siblings: { id: string }[], direction: Direction) {
    const target = stepTarget(
      siblings.map((sibling) => sibling.id),
      item.id,
      direction,
    );
    if (!target) return;
    run(
      () =>
        kind === "folder"
          ? actions.changeFolderPlace({ id: item.id, target })
          : actions.changeListPlace({ id: item.id, folderId: (item as List).folderId, target }),
      { announce: `Moved “${item.name}” ${direction}.`, focusId: menuId(item.id) },
    );
  }

  /** "Rename", "Move up" and "Move down", which lists and folders share. */
  function commonActions(kind: "list" | "folder", item: Folder | List, siblings: { id: string }[]) {
    return {
      rename: { label: "Rename", onSelect: () => open({ kind: "rename", id: item.id }) },
      moves: [
        {
          label: "Move up",
          disabled: siblings[0]?.id === item.id,
          onSelect: () => move(kind, item, siblings, "up"),
        },
        {
          label: "Move down",
          disabled: siblings.at(-1)?.id === item.id,
          onSelect: () => move(kind, item, siblings, "down"),
        },
      ],
    };
  }

  function renameForm(kind: "list" | "folder", item: Folder | List) {
    const save = kind === "list" ? actions.changeListName : actions.changeFolderName;
    return (
      <NameForm
        label={kind === "list" ? "List name" : "Folder name"}
        initialName={item.name}
        error={error}
        busy={busy}
        onSave={(name) =>
          run(() => save({ id: item.id, name }), { announce: "Renamed.", focusId: menuId(item.id) })
        }
        onCancel={() => close(menuId(item.id))}
      />
    );
  }

  function newListForm(id: string, folderId: string | null) {
    const focusId = folderId ? menuId(folderId) : NEW_LIST;
    return (
      <NameForm
        label="List name"
        error={error}
        busy={busy}
        onSave={(name) =>
          run(() => actions.addList({ id, name, folderId }), { announce: "List added.", focusId, goTo: listPath(id) })
        }
        onCancel={() => close(focusId)}
      />
    );
  }

  /** The message with "Undo" says that it is done. The page of the list has to be left before the lists refresh. */
  function removeList(list: List) {
    const goTo = pathname === listPath(list.id) ? "/app" : undefined;
    run(() => deleteList(list), { announce: "", focusId: NEW_LIST, goTo, refresh: true });
  }

  function listRow(list: List, siblings: List[]) {
    if (editing?.kind === "rename" && editing.id === list.id) return <li key={list.id}>{renameForm("list", list)}</li>;
    const { rename, moves } = commonActions("list", list, siblings);
    return (
      <li key={list.id} className="flex items-center">
        <ListNavItem href={listPath(list.id)} listId={list.id} counts={counts}>
          {list.name}
        </ListNavItem>
        <ActionMenu
          id={menuId(list.id)}
          label={`Actions for list ${list.name}`}
          actions={[
            rename,
            ...moves,
            { label: "Move to folder…", onSelect: () => open({ kind: "move-list", id: list.id }) },
            { label: "Delete list", onSelect: () => removeList(list) },
          ]}
        />
      </li>
    );
  }

  function folderRow(folder: Folder) {
    const isOpen = !closedFolders.has(folder.id);
    const inside = listsIn(folder.id);
    const { rename, moves } = commonActions("folder", folder, folders);
    return (
      <li key={folder.id}>
        {editing?.kind === "rename" && editing.id === folder.id ? (
          renameForm("folder", folder)
        ) : (
          <div className="flex items-center">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setFolderOpen(folder.id, !isOpen)}
              className={`${sidebarRow} font-medium hover:bg-surface-hover`}
            >
              <ChevronIcon open={isOpen} />
              <span title={folder.name} className="truncate">
                {folder.name}
              </span>
            </button>
            <ActionMenu
              id={menuId(folder.id)}
              label={`Actions for folder ${folder.name}`}
              actions={[
                rename,
                {
                  label: "New list in folder",
                  onSelect: () => {
                    setFolderOpen(folder.id, true);
                    open({ kind: "new-list", id: uuidv7(), folderId: folder.id });
                  },
                },
                ...moves,
                { label: "Delete folder", onSelect: () => open({ kind: "delete-folder", id: folder.id }) },
              ]}
            />
          </div>
        )}
        {isOpen ? (
          <div className="pl-6">
            {inside.length > 0 ? (
              <ul aria-label={`Lists in ${folder.name}`}>{inside.map((list) => listRow(list, inside))}</ul>
            ) : null}
            {editing?.kind === "new-list" && editing.folderId === folder.id ? newListForm(editing.id, folder.id) : null}
          </div>
        ) : null}
      </li>
    );
  }

  const topLevel = listsIn(null);
  const listToMove = editing?.kind === "move-list" ? lists.find((list) => list.id === editing.id) : undefined;
  const folderToDelete =
    editing?.kind === "delete-folder" ? folders.find((folder) => folder.id === editing.id) : undefined;

  return (
    <nav aria-labelledby="lists-heading" className="mt-4">
      <div className="flex items-center justify-between pl-3">
        <h2 id="lists-heading" className="text-xs font-semibold tracking-wider text-ink-secondary uppercase">
          Lists
        </h2>
        <div className="flex">
          <button
            id={NEW_LIST}
            type="button"
            aria-label="New list"
            onClick={() => open({ kind: "new-list", id: uuidv7(), folderId: null })}
            className={addButton}
          >
            <PlusIcon />
            List
          </button>
          <button
            id={NEW_FOLDER}
            type="button"
            aria-label="New folder"
            onClick={() => open({ kind: "new-folder", id: uuidv7() })}
            className={addButton}
          >
            <PlusIcon />
            Folder
          </button>
        </div>
      </div>
      {error && !editing ? (
        <p role="alert" className="my-2 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      {editing?.kind === "new-folder" ? (
        <NameForm
          label="Folder name"
          error={error}
          busy={busy}
          onSave={(name) =>
            run(() => actions.addFolder({ id: editing.id, name }), { announce: "Folder added.", focusId: NEW_FOLDER })
          }
          onCancel={() => close(NEW_FOLDER)}
        />
      ) : null}
      {editing?.kind === "new-list" && editing.folderId === null ? newListForm(editing.id, null) : null}
      {folders.length > 0 ? <ul aria-label="Folders">{folders.map(folderRow)}</ul> : null}
      {topLevel.length > 0 ? (
        <ul aria-label="Lists in no folder">{topLevel.map((list) => listRow(list, topLevel))}</ul>
      ) : null}
      {listToMove ? (
        <MoveToFolderDialog
          list={listToMove}
          folders={folders}
          busy={busy}
          error={error}
          onMove={(folderId) =>
            run(() => actions.changeListPlace({ id: listToMove.id, folderId, target: { place: "end" } }), {
              announce: `Moved “${listToMove.name}”.`,
              focusId: menuId(listToMove.id),
            })
          }
          onClose={() => close(menuId(listToMove.id))}
        />
      ) : null}
      {folderToDelete ? (
        <DeleteFolderDialog
          folder={folderToDelete}
          busy={busy}
          error={error}
          onConfirm={() =>
            run(() => actions.removeFolder({ id: folderToDelete.id }), {
              announce: `Deleted folder “${folderToDelete.name}”.`,
              focusId: NEW_FOLDER,
            })
          }
          onClose={() => close(menuId(folderToDelete.id))}
        />
      ) : null}
    </nav>
  );
}
