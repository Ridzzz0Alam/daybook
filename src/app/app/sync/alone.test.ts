import { describe, expect, it } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { alone } from "./alone";

const until = () => {
  let end = () => {};
  const ended = new Promise<void>((resolve) => (end = resolve));
  return { end, ended };
};

describe("one tab at a time", () => {
  it("waits for the one that runs", async () => {
    const name = uuidv7();
    const order: string[] = [];
    const first = until();
    const running = alone(name, async () => {
      await first.ended;
      order.push("first");
    });
    const next = alone(name, async () => void order.push("second"));
    first.end();
    await Promise.all([running, next]);
    expect(order).toEqual(["first", "second"]);
  });

  it("takes over from one that sleeps, which then gets no result", async () => {
    const name = uuidv7();
    const asleep = until();
    const sleeper = alone(name, async () => {
      await asleep.ended;
      return "late";
    });
    expect(await alone(name, async () => "done", 20)).toBe("done");
    asleep.end();
    expect(await sleeper).toBeUndefined();
  });

  it("passes on what goes wrong, and lets the next one in", async () => {
    const name = uuidv7();
    await expect(alone(name, async () => Promise.reject(new Error("The disk is full")))).rejects.toThrow("The disk is full");
    expect(await alone(name, async () => "done")).toBe("done");
  });
});
