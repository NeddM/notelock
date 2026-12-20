import { migrate } from "../public/storage.js";
import test from "node:test";
import assert from "node:assert/strict";
import alpha from "./fixtures/v0.2.0-alpha.json" with { type: "json" };
test("retry interrupted migration and never reimport a verified legacy snapshot", async () => {
  let value;
  const legacy = () => alpha.profile;
  const store = {
    read: () => value,
    write: (x) => {
      value = x;
      throw Error("interrupted");
    },
  };
  await assert.rejects(migrate(store, legacy), /interrupted/);
  assert.deepEqual(await migrate(store, () => assert.fail()), alpha.profile);
  assert.deepEqual(await migrate(store, () => assert.fail()), alpha.profile);
});
test("quota failure, invalid records and failed readback stop startup", async () => {
  const store = {
    read: () => undefined,
    write() {
      throw Error("quota");
    },
  };
  await assert.rejects(
    migrate(store, () => alpha.profile),
    /quota/,
  );
  await assert.rejects(
    migrate(store, () => ({ ...alpha.profile, clock: {} })),
    /Invalid/,
  );
  await assert.rejects(
    migrate({ ...store, write() {} }, () => alpha.profile),
    /verification/,
  );
});

import { boundedHistory, writeWithHistory } from "../public/storage.js";
test("bound history and retry a quota failure with the latest notes intact", async () => {
  const entries = Array.from({ length: 45 }, (_, time) => ({
    ...alpha.profile.notes[0],
    time,
  }));
  assert.deepEqual(boundedHistory(entries), entries.slice(0, 30));
  let saved;
  const write = async (record) => {
    if (record.history.length)
      throw new DOMException("full", "QuotaExceededError");
    saved = record;
  };
  await writeWithHistory(write, { data: alpha.profile }, entries);
  assert.deepEqual(saved, { data: alpha.profile, history: [] });
  await assert.rejects(
    writeWithHistory(
      async () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      { data: alpha.profile },
      entries,
    ),
    /full/,
  );
});
