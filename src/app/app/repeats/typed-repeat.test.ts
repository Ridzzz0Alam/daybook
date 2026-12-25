import { expect, it } from "vitest";
import repeats from "../../../../contracts/test-vectors/phrases/repeats.json";
import { instantToLocal } from "@/lib/dates/zoned";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { readPhrase } from "@/modules/tasks/domain/phrases/phrases";
import { parseWeekStart } from "@/modules/settings/domain/settings";
import { checkDraft, draftOf } from "./draft";

// A task must not get another rule because its repeat was typed instead of chosen.
it.each(repeats.cases)("the Repeat dialog shows a typed repeat, and writes the same rule: $name", ({ input }) => {
  const weekStart = parseWeekStart(input.weekStart);
  if (weekStart === null) throw new Error(`Not a week start: ${input.weekStart}`);
  const typed = readPhrase(input.text, { now: new Date(input.now), timeZone: input.tz, weekStart });
  if (!typed?.rule) throw new Error(`Not a repeat: ${input.text}`);
  const date = typed.dates.dueDate ?? (typed.dates.dueAt && instantToLocal(typed.dates.dueAt, input.tz).date);
  if (!date) throw new Error("No first date");

  const draft = draftOf(typed.rule, date);
  const { rule, errors } = checkDraft(draft, { date, weekStart, stored: null });

  expect(draft.choice).not.toBe("stored");
  expect(errors).toEqual({});
  expect(rule && writeRule(rule)).toBe(writeRule(typed.rule));
});
