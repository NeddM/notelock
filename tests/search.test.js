import { compileSearch } from "../public/library.js";
import test from "node:test";
import assert from "node:assert/strict";
const note = {
  title: "Weekly Plan",
  text: 'Budget "review" tag:done -draft',
  tags: ["New York", "work"],
  folder: [{ name: "Team A" }, { name: "Finance" }],
};
test("search combines independent fields, literal phrases and exclusions", () => {
  for (const term of [
    "plan budget",
    '"weekly plan" -tag:done',
    'tag:"new york" folder:"Team A"',
    "title:weekly tag:work",
    '"tag:done"',
    "\\-draft",
    '"\\"review\\""',
    "tag:New\\ York",
    "-tag:other",
    "",
  ])
    assert(compileSearch(term).test(note), term);
  for (const term of [
    '"plan budget"',
    "title:budget",
    "-draft",
    "tag:wor",
    "folder:Team",
    '-folder:"team a"',
    "-tag:work",
  ])
    assert(!compileSearch(term).test(note), term);
  for (const term of ['""', "folder:", "tag: work", '"missing'])
    assert(compileSearch(term).error);
});
test("filter 10,000 synthetic notes", (t) => {
  const notes = Array.from({ length: 10000 }, (_, i) => ({
    ...note,
    text: i % 2 ? "draft" : "published",
  }));
  const start = performance.now();
  const query = compileSearch('tag:work folder:"team a" "weekly plan" -draft');
  const results = notes.filter(query.test);
  t.diagnostic("Filter only, ms: " + (performance.now() - start).toFixed(1));
  assert.equal(results.length, 5000);
});
