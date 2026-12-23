import { describe, expect, it } from "vitest";
import { tagOptions } from "./tag-options";

const tags = ["Errands", "homework", "Home", "work"].map((name) => ({ id: name, name }));
const offered = (text: string, tagIds: string[] = []) =>
  tagOptions(tags, tagIds, text).map((option) => ("tag" in option ? option.tag.name : `+${option.create}`));

describe("tagOptions", () => {
  it("offers every tag that the task does not have", () => {
    expect(offered("", ["work"])).toEqual(["Errands", "homework", "Home"]);
  });

  it("puts the tag with exactly the typed name first, whatever its case and with or without #", () => {
    for (const text of ["home", " #HOME "]) expect(offered(text)).toEqual(["Home", "homework"]);
  });

  it("offers a new tag last, unless there is one with that name", () => {
    expect(offered("#ho")).toEqual(["homework", "Home", "+ho"]);
    expect(offered("Garden")).toEqual(["+Garden"]);
    expect(offered("HOME", ["Home"])).toEqual(["homework"]);
    expect(offered("#")).toHaveLength(4);
  });
});
