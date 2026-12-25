import { describe, expect, it } from "vitest";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import type { DateContext } from "./date-text";
import { findTypedDate } from "./typed-date";

/** Wednesday, 3 March 2027, 10:00 in Budapest. */
const context: DateContext = {
  now: new Date("2027-03-03T09:00:00Z"),
  timeZone: "Europe/Budapest",
  weekStart: 1,
  locale: "en-GB",
};
const find = (text: string, ...dismissed: string[]) => findTypedDate(text, dismissed, context);

describe("a date in the title of a new task", () => {
  it("comes with the words for it, the title without them, and both texts", () => {
    const date = find(" Send report Tomorrow  5pm ");
    expect(date).toMatchObject({
      phrase: "Tomorrow  5pm",
      title: "Send report",
      dates: { ...NO_DATES, dueAt: new Date("2027-03-04T16:00:00Z"), timeZone: "Europe/Budapest" },
    });
    expect(date?.fullText).toMatch(/^Thu,? 4 March 2027, 17:00$/);
    expect(date?.shortText).toMatch(/^Thu,? 4 Mar, 17:00$/);
  });

  it("is the last one, and the others stay in the title", () => {
    expect(find("Move friday call to tomorrow")).toMatchObject({ phrase: "tomorrow", title: "Move friday call to" });
  });

  it("can be the first one of a repeat", () => {
    const date = find("Water plants every mon and thu");
    expect(date).toMatchObject({ phrase: "every mon and thu", title: "Water plants", dates: { ...NO_DATES, dueDate: "2027-03-04" } });
    expect(date?.rule).toMatchObject({ freq: "weekly", weekdays: ["MO", "TH"], interval: 1 });
    expect(date?.fullText).toMatch(/^Every week on Monday and Thursday, from Thu,? 4 March 2027$/);
    expect(date?.shortText).toMatch(/^Thu,? 4 Mar, every week on Monday and Thursday$/);
    expect(find("Water plants every mon and thu", "every mon and thu")).toBeNull();
  });

  it.each(["", "Send report", "tomorrow", "Pay 5/3", "Water plants every other day"])("is not in “%s”", (text) => {
    expect(find(text)).toBeNull();
  });

  it("is not looked for in a text that is too long to save", () => {
    const longest = `${"x".repeat(491)} tomorrow`;
    expect(find(longest)?.title).toBe("x".repeat(491));
    expect(find(`x${longest}`)).toBeNull();
  });
});

describe("dismissing", () => {
  it.each([
    ["the same words", "Read tomorrow", "tomorrow"],
    ["the same words later in the text", "Read tomorrow and buy tomorrow", "tomorrow"],
    ["other capitals and spaces", "Read TOMORROW   5PM", "tomorrow 5pm"],
    ["a comma more", "Read friday, 5pm", "friday 5pm"],
    ["some of the words, as while they are deleted", "Read tomorrow", "tomorrow 5pm"],
  ])("keeps as text %s", (_what, text, dismissed) => {
    expect(find(text)).not.toBeNull();
    expect(find(text, dismissed)).toBeNull();
  });

  it("does not matter to other words, and not to a longer phrase", () => {
    expect(find("Read friday", "tomorrow")?.phrase).toBe("friday");
    expect(find("Read tomorrow 5pm", "tomorrow")?.phrase).toBe("tomorrow 5pm");
    expect(find("Read in 2 days", "in 12 days")?.phrase).toBe("in 2 days");
  });

  it("does not bring up an earlier phrase", () => {
    expect(find("Move friday call to tomorrow", "tomorrow")).toBeNull();
  });
});
