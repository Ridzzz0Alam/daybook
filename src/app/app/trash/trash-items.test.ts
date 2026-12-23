import { describe, expect, it } from "vitest";
import type { TrashItem } from "@/modules/trash/domain/trash";
import { dayOf, describeItem, withoutItem } from "./trash-items";

const deletedAt = new Date(2026, 0, 5, 9);
const list = { kind: "list", id: "work", name: "Work", deletedAt, taskCount: 2 } satisfies TrashItem;
const task = (id: string, extra: Partial<Extract<TrashItem, { kind: "task" }>> = {}) =>
  ({
    kind: "task",
    id,
    name: id,
    deletedAt,
    parentId: null,
    subtaskCount: 0,
    listId: "work",
    listName: "Work",
    isListDeleted: true,
    ...extra,
  }) satisfies TrashItem;

describe("withoutItem", () => {
  const elsewhere = task("x", { listId: "home", listName: "Home", isListDeleted: false });

  it("tells the tasks of a restored list that it is there again", () => {
    expect(withoutItem([list, task("a"), elsewhere], list, "restored")).toEqual([
      task("a", { isListDeleted: false }),
      elsewhere,
    ]);
  });

  it("moves the tasks of a list that was deleted for good to the Inbox", () => {
    expect(withoutItem([list, task("a"), elsewhere], list, "deleted")).toEqual([
      task("a", { isListDeleted: false, listName: "Inbox" }),
      elsewhere,
    ]);
  });

  it("makes a subtask a task when its task was deleted for good", () => {
    const [a, s] = [task("a"), task("s", { parentId: "a" })];
    expect(withoutItem([a, s], a, "deleted")).toEqual([task("s")]);
  });

  it("lets a subtask follow its restored task, to the Inbox if it went there", () => {
    const [a, s] = [task("a"), task("s", { parentId: "a" })];
    expect(withoutItem([a, s], a, "restored")).toEqual([{ ...s, isListDeleted: false, listName: "Inbox" }]);
    const home = { listId: "home", listName: "Home", isListDeleted: false };
    const [b, t] = [task("b", home), task("t", { ...home, parentId: "b" })];
    expect(withoutItem([b, t], b, "restored")).toEqual([t]);
  });
});

describe("describeItem", () => {
  const now = new Date(2026, 0, 5, 23);

  it("says when, from where and with what", () => {
    expect(describeItem(list, now)).toBe("Deleted today · Includes 2 tasks");
    expect(describeItem({ ...list, taskCount: 0 }, now)).toBe("Deleted today");
    expect(describeItem(task("a", { subtaskCount: 1 }), now)).toBe(
      "Deleted today · Will restore to Inbox · Includes 1 subtask",
    );
    expect(describeItem(task("a", { isListDeleted: false }), now)).toBe("Deleted today · Work");
  });

  it("names the day by the calendar, not by hours", () => {
    expect(dayOf(deletedAt, new Date(2026, 0, 6, 0, 1))).toBe("yesterday");
    expect(dayOf(new Date(2025, 11, 31, 23, 59), new Date(2026, 0, 1))).toBe("yesterday");
    expect(dayOf(deletedAt, new Date(2026, 0, 7))).toBe("Jan 5, 2026");
  });
});
