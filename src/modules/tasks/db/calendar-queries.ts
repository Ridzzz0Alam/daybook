import { and, eq, gte, isNull, lt, lte, or } from "drizzle-orm";
import type { LocalDate } from "@/lib/dates/local-date";
import type { InstantRange } from "@/lib/dates/zoned";
import type { Db } from "@/lib/db/client";
import type { DayRange } from "../domain/calendar";
import type { ListedTask } from "../domain/tasks";
import { selectListed } from "./queries";
import { tasks } from "./schema";

/**
 * Open and completed tasks outside the trash that are on any of these days, in no order. `instants` is the same range for
 * timed tasks, in the user's zone. Subtasks have no dates, so none is found.
 *
 * Each part of the `or` can use an index: those on the due date and time for tasks that are due in the range, and the ones
 * for tasks with a start for those that go on after it. Comparing a column says that it is set, as those indexes need.
 */
export async function findTasksOnDays(
  db: Db,
  userId: string,
  { from, to }: DayRange,
  { start, end }: InstantRange,
): Promise<ListedTask[]> {
  return selectListed(db, userId).where(
    and(
      eq(tasks.userId, userId),
      isNull(tasks.deletedAt),
      or(
        and(gte(tasks.dueDate, from), lte(tasks.dueDate, to)),
        and(gte(tasks.dueAt, start), lt(tasks.dueAt, end)),
        and(lte(tasks.startDate, to), gte(tasks.dueDate, from)),
        and(lt(tasks.startAt, end), gte(tasks.dueAt, start)),
      ),
    ),
  );
}

/** Open tasks outside the trash that were due before today, or at a moment up to `now`, in no order. */
export async function findOverdueTasks(
  db: Db,
  userId: string,
  { today, now }: { today: LocalDate; now: Date },
): Promise<ListedTask[]> {
  return selectListed(db, userId).where(
    and(
      eq(tasks.userId, userId),
      isNull(tasks.deletedAt),
      isNull(tasks.completedAt),
      or(lt(tasks.dueDate, today), lte(tasks.dueAt, now)),
    ),
  );
}
