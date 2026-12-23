import { eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { describeIsolation } from "@/test/tenancy";
import { tasks } from "../db/schema";
import type { SearchCursor } from "../domain/search";
import * as search from "./search";
import { PAGE_SIZE } from "./task-pages";
import { db, deleteUsers, invalid, newUser, rowsOf, seedList, seedTasks } from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { searchTasks } = search;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

async function find(userId: string, query: string, after?: SearchCursor) {
  const page = await searchTasks(userId, { query, after });
  if (!page.ok) throw new Error(page.error);
  return page;
}

const titlesFor = async (userId: string, query: string) => (await find(userId, query)).tasks.map(({ title }) => title);

describe("words", () => {
  let userId: string;

  beforeAll(async () => {
    userId = await newUser();
    const listId = await seedList(userId);
    await seedTasks(userId, listId, ["Pay the invoice", "Café with Zoë", "Anna's well-known C++ book", "日本語 lesson"]);
    await seedTasks(userId, listId, ["Shopping"], { notes: "Oat milk,\nÉclairs" });
  });

  it.each([
    ["inv", ["Pay the invoice"]],
    ["INVOICE pay", ["Pay the invoice"]],
    ["the", ["Pay the invoice"]],
    ["voice", []],
    ["invoices", []],
    ["cafe", ["Café with Zoë"]],
    ["CAFÉ zoe", ["Café with Zoë"]],
    ["cafe\u0301", ["Café with Zoë"]],
    ["anna's", ["Anna's well-known C++ book"]],
    ["well-kn", ["Anna's well-known C++ book"]],
    ["known", ["Anna's well-known C++ book"]],
    ["c++ book", ["Anna's well-known C++ book"]],
    ["日本", ["日本語 lesson"]],
    ["eclair", ["Shopping"]],
    ["shop milk", ["Shopping"]],
    ["shop invoice", []],
  ])("%j finds %j", async (query, titles) => {
    expect(await titlesFor(userId, query)).toEqual(titles);
  });

  it.each(['"invoice"', "(invoice)", "invoice & | !", "invoice:*", "<-> invoice", "\\ 'invoice'", "invoice\0"])(
    "finds the word in %j",
    async (query) => {
      expect(await titlesFor(userId, query)).toEqual(["Pay the invoice"]);
    },
  );

  it.each(["", "  ", "\0", "'", "''", "\\", "\\'", ":*", "&", "!", "<->", "( | )", "'':* &", "%_", "\ud800", "🙂"])(
    "finds nothing for %j, without an error",
    async (query) => {
      expect(await searchTasks(userId, { query })).toEqual({ ok: true, tasks: [], next: null });
    },
  );

  it("finds every part of words joined by punctuation", async () => {
    const owner = await newUser();
    const listId = await seedList(owner);
    const titles = {
      shop: "Buy milk/eggs",
      mail: "Write to anna@example.com",
      link: "Read https://www.example.org/docs/my-page.html?id=42",
      file: "Send tax_report.final.pdf",
      date: "Party 2026-12-23",
      tag: "Fix <strong>bold</strong> text",
    };
    await seedTasks(owner, listId, Object.values(titles));

    const cases: [string, string[]][] = [
      ["eggs", [titles.shop]],
      ["milk/eg", [titles.shop]],
      ["eggs/milk", []],
      ["ggs", []],
      ["example", [titles.link, titles.mail]],
      ["anna@exa", [titles.mail]],
      ["example.com", [titles.mail]],
      ["https://www.exam", [titles.link]],
      ["example.org/docs", [titles.link]],
      ["my-page", [titles.link]],
      ["report", [titles.file]],
      ["tax_report.fin", [titles.file]],
      ["12-23", [titles.date]],
      ["23", [titles.date]],
      ["bold", [titles.tag]],
    ];
    const found = await Promise.all(cases.map(async ([query]) => [query, (await titlesFor(owner, query)).toSorted()]));
    expect(found).toEqual(cases.map(([query, expected]) => [query, expected.toSorted()]));
  });

  it("puts a part of a joined word in the title before one in the notes", async () => {
    const owner = await newUser();
    const listId = await seedList(owner);
    await seedTasks(owner, listId, ["Milk/eggs"]);
    await seedTasks(owner, listId, ["Shopping"], { notes: "bread/eggs" });
    const { tasks: found } = await find(owner, "eggs");
    expect(found.map(({ title, match }) => [title, match])).toEqual([
      ["Milk/eggs", "title"],
      ["Shopping", "notes"],
    ]);
  });

  it("takes 500 characters, as one word too, and refuses more", async () => {
    for (const character of ["a", "漢", "'", "\\"]) {
      expect(await titlesFor(userId, character.repeat(500))).toEqual([]);
    }
    expect(await titlesFor(userId, "x ".repeat(250))).toEqual([]);
    expect(await searchTasks(userId, { query: "a".repeat(501) })).toEqual(invalid("query"));
  });

  it("refuses a wrong start of a page", async () => {
    expect(await searchTasks(userId, { query: "a", after: { match: "title", id: "1" } })).toMatchObject({ ok: false });
    expect(await searchTasks(userId, { query: "a", after: { match: "x", id: uuidv7() } })).toMatchObject({ ok: false });
  });
});

describe("tasks", () => {
  it("puts matches in the title first, then the newest, from every list", async () => {
    const userId = await newUser();
    const [home, work] = await Promise.all([seedList(userId), seedList(userId, "a1")]);
    await seedTasks(userId, home, ["Trip old"]);
    await seedTasks(userId, work, ["Trip done"], { completedAt: new Date() });
    await seedTasks(userId, home, ["Notes old", "Notes new"], { notes: "for the trip" });
    // A word in each: not all of them are in the title.
    await seedTasks(userId, home, ["Trip split"], { notes: "old" });

    expect(await titlesFor(userId, "trip")).toEqual(["Trip split", "Trip done", "Trip old", "Notes new", "Notes old"]);
    const { tasks: found } = await find(userId, "old trip");
    expect(found.map(({ title, match }) => [title, match])).toEqual([
      ["Trip old", "title"],
      ["Trip split", "notes"],
      ["Notes old", "notes"],
    ]);
    expect(found[0]).not.toHaveProperty("notes");
  });

  it("finds subtasks with the title of their task, and counts the subtasks of a task", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { Holiday } = await seedTasks(userId, listId, ["Holiday"], { notes: "sunscreen" });
    await seedTasks(userId, listId, ["Pack sunscreen"], { parentId: Holiday, completedAt: new Date() });

    expect((await find(userId, "sunscreen")).tasks).toMatchObject([
      { title: "Pack sunscreen", parentId: Holiday, parentTitle: "Holiday", match: "title" },
      { title: "Holiday", parentTitle: null, subtaskCount: 1, completedSubtaskCount: 1, match: "notes" },
    ]);
  });

  it("does not find tasks in the trash, and finds a changed text at once", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { Plan } = await seedTasks(userId, listId, ["Plan"]);
    await seedTasks(userId, listId, ["Plan deleted"], { deletedAt: new Date(), deletionId: uuidv7() });
    expect(await titlesFor(userId, "plan")).toEqual(["Plan"]);

    await db.update(tasks).set({ title: "Idea" }).where(eq(tasks.id, Plan));
    expect(await titlesFor(userId, "plan")).toEqual([]);
    expect(await titlesFor(userId, "idea")).toEqual(["Idea"]);
  });

  it("gives every match once, in pages, over the end of the title matches", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const total = 2 * PAGE_SIZE + 20;
    const rows = generateNKeysBetween(null, null, total).map((position, index) => {
      const inTitle = index % 2 === 0;
      return { id: uuidv7(), userId, listId, position, title: inTitle ? "word" : "other", notes: inTitle ? "" : "word" };
    });
    await db.insert(tasks).values(rows);

    const first = await find(userId, "word");
    const second = await find(userId, "word", first.next ?? undefined);
    const third = await find(userId, "word", second.next ?? undefined);

    const newest = rows.toReversed();
    const expected = [...newest.filter((row) => row.title === "word"), ...newest.filter((row) => row.title === "other")];
    const found = [first, second, third].map((page) => page.tasks);
    expect(found.map((page) => page.length)).toEqual([PAGE_SIZE, PAGE_SIZE, 20]);
    expect(found.flat().map(({ id }) => id)).toEqual(expected.map(({ id }) => id));
    expect(third.next).toBeNull();
  });
});

describeIsolation(search, {
  searchTasks: {
    seed: async (ownerId) => {
      const title = `secret ${uuidv7()}`;
      await seedTasks(ownerId, await seedList(ownerId), [title]);
      return { markers: [title] };
    },
    call: (fn, otherUserId) => fn(otherUserId, { query: "secret" }),
    snapshot: rowsOf,
  },
});
