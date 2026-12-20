import { organize, pathOf, matches } from "../public/library.js";
import { merge } from "../public/model.js";
import test from "node:test";
import assert from "node:assert/strict";
test("moving a subtree preserves identity, prevents cycles and merges concurrent edits", () => {
  const db = {
    notes: [1, 2].map((n) => ({
      id: String(n),
      w: "w",
      n,
      group: String(n),
      title: "Test",
      text: "",
      time: n,
    })),
    clock: { w: 2 },
  };
  let a = organize(db, db.notes[0], "Field", " Bird, #bird ");
  a = organize(a, a.notes[1], "Field/Birds", "");
  assert.throws(() => organize(a, a.notes[0], "Field/Birds/Field", "", true));
  const b = organize(a, a.notes[0], "Research/Trips", "bird", true);
  assert.equal(pathOf(b.notes[1]), "Research/Trips/Birds");
  assert.equal(b.notes[1].folder[1].id, a.notes[0].folder[0].id);
  assert(matches(b.notes[0], "Research", "bird"));
  const c = organize(a, a.notes[0], "Other", "bird");
  assert.equal(merge(b, c).notes.length, 3);
});
