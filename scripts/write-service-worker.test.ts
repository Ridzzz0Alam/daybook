import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { filesOf, fillIn } from "./write-service-worker.mjs";

describe("the service worker that the build writes", () => {
  it("knows every file by its address, but no source maps", () => {
    expect(filesOf(["media\\font a.woff2", "chunks/b.js", "chunks/b.js.map"])).toEqual(["/_next/static/chunks/b.js", "/_next/static/media/font%20a.woff2"]);
  });

  it("has its build and its files in the places for them", () => {
    const text = fillIn(readFileSync("scripts/service-worker/worker.js", "utf8"), "build-1", ["/_next/static/a.js"]);
    expect(text).toContain('const BUILD = "build-1";');
    expect(text).toContain('const FILES = ["/_next/static/a.js"];');
    expect(text).not.toMatch(/__[A-Z]+__/);
  });

  it("uses the same names as the page", () => {
    const prefix = /const PREFIX = "([^"]+)"/;
    const inPage = prefix.exec(readFileSync("src/app/app/sync/offline/register-worker.ts", "utf8"))?.[1];
    expect(prefix.exec(readFileSync("scripts/service-worker/worker.js", "utf8"))?.[1]).toBe(inPage);
    expect(readFileSync("scripts/service-worker/remove-worker.js", "utf8")).toContain(`startsWith("${inPage}")`);
  });
});
