import test from "node:test";
import assert from "node:assert/strict";
import { scheduleSync } from "../public/schedule.js";
const flush = () => new Promise((resolve) => setImmediate(resolve));
test("suspended tab wakes once, ignores late notifications and polls after lost events", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 });
  const tick = async (n) => {
    t.mock.timers.tick(n);
    await flush();
  };
  let calls = 0,
    waits = 0,
    late,
    signal;
  const wake = scheduleSync({
    chain: () => "{}",
    blocked: () => false,
    sync: async () => {
      calls++;
      return "synced";
    },
    watch: async (_, s) => {
      waits++;
      if (waits === 1) {
        signal = s;
        return new Promise((resolve) => (late = resolve));
      }
      throw Error("unsupported");
    },
  });
  await tick(1);
  wake();
  wake();
  await tick(1);
  assert(signal.aborted);
  late();
  await tick(500);
  assert.equal(calls, 2);
  await tick(1500);
  assert.equal(calls, 3);
  assert.equal(waits, 2);
});
test("retry uses bounded jitter and resumes on connectivity", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let attempts = 0;
  const wake = scheduleSync({
    chain: () => "{}",
    blocked: () => false,
    random: () => 0.5,
    sync: async () => {
      attempts++;
      return "retry";
    },
  });
  t.mock.timers.tick(1);
  await flush();
  for (const ms of [1500, 3000, 6000, 12000, 22500, 22500]) {
    const before = attempts;
    t.mock.timers.tick(ms - 1);
    await flush();
    assert.equal(attempts, before);
    t.mock.timers.tick(1);
    await flush();
    assert.equal(attempts, before + 1);
  }
  wake();
  t.mock.timers.tick(1);
  await flush();
  assert.equal(attempts, 8);
});
