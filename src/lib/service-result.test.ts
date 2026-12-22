import { describe, expect, it } from "vitest";
import { z } from "zod";
import { invalidInput } from "./service-result";

const schema = z.object({ name: z.string().min(2).regex(/^a/), target: z.object({ id: z.string() }) });

function failureFor(input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error("expected invalid input");
  return invalidInput(result.error);
}

describe("invalidInput", () => {
  it("names each wrong field once, by its top-level name", () => {
    expect(failureFor({ name: "b", target: { id: 1 } })).toEqual({
      ok: false,
      error: "invalid",
      fields: ["name", "target"],
    });
  });

  it("says input when there is no object at all", () => {
    expect(failureFor(null)).toEqual({ ok: false, error: "invalid", fields: ["input"] });
  });
});
