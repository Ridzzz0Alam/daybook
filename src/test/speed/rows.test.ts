import { describe, expect, it } from "vitest";
import { isOccurrence } from "@/modules/recurrence/domain/occurrences";
import { parseRule } from "@/modules/recurrence/domain/rule-text";
import { COLUMNS, LISTS, makeUserRows, TODAY, WORDS } from "./rows";

const COUNT = 10_000;
const rows = makeUserRows("0199b2c0-0000-7000-8000-000000000000", COUNT);
const listId = (name: string) => rows.lists.find((list) => list.name === name)?.id;

describe("makeUserRows", () => {
  it("makes 10,000 tasks, 5,000 of them open tasks in one list", () => {
    expect(rows.tasks).toHaveLength(COUNT);
    const big = rows.tasks.filter((task) => task.listId === listId(LISTS.big));
    expect(big).toHaveLength(5_000);
    expect(big.every((task) => !task.parentId && !task.completedAt && !task.deletedAt)).toBe(true);
  });

  it("spreads the big list evenly over its columns and \"No column\", and no other list", () => {
    const inColumn = (id: string | undefined) =>
      rows.tasks.filter((task) => task.listId === listId(LISTS.big) && (task.columnId ?? undefined) === id).length;
    expect(rows.columns.map(({ name }) => name)).toEqual([...COLUMNS]);
    expect([undefined, ...rows.columns.map(({ id }) => id)].map(inColumn)).toEqual([1_000, 1_000, 1_000, 1_000, 1_000]);
    expect(rows.tasks.filter((task) => task.columnId && task.listId !== listId(LISTS.big))).toEqual([]);
  });

  it("has completed tasks, subtasks, and tasks deleted alone and with their list", () => {
    const count = (matches: (task: (typeof rows.tasks)[number]) => boolean) => rows.tasks.filter(matches).length;
    expect(count((task) => !task.parentId && !!task.completedAt)).toBe(2_000);
    expect(count((task) => !!task.parentId)).toBe(1_000);
    expect(count((task) => task.deletionId === task.id)).toBe(500);
    expect(count((task) => !!task.deletionId && task.deletionId === listId(LISTS.old))).toBe(500);
  });

  it("gives every task its own id and place, and puts subtasks after their task, in its list", () => {
    expect(new Set(rows.tasks.map(({ id }) => id)).size).toBe(COUNT);
    expect(new Set(rows.tasks.map(({ position }) => position)).size).toBe(COUNT);
    const listOfEarlier = new Map<string, string>();
    for (const task of rows.tasks) {
      if (task.parentId) expect(listOfEarlier.get(task.parentId)).toBe(task.listId);
      listOfEarlier.set(task.id, task.listId);
    }
  });

  it("has words that few, some and most tasks have", () => {
    const found = (word: string) =>
      rows.tasks.filter(({ title, notes }) => `${title} ${notes}`.toLowerCase().includes(word)).length;
    expect([found(WORDS.few), found(WORDS.some), found(WORDS.most)]).toEqual([50, 400, COUNT]);
  });

  it("has 3,000 tasks with a date, half of them at a time, and none on a subtask", () => {
    const dated = rows.tasks.filter((task) => task.dueDate || task.dueAt);
    expect(dated).toHaveLength(3_000);
    expect(dated.filter((task) => task.dueAt)).toHaveLength(1_500);
    expect(dated.filter((task) => task.startDate || task.startAt)).toHaveLength(600);
    expect(dated.some((task) => task.parentId)).toBe(false);
    // The day that is measured has both kinds.
    expect(dated.some((task) => task.dueDate === TODAY)).toBe(true);
    expect(dated.some((task) => task.dueAt?.toISOString().startsWith(TODAY))).toBe(true);
  });

  it("has 300 open tasks that repeat, by rules that begin on their date", () => {
    expect(rows.repeats).toHaveLength(300);
    const byId = new Map(rows.tasks.map((task) => [task.id, task]));
    for (const { taskId, rule, startsOn } of rows.repeats) {
      const task = byId.get(taskId);
      expect(task).toMatchObject({ occurrenceDate: startsOn });
      expect(task?.completedAt ?? task?.deletedAt).toBeUndefined();
      const parsed = parseRule(rule);
      expect(parsed.ok && isOccurrence({ rule: parsed.rule, startsOn }, startsOn)).toBe(true);
    }
    expect(rows.tasks.filter((task) => task.occurrenceDate)).toHaveLength(300);
    expect(rows.occurrences).toHaveLength(600);
  });

  it("has a tag on many tasks and one on few", () => {
    const [often, seldom] = rows.tags.map((tag) => rows.taskTags.filter(({ tagId }) => tagId === tag.id).length);
    expect([often, seldom]).toEqual([1_000, 50]);
  });
});
