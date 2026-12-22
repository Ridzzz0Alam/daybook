import { afterEach, describe, expect, it, vi } from "vitest";
import { appConnectionString, createPool } from "./client";

const direct = "postgresql://user:p%40ss@ep-dev-456.eu-central-1.aws.neon.tech/daybook?sslmode=require";
const pooled = "postgresql://user:p%40ss@ep-dev-456-pooler.eu-central-1.aws.neon.tech/daybook?sslmode=verify-full";

describe("appConnectionString", () => {
  it("sends the app through Neon's pooler, checking the certificate", () => {
    expect(appConnectionString(direct)).toBe(pooled);
  });

  it("keeps an address that is already pooled", () => {
    expect(appConnectionString(pooled)).toBe(pooled);
  });

  it("leaves any other Postgres server alone", () => {
    const local = "postgresql://user:pass@localhost:5432/daybook";
    expect(appConnectionString(local)).toBe(local);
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
