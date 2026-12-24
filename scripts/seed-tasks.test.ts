import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPool } from "@/lib/db/client";
import { run as explainTasks } from "./explain-tasks.mjs";
import { run } from "./seed-tasks.mjs";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  createPool: vi.fn(),
}));

const testUrl = "postgresql://user:pass@ep-test-123.eu-central-1.aws.neon.tech/daybook";
const devUrl = "postgresql://user:pass@ep-dev-456.eu-central-1.aws.neon.tech/daybook";
const pooledDevUrl = "postgresql://user:pass@ep-dev-456-pooler.eu-central-1.aws.neon.tech/daybook";

beforeEach(() => {
  vi.mocked(createPool).mockReset();
});

type Env = Parameters<typeof explainTasks>[0];

describe.each([
  ["seed", (env: Env) => run("seed", env)],
  ["clean", (env: Env) => run("clean", env)],
  ["explain", explainTasks],
])("%s", (_name, script) => {
  it.each([
    ["the database of DATABASE_URL", { TEST_DATABASE_URL: devUrl, DATABASE_URL: devUrl }, "same database host"],
    ["its pooled address", { TEST_DATABASE_URL: pooledDevUrl, DATABASE_URL: devUrl }, "same database host"],
    ["DATABASE_URL alone", { DATABASE_URL: devUrl }, "TEST_DATABASE_URL is missing"],
    ["a test URL that it cannot compare", { TEST_DATABASE_URL: testUrl }, "DATABASE_URL is missing"],
  ])("refuses %s, and does not connect", async (_what, env, message) => {
    await expect(script(env)).rejects.toThrow(message);
    expect(createPool).not.toHaveBeenCalled();
  });

  it("refuses a database with a real user, and changes nothing", async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ found: true }] }), release: vi.fn() };
    const pool = { connect: vi.fn().mockResolvedValue(client), end: vi.fn() };
    vi.mocked(createPool).mockReturnValue(pool as never);

    await expect(script({ TEST_DATABASE_URL: testUrl, DATABASE_URL: devUrl })).rejects.toThrow("real user");

    expect(client.query.mock.calls).toEqual([[expect.stringMatching(/^select /)]]);
    expect(pool.end).toHaveBeenCalledOnce();
  });
});

it("refuses an unknown command, and does not connect", async () => {
  await expect(run("drop", { TEST_DATABASE_URL: testUrl, DATABASE_URL: devUrl })).rejects.toThrow('"seed" or "clean"');
  expect(createPool).not.toHaveBeenCalled();
});
