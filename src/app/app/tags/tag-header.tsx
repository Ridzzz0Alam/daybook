"use client";

import type { Ref } from "react";
import type { Tag } from "@/modules/tags/domain/tags";
import { ActionMenu } from "../shell/action-menu";
import { NameForm } from "../shell/name-form";
import { useChanges } from "../shell/use-changes";
import { useActions } from "../tasks/store/tasks-provider";
import { DeleteTagDialog } from "./delete-tag-dialog";

/** The name of the open tag, with a menu to rename or delete it. */
export function TagHeader({ tag, headingRef }: { tag: Tag; headingRef: Ref<HTMLHeadingElement> }) {
  const { editing, error, busy, open, close, run } = useChanges("tags");
  const actions = useActions();
  const { id, name } = tag;
  const menuId = `tag-actions-${id}`;

  if (editing?.kind === "rename") {
    return (
      <>
        <h1 ref={headingRef} className="sr-only">
          #{name}
        </h1>
        <NameForm
          label="Tag name"
          initialName={name}
          error={error}
          busy={busy}
          onSave={(newName) =>
            run(() => actions.changeTagName({ id, name: newName }), { announce: "Renamed.", focusId: menuId })
          }
          onCancel={() => close(menuId)}
        />
      </>
    );
  }

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <h1 ref={headingRef} tabIndex={-1} className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight outline-none">
        #{name}
      </h1>
      <ActionMenu
        id={menuId}
        label={`Actions for this tag, ${name}`}
        actions={[
          { label: "Rename tag", onSelect: () => open({ kind: "rename", id }) },
          { label: "Delete tag", onSelect: () => open({ kind: "delete-tag", id }) },
        ]}
      />
      {error && !editing ? (
        <p role="alert" className="order-last basis-full rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      {editing?.kind === "delete-tag" ? (
        <DeleteTagDialog
          tag={tag}
          busy={busy}
          error={error}
          onConfirm={() =>
            run(() => actions.removeTag({ id }), {
              announce: `Deleted tag “#${name}”.`,
              focusId: menuId,
              goTo: "/app",
              refresh: true,
            })
          }
          onClose={() => close(menuId)}
        />
      ) : null}
    </div>
  );
}
