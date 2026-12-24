import { z } from "zod";
import { rangeOfDays, todayIn } from "@/lib/dates/zoned";
import { getDb } from "@/lib/db/client";
import { invalidInput, type ServiceResult } from "@/lib/service-result";
import { getSettings } from "@/modules/settings/service/settings";
import { findOverdueTasks, findTasksOnDays } from "../db/calendar-queries";
import { type CalendarTasks, dayRangeSchema, overdueTasks, tasksByDay } from "../domain/calendar";
import { instantSchema } from "../domain/schedule";

const momentSchema = z.object({ now: instantSchema });

/**
 * Every task with a date from `from` to `to`, both included, in the user's zone: open and completed, from every list, and
 * those that began before the range or end after it. In the order of the days, and as `tasksByDay` sorts a day. A repeating
 * task is there with its current occurrence only. More than 366 days are refused.
 */
export async function getCalendarTasks(userId: string, input: unknown): Promise<ServiceResult<CalendarTasks>> {
  const parsed = dayRangeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const range = parsed.data;

  const { timeZone } = await getSettings(userId);
  const found = await findTasksOnDays(getDb(), userId, range, rangeOfDays(range.from, range.to, timeZone));
  // A task of several days counts where it comes first.
  const inOrder = new Set(tasksByDay(found, range, timeZone).flatMap(({ tasks }) => tasks));
  return { ok: true, tasks: [...inOrder], timeZone };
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
