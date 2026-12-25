// Prints how Postgres runs the queries behind the pages, measured on the users of seed-tasks.mts, as Markdown for
// docs/specs/003-core-tasks/speed.md and docs/specs/004-time/speed.md. It only reads. Refuses any database but the Neon `test` branch.
//   pnpm speed:seed, then: pnpm --silent speed:explain
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { withTestDatabase } from "@/test/speed/connect";
import { explain, readPlan } from "@/test/speed/explain";
import { findTarget, PAGE_QUERIES } from "@/test/speed/page-queries";
import { findSpeedUser, SEED_EMAILS, TASKS_PER_USER } from "@/test/speed/write";

/** A page of ids makes a line of thousands of characters. */
const shorten = (plan: string) =>
  plan.replace(/'\{([^{}]*,[^{}]*)\}'/g, (_all, ids: string) => `'{${ids.split(",").length} ids}'`);

export async function run(env: Readonly<Record<string, string | undefined>>): Promise<void> {
  await withTestDatabase(env, async (client) => {
    const db = drizzle({ client });
    const user = await findSpeedUser(db, SEED_EMAILS[0]);
    if (!user) throw new Error("There is no speed user. Run `pnpm speed:seed` first.");
    const target = await findTarget(db, user, TASKS_PER_USER);
    const { rows } = await client.query<{ server_version: string }>("show server_version");

    const summary: string[] = [];
    const plans: string[] = [];
    for (const { page, name, statement, run: query } of PAGE_QUERIES) {
      const plan = await explain(client, (tx) => query(tx, target), { analyze: true, statement });
      const { indexes, scansTasks, milliseconds } = readPlan(plan);
      const time = milliseconds === undefined ? "unknown" : `${milliseconds.toFixed(1)} ms`;
      summary.push(`| ${page}: ${name} | ${indexes.join(", ") || "none"} | ${scansTasks ? "**yes**" : "no"} | ${time} |`);
      plans.push(`### ${page}: ${name}\n\n\`\`\`text\n${shorten(plan)}\n\`\`\``);
    }

    console.log(`Postgres ${rows[0]?.server_version}, two users with ${TASKS_PER_USER} tasks each. Each query ran once before it was measured.
The time is planning and running in the database, without the network.

| Query | Indexes | Reads the whole \`tasks\` table | Time |
|---|---|---|---|
${summary.join("\n")}

## Plans

${plans.join("\n\n")}`);
  });
}

if (import.meta.main) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  await run(process.env);
}
