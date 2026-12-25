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

test("failed sync explains recovery and confirms only the successful retry", async () => {
  let status = 401,
    confirmed = 0,
    message,
    hint,
    uploaded;
  const c = createController({
    initial: { notes: [], clock: {} },
    storage: { chain: "test", save: async () => {} },
    report: (text, detail) => {
      message = text;
      hint = detail;
    },
    onConfirmed: () => confirmed++,
    connect: async () => {
      if (status) throw Object.assign(Error(), { status });
      return { push: async (data) => (uploaded = JSON.parse(data)) };
    },
  });
  c.edit(null, { title: "Local edit", text: "pending" });
  await c.saved;
  for (const [code, expected] of [
    [401, /Login/],
    [403, /Access denied/],
    [413, /size limit/],
    [429, /Too many/],
    [503, /Pending/],
  ]) {
    status = code;
    await c.sync();
    assert.match(message, expected);
    assert(hint);
    assert.equal(confirmed, 0);
  }
  status = 0;
  await c.sync();
  assert.equal(confirmed, 1);
  assert.equal(uploaded.notes[0].text, "pending");
});
