import { expect, it } from "vitest";
import { textFinder } from "./find-text";

const find = (query: string, title: string, notes = "") => textFinder(query)?.({ title, notes });

it("finds the beginnings of words in any order, whatever the capital letters and accents", () => {
  expect(find("mil buy", "Buy oat milk")).toBe("title");
  expect(find("CAFE", "Meet at the café")).toBe("title");
  expect(find("ilk", "Buy milk")).toBeNull();
  expect(find("milk eggs", "Buy milk")).toBeNull();
});

it("says that a word is only in the notes", () => {
  expect(find("buy eggs", "Buy milk", "and eggs")).toBe("notes");
});

it("keeps what was typed without a space together", () => {
  expect(find("milk/eggs", "Buy milk, eggs")).toBe("title");
  expect(find("milk/eggs", "Buy eggs and milk")).toBeNull();
  expect(find("eggs", "milk/eggs")).toBe("title");
});

it("finds nothing without words", () => {
  expect(textFinder(" !? ")).toBeNull();
});
