import { describe, expect, it } from "vitest";
import { isSearchText, toTsQuery } from "./search";

describe("toTsQuery", () => {
  it.each([
    ["inv", "'inv':*"],
    ["  buy \t milk\n", "'buy':* & 'milk':*"],
    ["Café", "'Café':*"],
    ["it's", "'it''s':*"],
    ["a\\b", "'a\\\\b':*"],
    ["\\", "'\\\\':*"],
    ["inv:* | x", "'inv:*':* & '|':* & 'x':*"],
    ["<-> !(a&b)", "'<->':* & '!(a&b)':*"],
    ['"two words"', "'\"two':* & 'words\"':*"],
    ["a\0b", "'a':* & 'b':*"],
  ])("quotes every word of %j", (text, query) => {
    expect(toTsQuery(text, "anywhere")).toBe(query);
  });

  it("can ask for words in the title only", () => {
    expect(toTsQuery("buy milk", "title")).toBe("'buy':*A & 'milk':*A");
  });

  it.each(["", "  \n", "\0"])("has nothing to look for in %j", (text) => {
    expect(toTsQuery(text, "anywhere")).toBeNull();
  });
});

it("a search has at most 500 characters, without the spaces around it", () => {
  expect(isSearchText(` ${"a".repeat(500)} `)).toBe(true);
  expect(isSearchText("a".repeat(501))).toBe(false);
});
