import { expect, it } from "vitest";
import { parseRule } from "./rule-text";
import { describeRule } from "./rule-words";

it.each([
  ["FREQ=DAILY", "2027-03-03", "Every day"],
  ["FREQ=DAILY;INTERVAL=3;COUNT=10", "2027-03-03", "Every 3 days, 10 times"],
  ["FREQ=DAILY;COUNT=1", "2027-03-03", "Every day, once"],
  ["FREQ=WEEKLY", "2027-03-03", "Every week on Wednesday"],
  ["FREQ=WEEKLY;BYDAY=SU", "2027-03-07", "Every week on Sunday"],
  ["FREQ=WEEKLY;INTERVAL=2;BYDAY=TH,MO;UNTIL=20270630", "2027-03-04", "Every 2 weeks on Monday and Thursday, until 30 June 2027"],
  ["FREQ=WEEKLY;BYDAY=MO,WE,FR", "2027-03-03", "Every week on Monday, Wednesday and Friday"],
  ["FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "2027-03-03", "Every week from Monday to Friday"],
  ["FREQ=MONTHLY", "2027-03-01", "Every month on the 1st"],
  ["FREQ=MONTHLY", "2027-01-31", "Every month on the 31st, only in months that have it"],
  ["FREQ=MONTHLY;BYMONTHDAY=2", "2027-03-02", "Every month on the 2nd"],
  ["FREQ=MONTHLY;BYMONTHDAY=11", "2027-03-11", "Every month on the 11th"],
  ["FREQ=MONTHLY;BYMONTHDAY=12", "2027-03-12", "Every month on the 12th"],
  ["FREQ=MONTHLY;BYMONTHDAY=13", "2027-03-13", "Every month on the 13th"],
  ["FREQ=MONTHLY;BYMONTHDAY=23", "2027-03-23", "Every month on the 23rd"],
  ["FREQ=MONTHLY;BYMONTHDAY=-1", "2027-03-31", "Every month on the last day"],
  ["FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1", "2027-03-29", "Every month on the 29th, or the last day of a shorter month"],
  ["FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=28,29,30;BYSETPOS=-1", "2027-03-30", "Every 3 months on the 30th, or the last day of a shorter month"],
  ["FREQ=MONTHLY;BYDAY=2TU", "2027-03-09", "Every month on the second Tuesday"],
  ["FREQ=MONTHLY;BYDAY=-1FR", "2027-03-26", "Every month on the last Friday"],
  ["FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1", "2027-03-31", "Every month on the last working day"],
  ["FREQ=YEARLY", "2027-03-05", "Every year on 5 March"],
  ["FREQ=YEARLY", "2028-02-29", "Every year on 29 February, only in leap years"],
  ["FREQ=YEARLY;INTERVAL=2;BYMONTH=2;BYMONTHDAY=-1", "2027-02-28", "Every 2 years on the last day of February"],
])("says %s from %s in words", (text, startsOn, words) => {
  const parsed = parseRule(text);

  expect(parsed.ok && describeRule({ rule: parsed.rule, startsOn })).toBe(words);
});
