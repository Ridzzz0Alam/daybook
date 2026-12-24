import { isValidDate } from "@/lib/dates/local-date";
import {
  MAX_COUNT,
  MAX_INTERVAL,
  WEEKDAYS,
  WORKING_DAYS,
  type MonthDay,
  type RepeatEnd,
  type RepeatPattern,
  type RepeatRule,
  type Weekday,
} from "./rule";

export type ParsedRule = { ok: true; rule: RepeatRule } | { ok: false; error: "invalid" };

const INVALID: ParsedRule = { ok: false, error: "invalid" };
const FROM_MONDAY = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
const WEEK_STARTS = new Map<string, RepeatRule["weekStart"]>([
  ["MO", 1],
  ["SU", 0],
  ["SA", 6],
]);

/** Reads RFC 5545 text. Anything outside the table in spec 004 makes the whole rule invalid. */
export function parseRule(text: string): ParsedRule {
  const parts = readParts(text);
  if (!parts) return INVALID;
  const take = (name: string) => {
    const value = parts.get(name);
    parts.delete(name);
    return value;
  };

  const freq = take("FREQ");
  const interval = parseNumber(take("INTERVAL") ?? "1", MAX_INTERVAL);
  const weekStart = WEEK_STARTS.get(take("WKST") ?? "MO");
  const end = parseEnd(take("COUNT"), take("UNTIL"));
  // Whatever is left must say which days, in one of the known combinations.
  const pattern = parsePattern(freq, parts);
  if (interval === null || weekStart === undefined || !end || !pattern) return INVALID;
  return { ok: true, rule: { ...pattern, interval, weekStart, end } };
}

function readParts(text: string): Map<string, string> | null {
  const parts = new Map<string, string>();
  for (const part of text.split(";")) {
    const [, name, value] = /^([A-Z]+)=([A-Z0-9,-]+)$/.exec(part) ?? [];
    if (!name || !value || parts.has(name)) return null;
    parts.set(name, value);
  }
  return parts;
}

function parseNumber(value: string, max: number): number | null {
  return /^[1-9]\d{0,2}$/.test(value) && Number(value) <= max ? Number(value) : null;
}

function parseEnd(count: string | undefined, until: string | undefined): RepeatEnd | null {
  if (count !== undefined && until !== undefined) return null;
  if (count !== undefined) {
    const number = parseNumber(count, MAX_COUNT);
    return number === null ? null : { kind: "count", count: number };
  }
  if (until !== undefined) {
    const date = /^\d{8}$/.test(until) ? `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6)}` : "";
    return isValidDate(date) ? { kind: "until", date } : null;
  }
  return { kind: "never" };
}

function parsePattern(freq: string | undefined, parts: Map<string, string>): RepeatPattern | null {
  const days = parts.get("BYDAY") ?? "";
  const monthDays = parts.get("BYMONTHDAY") ?? "";
  const names = [...parts.keys()].sort().join("+");
  switch (names ? `${freq} ${names}` : freq) {
    case "DAILY":
      return { freq: "daily" };
    case "WEEKLY":
      return { freq: "weekly", weekdays: null };
    case "WEEKLY BYDAY": {
      const weekdays = parseWeekdays(days);
      return weekdays && { freq: "weekly", weekdays };
    }
    case "MONTHLY":
      return { freq: "monthly", on: null };
    case "MONTHLY BYDAY":
      return monthly(parseNumberedWeekday(days));
    case "MONTHLY BYMONTHDAY":
      return monthly(parseMonthDay(monthDays));
    case "MONTHLY BYDAY+BYSETPOS":
      return monthly(
        parts.get("BYSETPOS") === "-1" && parseWeekdays(days)?.join() === WORKING_DAYS ? { kind: "lastWorkingDay" } : null,
      );
    case "MONTHLY BYMONTHDAY+BYSETPOS":
      return monthly(parts.get("BYSETPOS") === "-1" ? parseMonthDayList(monthDays) : null);
    case "YEARLY":
      return { freq: "yearly", on: null };
    case "YEARLY BYMONTH+BYMONTHDAY":
      return parts.get("BYMONTH") === "2" && monthDays === "-1" ? { freq: "yearly", on: "lastDayOfFebruary" } : null;
    default:
      return null;
  }
}

function monthly(on: MonthDay | null): RepeatPattern | null {
  return on && { freq: "monthly", on };
}

/** In the order of a week from Monday, whatever the order in the text. */
function parseWeekdays(value: string): Weekday[] | null {
  const given = value.split(",");
  const weekdays = FROM_MONDAY.filter((weekday) => given.includes(weekday));
  return weekdays.length === given.length ? weekdays : null;
}

function parseNumberedWeekday(value: string): MonthDay | null {
  const [, nth, name] = /^([1-4]|-1)([A-Z]{2})$/.exec(value) ?? [];
  const weekday = WEEKDAYS.find((each) => each === name);
  return weekday ? { kind: "weekday", nth: Number(nth) as 1 | 2 | 3 | 4 | -1, weekday } : null;
}

function parseMonthDay(value: string): MonthDay | null {
  if (value === "-1") return { kind: "dayOrLast", day: 31 };
  const day = parseNumber(value, 31);
  return day === null ? null : { kind: "day", day };
}

function parseMonthDayList(value: string): MonthDay | null {
  const list = value.split(",").sort().join();
  if (list === "28,29") return { kind: "dayOrLast", day: 29 };
  if (list === "28,29,30") return { kind: "dayOrLast", day: 30 };
  return null;
}

/** The one text for a rule. Leaves out what is the default in RFC 5545. */
export function writeRule(rule: RepeatRule): string {
  const parts = [`FREQ=${rule.freq.toUpperCase()}`];
  if (rule.interval !== 1) parts.push(`INTERVAL=${rule.interval}`);
  parts.push(...writePattern(rule));
  if (rule.weekStart !== 1) parts.push(`WKST=${WEEKDAYS[rule.weekStart]}`);
  if (rule.end.kind === "count") parts.push(`COUNT=${rule.end.count}`);
  if (rule.end.kind === "until") parts.push(`UNTIL=${rule.end.date.replaceAll("-", "")}`);
  return parts.join(";");
}

function writePattern(pattern: RepeatPattern): string[] {
  if (pattern.freq === "weekly" && pattern.weekdays) {
    const { weekdays } = pattern;
    return [`BYDAY=${FROM_MONDAY.filter((weekday) => weekdays.includes(weekday)).join()}`];
  }
  if (pattern.freq === "monthly" && pattern.on) return writeMonthDay(pattern.on);
  if (pattern.freq === "yearly" && pattern.on) return ["BYMONTH=2", "BYMONTHDAY=-1"];
  return [];
}

function writeMonthDay(on: MonthDay): string[] {
  switch (on.kind) {
    case "day":
      return [`BYMONTHDAY=${on.day}`];
    case "dayOrLast":
      if (on.day === 31) return ["BYMONTHDAY=-1"];
      return [`BYMONTHDAY=${on.day === 29 ? "28,29" : "28,29,30"}`, "BYSETPOS=-1"];
    case "weekday":
      return [`BYDAY=${on.nth}${on.weekday}`];
    case "lastWorkingDay":
      return [`BYDAY=${WORKING_DAYS}`, "BYSETPOS=-1"];
  }
}
