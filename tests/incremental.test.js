import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { relay } from "../relay.js";
import { create, managed, rotate } from "../public/device.js";

for (const size of [100, 10000])
  test(
    "incremental transfer and recovery with " + size + " notes",
    async (t) => {
      const dir = fs.mkdtempSync(os.tmpdir() + "/tiznal-delta-");
      t.after(() => fs.rmSync(dir, { recursive: true }));
      let server = relay(dir),
        bytes = 0;
      function send(input) {
        const result = server(input);
        bytes +=
          Buffer.byteLength(JSON.stringify(input)) +
          Buffer.byteLength(JSON.stringify(result));
        return result;
      }
      t.mock.method(globalThis, "fetch", async (_, options) => {
        const result = send(JSON.parse(options.body));
        return Response.json(result, { status: result.status || 200 });
      });
      const initial = {
        clock: { a: size },
        notes: Array.from({ length: size }, (_, i) => ({
          id: String(i),
          group: String(i),
          w: "a",
          n: i + 1,
          time: i,
          title: "Note " + i,
          body: "x".repeat(128),
        })),
      };
      const profile = await create(initial);
      const credentials = { group: profile.group, token: profile.token };
      bytes = 0;
      const full = send({ ...credentials, action: "read" });
      const oldIdle = bytes;
      const next = {
        clock: { a: size + 1 },
        notes: [
          {
            ...initial.notes[0],
            id: "new",
            n: size + 1,
            body: "y".repeat(128),
          },
          ...initial.notes.slice(1),
        ],
      };
      const oldEdit =
        oldIdle +
        Buffer.byteLength(
          JSON.stringify({
            ...credentials,
            action: "write",
            rev: full.rev,
            body: "x".repeat(
              4 * Math.ceil((Buffer.byteLength(JSON.stringify(next)) + 28) / 3),
            ),
          }),
        ) +
        Buffer.byteLength(JSON.stringify({ rev: full.rev }));
      const reader = await import("../public/device.js?reader=" + size);
      const stale = await reader.managed(profile);
      await managed(profile);
      bytes = 0;
      const writer = await managed(profile);
      const idle = bytes;
      await writer.push(JSON.stringify(next));
      const edit = bytes;
      bytes = 0;
      assert.deepEqual((await reader.managed(profile)).other, next);
      const receive = bytes;
      t.diagnostic(
        JSON.stringify({ size, oldIdle, idle, oldEdit, edit, receive }),
      );
      assert(idle < 500 && edit < 1500 && receive < 1500);
      await assert.rejects(stale.push(JSON.stringify(initial)), {
        status: 409,
      });
      assert.equal(send({ ...credentials, action: "read" }).status, 409);
      for (let i = 0; i < 2; i++) {
        next.notes.pop();
        next.clock.a++;
        await (await managed(profile)).push(JSON.stringify(next));
      }
      server = relay(dir);
      assert.deepEqual((await reader.managed(profile)).other, next);
      const cold = await import("../public/device.js?cold=" + size);
      assert.deepEqual((await cold.managed(profile)).other, next);
      if (size === 100) {
        for (let i = 0; i < 30; i++) {
          next.notes.pop();
          next.clock.a++;
          await (await managed(profile)).push(JSON.stringify(next));
        }
        assert(send({ ...credentials, action: "read" }).body);
        assert.deepEqual((await reader.managed(profile)).other, next);
      }
      await rotate(profile);
      assert.deepEqual((await reader.managed(profile)).other, next);
    },
  );
