import type { LocalDate } from "@/lib/dates/local-date";
import { weekdayOf, type Repeat } from "./periods";
import { WEEKDAYS, WORKING_DAYS, type MonthDay, type RepeatEnd, type Weekday } from "./rule";

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const UNITS = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };
const NTH = { 1: "first", 2: "second", 3: "third", 4: "fourth", [-1]: "last" };

/** The rule in English, such as "Every 2 weeks on Monday and Thursday, until 30 June 2027". */
export function describeRule(repeat: Repeat): string {
  const { rule } = repeat;
  const every = rule.interval === 1 ? `Every ${UNITS[rule.freq]}` : `Every ${rule.interval} ${UNITS[rule.freq]}s`;
  return every + describeDays(repeat) + describeEnd(rule.end);
}

function describeDays({ rule, startsOn }: Repeat): string {
  const day = Number(startsOn.slice(8));
  switch (rule.freq) {
    case "daily":
      return "";
    case "weekly":
      if (!rule.weekdays) return ` on ${WEEKDAY_NAMES[weekdayOf(startsOn)]}`;
      if (rule.weekdays.join() === WORKING_DAYS) return " from Monday to Friday";
      return ` on ${listWeekdays(rule.weekdays)}`;
    case "monthly":
      return ` on the ${describeMonthDay(rule.on ?? { kind: "day", day })}`;
    case "yearly":
      if (rule.on) return " on the last day of February";
      return ` on ${dayAndMonth(startsOn)}${startsOn.endsWith("02-29") ? ", only in leap years" : ""}`;
  }
}

function describeMonthDay(on: MonthDay): string {
  switch (on.kind) {
    case "day":
      return ordinal(on.day) + (on.day > 28 ? ", only in months that have it" : "");
    case "dayOrLast":
      return on.day === 31 ? "last day" : `${ordinal(on.day)}, or the last day of a shorter month`;
    case "weekday":
      return `${NTH[on.nth]} ${WEEKDAY_NAMES[WEEKDAYS.indexOf(on.weekday)]}`;
    case "lastWorkingDay":
      return "last working day";
  }
}

function describeEnd(end: RepeatEnd): string {
  if (end.kind === "until") return `, until ${dayAndMonth(end.date)} ${end.date.slice(0, 4)}`;
  if (end.kind === "count") return end.count === 1 ? ", once" : `, ${end.count} times`;
  return "";
}

function listWeekdays(weekdays: readonly Weekday[]): string {
  const names = weekdays.map((weekday) => WEEKDAY_NAMES[WEEKDAYS.indexOf(weekday)]);
  const last = names.pop();
  return names.length ? `${names.join(", ")} and ${last}` : `${last}`;
}

function dayAndMonth(date: LocalDate): string {
  return `${Number(date.slice(8))} ${MONTH_NAMES[Number(date.slice(5, 7)) - 1]}`;
}

/** 1st, 2nd, 3rd, 4th; 11th to 13th are the exceptions. */
function ordinal(day: number): string {
  const suffix = day >= 11 && day <= 13 ? undefined : ["st", "nd", "rd"][(day % 10) - 1];
  return `${day}${suffix ?? "th"}`;
}
