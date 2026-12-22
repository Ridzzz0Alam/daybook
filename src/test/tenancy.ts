import { isDeepStrictEqual } from "node:util";
import { describe, it } from "vitest";
import { createTestUsers, deleteTestUsers } from "./auth";

type AnyFunction = (...args: never[]) => unknown;

type FunctionKeys<Service> = {
  [Key in keyof Service]: Service[Key] extends AnyFunction ? Key : never;
}[keyof Service];

/** How to check one service function: user A (the owner) seeds data, then user B calls the function. */
export type IsolationCase<Fn> = {
  /** Writes the owner's data and returns values unique to it, such as a title or an uncommon time zone. */
  seed(ownerId: string): Promise<{ markers: string[] }>;
  /** Calls the function as the other user, with arguments that would reach the owner's data if unscoped. */
  call(fn: Fn, otherUserId: string): Promise<unknown>;
  /** Reads the owner's rows straight from the database, without the service under test. */
  snapshot(ownerId: string): Promise<unknown>;
};

/** One case for every exported function of `service`: leaving one out is a type error. */
export type IsolationCases<Service> = {
  [Key in FunctionKeys<Service>]: IsolationCase<Service[Key]>;
};

export type IsolationUsers = { ownerId: string; otherUserId: string };

function serialize(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? item.toString() : item)) ?? "";
}

/**
 * Runs one case and throws if the other user's call returned any of the owner's data or changed it.
 * The owner's id and every marker must be absent from the result; the owner's snapshot must not change.
 */
export async function checkIsolation<Fn>(
  fn: Fn,
  testCase: IsolationCase<Fn>,
  { ownerId, otherUserId }: IsolationUsers,
): Promise<void> {
  const { markers } = await testCase.seed(ownerId);
  if (markers.length === 0 || markers.includes("")) {
    throw new Error("seed() must return at least one marker, and no empty ones");
  }

  const before = await testCase.snapshot(ownerId);
  const seeded = serialize(before);
  const unseen = markers.filter((marker) => !seeded.includes(marker));
  if (unseen.length > 0) {
    throw new Error(`Markers not found in the owner's snapshot, so the case checks nothing: ${unseen.join(", ")}`);
  }

  const result = serialize(await testCase.call(fn, otherUserId));
  const leaked = [ownerId, ...markers].filter((value) => result.includes(value));
  if (leaked.length > 0) {
    throw new Error(`The other user's call returned the owner's data (${leaked.join(", ")}): ${result}`);
  }

  const after = await testCase.snapshot(ownerId);
  if (!isDeepStrictEqual(before, after)) {
    throw new Error(`The other user's call changed the owner's data: ${seeded} became ${serialize(after)}`);
  }
}

/** Exported functions with no case, and cases that name no exported function. */
export function findMissingCases(service: object, cases: object): { missing: string[]; extra: string[] } {
  const functions = Object.entries(service)
    .filter(([, value]) => typeof value === "function")
    .map(([name]) => name);
  const caseNames = Object.keys(cases);
  return {
    missing: functions.filter((name) => !caseNames.includes(name)),
    extra: caseNames.filter((name) => !functions.includes(name)),
  };
}

/**
 * The tenant-isolation check AGENTS.md requires: for every exported function of `service`, user B must never
 * see or change user A's data. Fails when a function has no case, so a new export cannot skip the check.
 * Each case gets two fresh users, deleted afterwards with everything they own.
 */
export function describeIsolation<Service extends object>(service: Service, cases: IsolationCases<Service>): void {
  describe("tenant isolation", () => {
    const { missing, extra } = findMissingCases(service, cases);
    for (const name of missing) {
      it(`${name} has an isolation case`, () => {
        throw new Error(`Add an isolation case for ${name}`);
      });
    }
    for (const name of extra) {
      it(`case ${name} names an exported function`, () => {
        throw new Error(`${name} is not an exported function of the service`);
      });
    }

    for (const [name, testCase] of Object.entries(cases) as [string, IsolationCase<unknown>][]) {
      if (extra.includes(name)) continue;
      it(`${name} never shows or changes another user's data`, async () => {
        const users = await createTestUsers(2);
        try {
          const [owner, other] = users;
          if (!owner || !other) throw new Error("createTestUsers(2) returned fewer than two users");
          await checkIsolation(Reflect.get(service, name), testCase, { ownerId: owner.id, otherUserId: other.id });
        } finally {
          await deleteTestUsers(users.map((user) => user.id));
        }
      });
    }
  });
}
