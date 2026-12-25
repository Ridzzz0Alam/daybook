import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSession } from "@/modules/auth/service/session";
import { CONTRACTS_VERSION, isSupportedVersion, MOST_BYTES } from "@/modules/sync/domain/protocol";
import { pullChanges } from "@/modules/sync/service/pull";
import { pushChanges } from "@/modules/sync/service/push";
import { GET } from "./pull/route";
import { POST } from "./push/route";

vi.mock("@/modules/auth/service/session", () => ({ getSession: vi.fn() }));
vi.mock("@/modules/sync/service/pull", () => ({ pullChanges: vi.fn() }));
vi.mock("@/modules/sync/service/push", () => ({ pushChanges: vi.fn() }));

const version = { "Daybook-Contracts-Version": CONTRACTS_VERSION };
const json = { ...version, "Content-Type": "application/json" };
const push = (body: string, headers: Record<string, string> = json) =>
  POST(new Request("http://localhost/api/sync/push", { method: "POST", body, headers }));
const pull = (query = "", headers: Record<string, string> = version) =>
  GET(new Request(`http://localhost/api/sync/pull${query}`, { headers }));
const errorOf = async (response: Response) => [response.status, ((await response.json()) as { error: string }).error];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSession).mockResolvedValue({ userId: "user-1" });
});

describe("POST /api/sync/push", () => {
  it("passes on the changes of the signed-in user, and lets nothing keep the answer", async () => {
    vi.mocked(pushChanges).mockResolvedValue({ ok: true, results: [], serverTime: 1 });
    const response = await push('{"changes":[]}');
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ results: [], serverTime: 1 });
    expect(pushChanges).toHaveBeenCalledExactlyOnceWith("user-1", { changes: [] });
  });

  it("refuses what is too large, before it does anything", async () => {
    expect(await errorOf(await push(" ".repeat(MOST_BYTES + 1)))).toEqual([413, "too_large"]);
    expect(await errorOf(await push(JSON.stringify({ changes: Array(101).fill({}) })))).toEqual([413, "too_large"]);
    expect(pushChanges).not.toHaveBeenCalled();
  });

  it("refuses a form, which another site could send", async () => {
    expect(await errorOf(await push("{}", { ...version, "Content-Type": "text/plain" }))).toEqual([400, "invalid"]);
    expect(pushChanges).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid", 400],
    ["other_user", 409],
  ] as const)("answers %s with %i", async (error, status) => {
    vi.mocked(pushChanges).mockResolvedValue({ ok: false, error });
    expect(await errorOf(await push("no json"))).toEqual([status, error]);
  });
});

describe("GET /api/sync/pull", () => {
  it("passes on the cursor and whose copy it is for", async () => {
    vi.mocked(pullChanges).mockResolvedValue({ ok: true, rows: [], cursor: "c", hasMore: false, serverTime: 1 });
    expect(await (await pull("?userId=user-1")).json()).toEqual({ rows: [], cursor: "c", hasMore: false, serverTime: 1 });
    await pull("?userId=user-1&since=c");
    expect(vi.mocked(pullChanges).mock.calls).toEqual([
      ["user-1", { since: null, forUser: "user-1" }],
      ["user-1", { since: "c", forUser: "user-1" }],
    ]);
  });

  it("answers 409 for a cursor that is too old", async () => {
    vi.mocked(pullChanges).mockResolvedValue({ ok: false, error: "cursor_expired" });
    expect(await errorOf(await pull())).toEqual([409, "cursor_expired"]);
  });
});

describe.each([
  ["push", (headers?: Record<string, string>) => push("{}", headers), pushChanges],
  ["pull", (headers?: Record<string, string>) => pull("", headers), pullChanges],
])("%s", (_name, send, service) => {
  it("answers 401 without a session, and 426 to an app that is too old", async () => {
    expect(await errorOf(await send({ ...json, "Daybook-Contracts-Version": "0.7.0" }))).toEqual([426, "contracts_version_unsupported"]);
    expect(await errorOf(await send({ "Content-Type": "application/json" }))).toEqual([426, "contracts_version_unsupported"]);
    vi.mocked(getSession).mockResolvedValue(null);
    expect(await errorOf(await send())).toEqual([401, "signed_out"]);
    expect(service).not.toHaveBeenCalled();
  });
});

it("takes every version that differs only in the last number", () => {
  expect(["0.8.0", "0.8.7", "0.9.0", "1.8.0", "0.8", "x"].map(isSupportedVersion)).toEqual([true, true, false, false, false, false]);
});
