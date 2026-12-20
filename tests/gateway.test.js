import test from "node:test";
import assert from "node:assert/strict";
import { gateway } from "../gateway.js";
const password = "a".repeat(64);
const env = { TIZNAL_PROXY: "1", TIZNAL_PUBLIC_URL: "https://notes.test" };
const headers = {
  host: "notes.test",
  origin: env.TIZNAL_PUBLIC_URL,
  "x-forwarded-proto": "https",
  "x-tiznal-client": "127.0.0.1",
  authorization:
    "Basic " + Buffer.from("tiznal:" + password).toString("base64"),
};
test("proxy requires canonical origin and HTTPS", () => {
  for (const value of [
    undefined,
    "http://host",
    "https://host/path",
    "https://user@host",
  ])
    assert.throws(() =>
      gateway(password, { ...env, TIZNAL_PUBLIC_URL: value }),
    );
  const { check } = gateway(password, env);
  assert.equal(check({ headers }), 200);
  for (const extra of [
    { host: "other.test" },
    { origin: "https://other.test" },
    { "x-forwarded-proto": "http" },
    { "x-tiznal-client": undefined },
  ])
    assert(check({ headers: { ...headers, ...extra } }) >= 400);
  assert.equal(
    gateway(password, { ...env, TIZNAL_REGISTRATION: "closed" }).allowCreate,
    false,
  );
});
test("failed authentication is throttled per client and expires", () => {
  let now = 0;
  const { check } = gateway(password, env, () => now);
  for (let i = 0; i < 10; i++)
    assert.equal(
      check({
        headers: {
          ...headers,
          authorization: "wrong",
          "x-forwarded-for": String(i),
        },
      }),
      401,
    );
  assert.equal(check({ headers }), 429);
  assert.equal(
    check({ headers: { ...headers, "x-tiznal-client": "127.0.0.2" } }),
    200,
  );
  now = 60001;
  assert.equal(check({ headers }), 200);
});
