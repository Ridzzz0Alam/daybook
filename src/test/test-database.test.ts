import { describe, expect, it } from "vitest";
import { parseTestDatabaseUrl } from "./test-database";

const testUrl = "postgresql://user:pass@ep-test-123.eu-central-1.aws.neon.tech/daybook";
const devUrl = "postgresql://user:pass@ep-dev-456.eu-central-1.aws.neon.tech/daybook";

describe("parseTestDatabaseUrl", () => {
  it("accepts a test URL on a different host from DATABASE_URL", () => {
    expect(parseTestDatabaseUrl({ TEST_DATABASE_URL: testUrl, DATABASE_URL: devUrl })).toBe(testUrl);
  });

  it("fails with a clear message when TEST_DATABASE_URL is missing", () => {
    expect(() => parseTestDatabaseUrl({ DATABASE_URL: devUrl })).toThrow("TEST_DATABASE_URL is missing");
  });

  it("rejects a TEST_DATABASE_URL that is not a Postgres URL", () => {
    expect(() => parseTestDatabaseUrl({ TEST_DATABASE_URL: "https://example.com" })).toThrow(
      "TEST_DATABASE_URL must be a postgres:// or postgresql:// URL",
    );
  });

  it("refuses to run against the same database host as DATABASE_URL", () => {
    expect(() => parseTestDatabaseUrl({ TEST_DATABASE_URL: devUrl, DATABASE_URL: devUrl })).toThrow(
      "same database host",
    );
  });

  it("refuses the pooled URL of the DATABASE_URL branch", () => {
    const pooledDevUrl = "postgresql://user:pass@ep-dev-456-pooler.eu-central-1.aws.neon.tech/daybook";

    expect(() => parseTestDatabaseUrl({ TEST_DATABASE_URL: pooledDevUrl, DATABASE_URL: devUrl })).toThrow(
      "same database host",
    );
  });
});
