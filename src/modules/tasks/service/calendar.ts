import { z } from "zod";
import { rangeOfDays, todayIn } from "@/lib/dates/zoned";
import { getDb } from "@/lib/db/client";
import { invalidInput, type ServiceResult } from "@/lib/service-result";
import { getSettings } from "@/modules/settings/service/settings";
import { findOverdueTasks, findTasksOnDays } from "../db/calendar-queries";
import { findRepeats } from "../db/repeat-queries";
import { findListedTasks } from "../db/search-queries";
import { type CalendarDays, type CalendarTasks, dayRangeSchema, overdueTasks, tasksByDay } from "../domain/calendar";
import { mayHaveLater } from "../domain/later-occurrences";
import { instantSchema } from "../domain/schedule";

const momentSchema = z.object({ now: instantSchema });

/**
 * Every task with a date from `from` to `to`, both included, in the user's zone: open and completed, from every list, and
 * those that began before the range or end after it. In the order of the days, and as `tasksByDay` sorts a day. A repeating
 * task is among them with its current occurrence and its completed ones. The browser works out the later ones: `repeats`
 * has the rules for that, and `repeating` the tasks that only have later ones here. More than 366 days are refused.
 */
export async function getCalendarTasks(userId: string, input: unknown): Promise<ServiceResult<CalendarDays>> {
  const parsed = dayRangeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const range = parsed.data;

  const { timeZone } = await getSettings(userId);
  const db = getDb();
  const [found, allRepeats] = await Promise.all([
    findTasksOnDays(db, userId, range, rangeOfDays(range.from, range.to, timeZone)),
    findRepeats(db, userId),
  ]);
  const onDays = new Set(found.map(({ id }) => id));
  const repeats = [...allRepeats].filter(([id, repeat]) => onDays.has(id) || mayHaveLater(repeat, range));
  const others = repeats.map(([id]) => id).filter((id) => !onDays.has(id));
  const repeating = others.length > 0 ? await findListedTasks(db, userId, others) : [];
  // A task of several days counts where it comes first.
  const inOrder = new Set(tasksByDay(found, range, timeZone).flatMap(({ tasks }) => tasks));
  return { ok: true, tasks: [...inOrder], repeating, repeats: Object.fromEntries(repeats), timeZone };
}

/**
 * Every open task that is overdue at `now`, from every list, the oldest date first. The moment comes from the browser, so
 * that both draw the line at the same minute.
 */
export async function getOverdueTasks(userId: string, input: unknown): Promise<ServiceResult<CalendarTasks>> {
  const parsed = momentSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { now } = parsed.data;

  const { timeZone } = await getSettings(userId);
  const found = await findOverdueTasks(getDb(), userId, { today: todayIn(now, timeZone), now });
  return { ok: true, tasks: overdueTasks(found, { now, timeZone }), timeZone };
}
