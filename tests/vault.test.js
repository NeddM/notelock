import test from "node:test";
import assert from "node:assert/strict";
import { enableVault, unlock, protect } from "../public/vault.js";

test("protect all record fields, reject wrong passwords and preserve data on failed migration", async () => {
  const original = {
    version: 1,
    data: { notes: ["private"] },
    trash: ["gone"],
    history: ["old"],
    chain: "private code",
  };
  let stored = original;
  const phrase = "synthetic vault test";
  await assert.rejects(
    enableVault(phrase, original, () => {
      throw Error("quota");
    }),
    /quota/,
  );
  assert.equal(stored, original);
  const session = await enableVault(phrase, original, (record) => {
    stored = structuredClone(record);
  });
  assert.equal(session.key.extractable, false);
  assert.deepEqual(Object.keys(stored).sort(), [
    "ciphertext",
    "iv",
    "salt",
    "version",
  ]);
  await assert.rejects(unlock("wrong passphrase", stored));
  assert.deepEqual((await unlock(phrase, stored)).record, original);
  const second = await protect(session.key, session.salt, original);
  assert.notDeepEqual(second.iv, stored.iv);
});
