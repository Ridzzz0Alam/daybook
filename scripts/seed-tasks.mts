// Seeds the Neon `test` branch for the speed proof (003-T12): one user with 10,000 tasks, 5,000 of them in one list,
// 3,000 with a date and 300 of them repeating (004-T15),
// next to a second user with as many. Refuses any other database (src/test/speed/connect.ts).
//   pnpm speed:seed    writes both users, in place of those of an earlier run
//   pnpm speed:clean   deletes both users with everything they own, and nobody else
// Run by Node's built-in type stripping, so this file and what it imports use only erasable TypeScript syntax.
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { withTestDatabase } from "@/test/speed/connect";
import { deleteUsers, SEED_EMAILS, TASKS_PER_USER, writeUsers } from "@/test/speed/write";

export async function run(command: string | undefined, env: Readonly<Record<string, string | undefined>>): Promise<void> {
  if (command !== "seed" && command !== "clean") throw new Error('Say "seed" or "clean"');
  await withTestDatabase(env, async (client) => {
    const db = drizzle({ client });
    if (command === "clean") {
      console.log(`Deleted ${await deleteUsers(db, SEED_EMAILS)} users with their tasks.`);
      return;
    }
    await db.transaction(async (tx) => {
      await deleteUsers(tx, SEED_EMAILS);
      await writeUsers(tx, SEED_EMAILS, TASKS_PER_USER);
    });
    // Autovacuum does this too, some time later. Until then Postgres plans with numbers from before the seed.
    await client.query("vacuum (analyze) lists, list_columns, tags, tasks, task_tags, task_repeats, task_occurrences, sync_changes, sync_counters");
    console.log(`Saved ${SEED_EMAILS.join(" and ")}, each with ${TASKS_PER_USER} tasks. Delete them with "clean".`);
  });
}

if (import.meta.main) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  await run(process.argv[2], process.env);
}
