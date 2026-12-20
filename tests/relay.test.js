import test from "node:test";
import assert from "node:assert/strict";
import { relay } from "../relay.js";
import { generateKeyPairSync, createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
const hash = (s) => createHash("sha256").update(s).digest("hex");
test("invitations expire, cancel and allow one approved member only", (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/tiznal-test-");
  t.after(() => fs.rmSync(dir, { recursive: true }));
  let now = 0;
  const handle = relay(dir, () => now);
  const group = hash("group"),
    owner = hash("owner"),
    guest = hash("guest");
  const member = (token) => ({
    id: hash(token),
    publicKey: generateKeyPairSync("rsa", { modulusLength: 3072 })
      .publicKey.export({ format: "der", type: "spki" })
      .toString("base64"),
  });
  const invitation = hash("invite"),
    envelope = "x".repeat(512);
  const call = (action, token = owner, extra = {}) =>
    handle({ action, group, token, ...extra });
  call("create", owner, { member: member(owner), body: envelope, envelope });
  const candidate = member(guest);
  const invite = () => call("invite", owner, { digest: hash(invitation) });
  const claim = () => call("claim", guest, { member: candidate, invitation });
  invite();
  now += 120001;
  assert.equal(claim().status, 403);
  invite();
  call("cancel");
  assert.equal(claim().status, 403);
  invite();
  assert(claim().until);
  assert.equal(claim().status, 403);
  assert.equal(call("read", guest).status, 403);
  const { rev } = call("read");
  assert.equal(
    call("approve", guest, {
      target: candidate.id,
      publicKey: candidate.publicKey,
      envelope,
      rev,
    }).status,
    403,
  );
  assert(
    call("approve", owner, {
      target: candidate.id,
      publicKey: candidate.publicKey,
      envelope,
      rev,
    }).rev,
  );
  assert.equal(claim().status, 403);
  assert.equal(call("read", guest).body, envelope);
  assert.equal(call("invite", guest).status, 403);

  const latest = call("read").rev;
  const rotation = {
    target: candidate.id,
    envelopes: { [hash(owner)]: envelope },
    rev: latest,
    body: "y".repeat(512),
  };
  assert.equal(call("rotate", guest, rotation).status, 403);
  assert.equal(call("rotate", owner, { ...rotation, rev }).status, 409);
  assert.equal(call("read", guest).body, envelope);
  invite();
  assert(call("rotate", owner, rotation).rev);
  assert.equal(call("read", guest).status, 403);
  assert.equal(
    call("write", guest, { body: envelope, rev: latest }).status,
    403,
  );
  assert.equal(
    call("write", owner, { body: envelope, rev: latest }).status,
    409,
  );
  assert.equal(call("read").body, rotation.body);
  assert.equal(claim().status, 403);
});
