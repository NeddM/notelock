import test from "node:test";
import assert from "node:assert/strict";
import { connections, references } from "../public/links.js";
import { importBatch } from "../public/import.js";
test("backlinks follow rename, deletion, restoration and imported duplicates", () => {
  const a = { title: "Field", text: "[[Café|coffee]] and [[Gone]]" };
  const b = { title: "CAFÉ", text: "" };
  const notes = [a, b];
  assert.deepEqual(connections(notes, b).incoming, [a]);
  b.title = "Elsewhere";
  assert.deepEqual(connections(notes, b).incoming, []);
  assert.equal(connections([a], a).outgoing[0].notes.length, 0);
  const restored = importBatch(
    { notes: [a], clock: {} },
    { notes: [{ title: "Café", text: "" }] },
  );
  assert.deepEqual(connections(restored.notes, restored.notes[0]).incoming, [
    a,
  ]);
  b.title = "Café";
  const duplicates = [b, ...restored.notes];
  assert.equal(connections(duplicates, a).outgoing[0].notes.length, 2);
  assert.deepEqual(connections(duplicates, b).incoming, []);
});
test("ignore code and group repeated links", () => {
  assert.deepEqual(
    references("`[[sample]]`\n~~~md\n[[hidden]]\n~~~\n[[Real]] [[real|alias]]"),
    ["real"],
  );
});

test("wiki suggestions qualify duplicate Unicode titles and preserve ambiguous matches", async () => {
  const { suggestLinks } = await import("../public/links.js");
  const first = { title: "Café", folder: [{ name: "Paris" }], text: "" };
  const second = { title: "Café", folder: [{ name: "東京" }], text: "" };
  const source = { title: "Notes", text: "[[/東京/Café]]" };
  const notes = [source, first, second];
  const rows = suggestLinks(notes, "CAFE\u0301");
  assert.equal(rows.length, 2);
  assert(rows.some((x) => x.target === "/東京/Café"));
  assert.deepEqual(connections(notes, source).outgoing[0].notes, [second]);
  assert.deepEqual(connections(notes, second).incoming, [source]);
  assert.deepEqual(connections(notes, first).incoming, []);
  assert.equal(suggestLinks([first], "caf")[0].target, "Café");
  assert.equal(suggestLinks([{ title: "x|y" }], "").length, 0);
});
