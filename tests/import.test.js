import test from "node:test";
import assert from "node:assert/strict";
import { readMarkdown, planImport, importBatch } from "../public/import.js";
import { merge } from "../public/model.js";
const db = { clock: {}, notes: [] };
test("import preserves text, resolves title collisions and skips repeated imports", async () => {
  const text = "---\ntags: [read]\n---\n# 日本語\n[[Guide]]\r\n";
  const selection = await readMarkdown([
    new File([text], "Note.md"),
    new File(["other"], "Note.MARKDOWN"),
    new File([""], "Blank.md"),
    new File([], ".private.md"),
    new File([], "image.png"),
  ]);
  const plan = planImport(db, selection);
  assert.equal(plan.skipped, 2);
  const next = importBatch(db, plan);
  assert.equal(next.notes[0].text, text);
  assert.deepEqual(
    next.notes.map((n) => n.title),
    ["Note", "Note (2)", "Blank"],
  );
  assert.equal(planImport(next, selection).duplicates, 3);
  assert.deepEqual(merge(db, next), next);
  assert.equal(db.notes.length, 0);
});
test("reject unreadable or oversized imports without modifying the collection", async () => {
  await assert.rejects(
    readMarkdown([new File([Uint8Array.of(255)], "bad.md")]),
    /UTF-8/,
  );
  assert.throws(
    () =>
      importBatch(db, { notes: [{ title: "Big", text: "x".repeat(4000000) }] }),
    /too large/,
  );
  assert.equal(db.notes.length, 0);
});
