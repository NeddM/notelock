import test from "node:test";
import assert from "node:assert/strict";
import { createController } from "../public/controller.js";

test("failed persistence blocks sync even when a previous push completes", async () => {
  const log = [];
  let release,
    pushes = 0;
  const c = createController({
    initial: { clock: {}, notes: [] },
    storage: {
      chain: "test",
      save() {
        throw Error("quota");
      },
    },
    report: (text) => log.push(text),
    connect: async () => ({
      push: () =>
        new Promise((resolve) => {
          pushes++;
          release = resolve;
        }),
    }),
  });
  const first = c.sync();
  await Promise.resolve();
  c.edit(null, { title: "draft", text: "keep" });
  await c.saved;
  release();
  await first;
  await c.sync();
  assert.equal(pushes, 1);
  assert.equal(c.db.notes[0].text, "keep");
  assert.match(log.at(-1), /Save failed/);
  assert(!log.some((x) => x.includes("Synced")));
});

test("a third concurrent edit survives resolution of a selected pair", async () => {
  const notes = ["a", "b", "c"].map((w) => ({
    w,
    id: w,
    group: "shared",
    n: 1,
    title: w,
    text: w,
    time: 1,
  }));
  const c = createController({
    initial: { clock: { a: 1, b: 1, c: 1 }, notes },
    storage: { save() {} },
    report() {},
  });
  await c.replaceVersions(notes.slice(0, 2), {
    title: "draft",
    text: "combined",
  });
  assert.deepEqual(
    c.db.notes.map((x) => x.text),
    ["combined", "c"],
  );
  await assert.rejects(
    c.replaceVersions(notes.slice(0, 2), notes[0]),
    /changed/,
  );
});
