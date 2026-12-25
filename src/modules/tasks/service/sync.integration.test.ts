import { afterAll } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { describeIsolation } from "@/test/tenancy";
import { getSyncedNotes } from "./sync";
import { runOccurrenceAction } from "./sync-actions";
import { db, deleteUsers, rowsOf, seedRepeating } from "./test-data";

// What these functions do is tested through `src/modules/sync/service`, which is the only one that calls them.
afterAll(deleteUsers);

let taskId = "";
const seed = async (userId: string) => {
  taskId = (await seedRepeating({ userId })).id;
  return { markers: [taskId] };
};

describeIsolation(
  { getSyncedNotes, runOccurrenceAction },
  {
    getSyncedNotes: { seed, call: (fn, userId) => fn(db, userId, taskId), snapshot: rowsOf },
    runOccurrenceAction: {
      seed,
      call: (fn, userId) =>
        db.transaction((tx) => {
          const input = { id: taskId, occurrenceDate: "2027-03-01" };
          return fn(tx, userId, { action: "completeOccurrence", input, changeId: uuidv7(), hlc: "9", at: new Date() });
        }),
      snapshot: rowsOf,
    },
  },
);
