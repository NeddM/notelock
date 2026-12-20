import { merge, same } from "./model.js";

export function createController({
  initial,
  storage,
  connect,
  report,
  changed,
  paired,
  invalid,
}) {
  let db = initial,
    busy = false,
    failed = false,
    pending = 0,
    tail = Promise.resolve();
  const writer = crypto.randomUUID();
  const local = () =>
    storage.chain ? "Saved locally · Sync pending" : "Saved locally";
  function commit(next, action) {
    db = next;
    pending++;
    report("Saving…");
    tail = tail.then(async () => {
      try {
        await storage.save(next, action);
        failed = false;
        if (next === db) report(local());
      } catch {
        failed = true;
        report("Save failed. Export your changes before leaving.");
      } finally {
        pending--;
      }
    });
    return tail;
  }
  // External batches become visible only after a successful transaction.
  async function atomic(next, action) {
    if (failed || pending)
      throw Error("Wait for a successful save before importing.");
    pending++;
    try {
      await storage.save(next, action);
      db = next;
      report(local());
    } finally {
      pending--;
    }
  }
  function edit(old, fields) {
    const n = (db.clock[writer] || 0) + 1;
    const notes = db.notes.filter((x) => x !== old);
    if (fields)
      notes.unshift({
        ...fields,
        id: crypto.randomUUID(),
        group: old?.group || crypto.randomUUID(),
        w: writer,
        n,
        time: Date.now(),
      });
    commit(
      { clock: { ...db.clock, [writer]: n }, notes },
      fields ? {} : { deleted: old?.id },
    );
    return notes[0]?.id;
  }
  async function sync(candidate = storage.chain, joining = false) {
    if (!candidate || busy || failed || pending) return;
    busy = true;
    try {
      const { other, push } = await connect(candidate, joining);
      if (failed || pending) return;
      if (other && !same(db, other)) {
        const next = merge(db, other);
        if (!same(db, next)) {
          const previous = db;
          const saved = commit(next);
          changed(previous);
          await saved;
          if (failed || pending || db !== next) return;
        }
      }
      if (joining) {
        storage.chain = candidate;
        paired();
      }
      const sent = db;
      if (!other || !same(db, other)) await push(JSON.stringify(sent));
      if (!failed && !pending && sent === db) report("✓ Synced");
    } catch {
      if (joining) invalid();
      else if (!failed && !pending) report("Pending · Retrying…");
    } finally {
      busy = false;
    }
  }
  return {
    get db() {
      return db;
    },
    get failed() {
      return failed;
    },
    get pending() {
      return pending;
    },
    get saved() {
      return tail;
    },
    atomic,
    commit,
    edit,
    sync,
  };
}
