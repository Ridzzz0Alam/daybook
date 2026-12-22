import { afterEach, describe, expect, it, vi } from "vitest";
import { connectionStringFor, createPool } from "./client";

const direct = "postgresql://user:p%40ss@ep-dev-456.eu-central-1.aws.neon.tech/daybook?sslmode=require";
const directVerified = "postgresql://user:p%40ss@ep-dev-456.eu-central-1.aws.neon.tech/daybook?sslmode=verify-full";
const pooled = "postgresql://user:p%40ss@ep-dev-456-pooler.eu-central-1.aws.neon.tech/daybook?sslmode=verify-full";

describe("connectionStringFor", () => {
  it.each([direct, pooled])("gives the app Neon's pooled address, checking the certificate (%s)", (url) => {
    expect(connectionStringFor(url, "pooled")).toBe(pooled);
  });

  it.each([direct, pooled])("gives migrations Neon's direct address, checking the certificate (%s)", (url) => {
    expect(connectionStringFor(url, "direct")).toBe(directVerified);
  });

  it("leaves any other Postgres server alone", () => {
    const local = "postgresql://user:pass@localhost:5432/daybook";
    expect(connectionStringFor(local, "pooled")).toBe(local);
  });
});

describe("createPool", () => {
  afterEach(() => vi.restoreAllMocks());

  it("survives losing an idle connection", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const pool = createPool("postgresql://user:pass@database.invalid/daybook");

    expect(() => pool.emit("error", new Error("terminated"), undefined as never)).not.toThrow();
    expect(log).toHaveBeenCalledWith("Database: idle connection lost: terminated");
  });
});
