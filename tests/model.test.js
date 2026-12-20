import test from "node:test";
import assert from "node:assert/strict";
import { merge, same } from "../public/model.js";
const note = (w, time) => ({ id: w, group: "a", n: 1, w, time });
const a = { clock: { a: 1 }, notes: [note("a", 1)] };
const b = { clock: { a: 1, b: 1 }, notes: [note("b", 2)] };
const c = { clock: { a: 1, c: 1 }, notes: [note("c", 3)] };
const deleted = { clock: { a: 2 }, notes: [] };
test("convergence and duplicate delivery", () => {
  assert.deepEqual(merge(a, b), b);
  assert.deepEqual(merge(b, c), merge(c, b));
  assert.deepEqual(merge(b, c).notes, [...c.notes, ...b.notes]);
  assert(same(merge(b, b), b));
});
test("deletion only replaces observed revisions", () => {
  assert.deepEqual(merge(a, deleted).notes, []);
  assert.deepEqual(merge(b, deleted).notes, b.notes);
});
