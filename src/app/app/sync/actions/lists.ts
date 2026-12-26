import { nameSchema } from "@/modules/lists/domain/lists";
import { tagNameSchema } from "@/modules/tags/domain/tags";
import type * as listActions from "../../lists/actions";
import type { ChangeResult } from "../../lists/change-result";
import type * as tagActions from "../../tags/actions";
import type { Copy } from "./copy";

const answer = (isDone: boolean): ChangeResult => (isDone ? "saved" : "invalid");
const everywhere = () => true;

/** The changes to lists, folders and columns, as the server actions do them. */
export function listActionsOn(copy: Copy): typeof listActions {
  async function rename(entity: "list" | "folder" | "column", { id, name }: { id: string; name: string }): Promise<ChangeResult> {
    const clean = nameSchema.safeParse(name).data;
    if (clean === undefined) return "invalid";
    return copy.find(entity, id) ? answer(await copy.change(entity, id, { name: clean })) : "not_found";
  }

  /** Deleting something that is gone already is no mistake for the server. The user should still hear of it. */
  const remove = async (entity: "folder" | "column", action: string, id: string): Promise<ChangeResult> =>
    copy.find(entity, id) ? answer((await copy.act(action, { id })) !== undefined) : "not_found";

  return {
    async addList({ id, name, folderId }) {
      const clean = nameSchema.safeParse(name).data;
      if (clean === undefined) return "invalid";
      if (copy.find("list", id)) return "saved";
      if (folderId && !copy.find("folder", folderId)) return "not_found";
      const position = copy.place("list", everywhere, { place: "end" });
      return answer(await copy.change("list", id, { name: clean, folderId, position }));
    },
    changeListName: (input) => rename("list", input),
    async changeListPlace({ id, folderId, target }) {
      if (!copy.find("list", id) || (folderId && !copy.find("folder", folderId))) return "not_found";
      const position = copy.place("list", everywhere, target, id);
      return position === undefined ? "not_found" : answer(await copy.change("list", id, { folderId, position }));
    },
    changeListView: async ({ id, view }) => (copy.find("list", id) ? answer(await copy.change("list", id, { view })) : "not_found"),
    async addColumn({ id, listId, name }) {
      const clean = nameSchema.safeParse(name).data;
      if (clean === undefined) return "invalid";
      if (copy.find("column", id)) return "saved";
      if (!copy.find("list", listId)) return "not_found";
      const position = copy.place("column", (fields) => fields.listId === listId, { place: "end" });
      return answer(await copy.change("column", id, { name: clean, listId, position }));
    },
    changeColumnName: (input) => rename("column", input),
    async changeColumnPlace({ id, target }) {
      const listId = copy.find("column", id)?.fields.listId;
      const position = listId === undefined ? undefined : copy.place("column", (fields) => fields.listId === listId, target, id);
      return position === undefined ? "not_found" : answer(await copy.change("column", id, { listId, position }));
    },
    removeColumn: ({ id }) => remove("column", "deleteColumn", id),
    async addFolder({ id, name }) {
      const clean = nameSchema.safeParse(name).data;
      if (clean === undefined) return "invalid";
      if (copy.find("folder", id)) return "saved";
      return answer(await copy.change("folder", id, { name: clean, position: copy.place("folder", everywhere, { place: "end" }) }));
    },
    changeFolderName: (input) => rename("folder", input),
    async changeFolderPlace({ id, target }) {
      const position = copy.find("folder", id) && copy.place("folder", everywhere, target, id);
      return position === undefined ? "not_found" : answer(await copy.change("folder", id, { position }));
    },
    removeFolder: ({ id }) => remove("folder", "deleteFolder", id),
  };
}

/** The changes to tags. */
export function tagActionsOn(copy: Copy): typeof tagActions {
  const isTaken = (id: string, name: string) =>
    copy.all("tag").some((tag) => tag.id !== id && String(tag.fields.name).toLowerCase() === name.toLowerCase());

  return {
    async addTag({ id, name }) {
      const clean = tagNameSchema.safeParse(name).data;
      if (clean === undefined) return "invalid";
      if (copy.find("tag", id)) return "saved";
      return isTaken(id, clean) ? "duplicate" : answer(await copy.change("tag", id, { name: clean }));
    },
    async changeTagName({ id, name }) {
      const clean = tagNameSchema.safeParse(name).data;
      if (clean === undefined) return "invalid";
      if (!copy.find("tag", id)) return "not_found";
      return isTaken(id, clean) ? "duplicate" : answer(await copy.change("tag", id, { name: clean }));
    },
    removeTag: async ({ id }) => (copy.find("tag", id) ? answer((await copy.act("deleteTag", { id })) !== undefined) : "not_found"),
  };
}
