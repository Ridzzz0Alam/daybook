import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { rules } from "@/test/repeat-rules";
import { parseRule, writeRule } from "./rule-text";

describe("rule text", () => {
  it("reads a rule into its parts", () => {
    expect(parseRule("FREQ=MONTHLY;INTERVAL=2;BYDAY=-1FR;WKST=SU;UNTIL=20270630")).toEqual({
      ok: true,
      rule: {
        freq: "monthly",
        on: { kind: "weekday", nth: -1, weekday: "FR" },
        interval: 2,
        weekStart: 0,
        end: { kind: "until", date: "2027-06-30" },
      },
    });
  });

  it.each(["FREQ=DAILY\n", "FREQ=DAILY;INTERVAL=01", "FREQ=DAILY;INTERVAL=+1", "FREQ=MONTHLY;BYMONTHDAY=+1", "FREQ=MONTHLY;BYDAY=+1MO", "FREQ=__proto__"])(
    "refuses %j",
    (text) => {
      expect(parseRule(text)).toEqual({ ok: false, error: "invalid" });
    },
  );

  it("gives the same rule after writing and reading it", () => {
    fc.assert(
      fc.property(rules, (rule) => {
        expect(parseRule(writeRule(rule))).toEqual({ ok: true, rule });
      }),
    );
  });

  it("reads the parts in any order, and refuses the rule with any part added", () => {
    const extra = fc.constantFrom("BYHOUR=9", "SKIP=OMIT", "BYSETPOS=1", "FREQ=DAILY", "BYMONTH=3", "BYWEEKNO=1", "X=1");

    fc.assert(
      fc.property(
        rules.chain((rule) => {
          const parts = writeRule(rule).split(";");
          return fc.record({ rule: fc.constant(rule), parts: fc.shuffledSubarray(parts, { minLength: parts.length }) });
        }),
        extra,
        ({ rule, parts }, part) => {
          expect(parseRule(parts.join(";"))).toEqual({ ok: true, rule });
          expect(parseRule([...parts, part].join(";"))).toEqual({ ok: false, error: "invalid" });
        },
      ),
    );
  });

  it("never throws", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(parseRule(text).ok).toBe(false);
      }),
    );
  });
});
