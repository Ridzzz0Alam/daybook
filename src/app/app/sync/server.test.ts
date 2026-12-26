import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTRACTS_VERSION } from "@/modules/sync/domain/protocol";
import { serverFor } from "./server";

const VERSION = { "Daybook-Contracts-Version": CONTRACTS_VERSION };
const server = serverFor("0193a000-0000-7000-8000-0000000000aa");
const page = { rows: [], cursor: "1:2:task:x", hasMore: false, serverTime: 5 };

const answers = (body: unknown, init?: ResponseInit) => {
  const fetched = vi.fn<typeof fetch>(async () => Response.json(body, init));
  vi.stubGlobal("fetch", fetched);
  return fetched;
};

afterEach(() => vi.unstubAllGlobals());

describe("the server as the device sees it", () => {
  it("is asked for the user and the cursor", async () => {
    const fetched = answers(page, { headers: VERSION });
    expect(await server.pull("1:2:task:x")).toEqual({ ok: true, ...page });
    expect(fetched.mock.calls[0]?.[0]).toBe("/api/sync/pull?userId=0193a000-0000-7000-8000-0000000000aa&since=1%3A2%3Atask%3Ax");
    expect(fetched.mock.calls[0]?.[1]?.headers).toMatchObject(VERSION);
  });

  it("gets the changes with their user", async () => {
    const fetched = answers({ results: [], serverTime: 5 }, { headers: VERSION });
    expect(await server.push({ deviceId: "a", changes: [] })).toEqual({ ok: true, results: [], serverTime: 5 });
    expect(JSON.parse(String(fetched.mock.calls[0]?.[1]?.body))).toEqual({ userId: "0193a000-0000-7000-8000-0000000000aa", deviceId: "a", changes: [] });
  });

  it.each([
    [401, "signed_out", "signed_out"],
    [409, "other_user", "other_user"],
    [409, "cursor_expired", "cursor_expired"],
    [426, "contracts_version_unsupported", "update_needed"],
    [400, "invalid", "refused"],
    [413, "too_large", "refused"],
    [500, "anything", "unreachable"],
  ])("answers %i %s as %s", async (status, error, expected) => {
    answers({ error }, { status, headers: VERSION });
    expect(await server.pull(null)).toEqual({ ok: false, error: expected });
  });

  it("is not reached if something else answers, or the answer is not one", async () => {
    answers(page);
    expect(await server.pull(null)).toEqual({ ok: false, error: "unreachable" });
    answers({ ...page, rows: [{ entity: "task" }] }, { headers: VERSION });
    expect(await server.pull(null)).toEqual({ ok: false, error: "unreachable" });
    vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
    expect(await server.pull(null)).toEqual({ ok: false, error: "unreachable" });
  });
});
