import { afterAll, beforeAll, describe, expect, vi } from "vitest";

/** Far apart, on both sides of UTC, and with daylight saving at opposite times of the year. */
const MACHINE_ZONES = ["Pacific/Auckland", "America/Los_Angeles"];

/**
 * Runs the same tests twice, as if this machine were in one zone and then in another, to show that its zone never
 * changes a result. Node follows a change of `TZ` while it runs, but only outside worker threads, so this first
 * checks that the change worked. Vitest's default pool uses processes.
 */
export function describeInMachineZones(name: string, tests: () => void): void {
  describe.each(MACHINE_ZONES)(`${name}, with the machine in %s`, (zone) => {
    beforeAll(() => {
      vi.stubEnv("TZ", zone);
      expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    });
    afterAll(() => {
      vi.unstubAllEnvs();
    });
    tests();
  });
}
