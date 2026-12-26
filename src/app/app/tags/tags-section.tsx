"use client";

import { usePathname } from "next/navigation";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { Tag } from "@/modules/tags/domain/tags";
import { ActionMenu } from "../shell/action-menu";
import { PlusIcon } from "../shell/icons";
import { NameForm } from "../shell/name-form";
import { NavItem } from "../shell/nav-item";
import { addButton } from "../shell/styles";
import { NEW_TAG, useChanges } from "../shell/use-changes";
import { useActions, useFromCopy } from "../tasks/store/tasks-provider";
import { DeleteTagDialog } from "./delete-tag-dialog";

const menuId = (id: string) => `actions-${id}`;
const tagPath = (id: string) => `/app/tags/${id}`;

/** The tags in the sidebar, by name. */
export function TagsSection(props: { tags: Tag[] }) {
  const { tags } = useFromCopy(props);
  const actions = useActions();
  const { editing, error, busy, open, close, run } = useChanges("tags");
  const pathname = usePathname();
  const tagToDelete = editing?.kind === "delete-tag" ? tags.find((tag) => tag.id === editing.id) : undefined;

  function row(tag: Tag) {
    const { id } = tag;
    if (editing?.kind === "rename" && editing.id === id) {
      return (
        <li key={id}>
          <NameForm
            label="Tag name"
            initialName={tag.name}
            error={error}
            busy={busy}
            onSave={(name) =>
              run(() => actions.changeTagName({ id, name }), { announce: "Renamed.", focusId: menuId(id) })
            }
            onCancel={() => close(menuId(id))}
          />
        </li>
      );
    }
    return (
      <li key={id} className="flex items-center">
        <NavItem href={tagPath(id)}>{`#${tag.name}`}</NavItem>
        <ActionMenu
          id={menuId(id)}
          label={`Actions for tag ${tag.name}`}
          actions={[
            { label: "Rename", onSelect: () => open({ kind: "rename", id }) },
            { label: "Delete tag", onSelect: () => open({ kind: "delete-tag", id }) },
          ]}
        />
      </li>
    );
  }

  return (
    <nav aria-labelledby="tags-heading" className="my-4">
      <div className="flex items-center justify-between pl-3">
        <h2 id="tags-heading" className="text-xs font-semibold tracking-wider text-ink-secondary uppercase">
          Tags
        </h2>
        <button
          id={NEW_TAG}
          type="button"
          aria-label="New tag"
          onClick={() => open({ kind: "new-tag", id: uuidv7() })}
          className={addButton}
        >
          <PlusIcon />
          Tag
        </button>
      </div>
      {error && !editing ? (
        <p role="alert" className="my-2 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      {editing?.kind === "new-tag" ? (
        <NameForm
          label="Tag name"
          error={error}
          busy={busy}
          onSave={(name) =>
            run(() => actions.addTag({ id: editing.id, name }), { announce: "Tag added.", focusId: NEW_TAG })
          }
          onCancel={() => close(NEW_TAG)}
        />
      ) : null}
      {tags.length > 0 ? <ul aria-label="Tags">{tags.map(row)}</ul> : null}
      {tagToDelete ? (
        <DeleteTagDialog
          tag={tagToDelete}
          busy={busy}
          error={error}
          onConfirm={() =>
            run(() => actions.removeTag({ id: tagToDelete.id }), {
              announce: `Deleted tag “#${tagToDelete.name}”.`,
              focusId: NEW_TAG,
              goTo: pathname === tagPath(tagToDelete.id) ? "/app" : undefined,
              refresh: true,
            })
          }
          onClose={() => close(menuId(tagToDelete.id))}
        />
      ) : null}
    </nav>
  );
}
