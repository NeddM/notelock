import { metadata } from "./library.js";
import { merge, same } from "./model.js";

export function createController({
  initial,
  storage,
  connect,
  report,
  onSaved,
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
        if (next === db) {
          report(local());
          onSaved?.();
        }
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
      onSaved?.();
    } finally {
      pending--;
    }
  }
  async function replaceVersions(originals, fields) {
    const old = originals[0];
    if (
      !old ||
      originals.some((x) => x.group !== old.group || !db.notes.includes(x))
    )
      throw Error(
        "These versions changed. Reopen the note and review the latest changes.",
      );
    const n = (db.clock[writer] || 0) + 1;
    const revision = {
      ...metadata(old),
      title: fields.title,
      text: fields.text,
      group: old.group,
      id: crypto.randomUUID(),
      time: Date.now(),
      w: writer,
      n,
    };
    await atomic({
      clock: { ...db.clock, [writer]: n },
      notes: [revision, ...db.notes.filter((x) => !originals.includes(x))],
    });
    return revision.id;
  }
  function edit(old, fields) {
    const n = (db.clock[writer] || 0) + 1;
    const notes = db.notes.filter((x) => x !== old);
    if (fields)
      notes.unshift({
        ...metadata(old),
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
        await storage.setChain(candidate);
        paired();
      }
      const sent = db;
      if (!other || !same(db, other)) await push(JSON.stringify(sent));
      if (!failed && !pending && sent === db) {
        report("✓ Synced");
        return "synced";
      }
    } catch (error) {
      if (error.status === 413 && !joining && !failed && !pending) {
        report("Sync size limit reached · Saved locally");
        return;
      }
      if (error.status === 403 && !joining && !failed && !pending) {
        report("Access denied · Local only");
        return;
      }
      if (joining) invalid();
      else if (!failed && !pending) report("Pending · Retrying…");
      return "retry";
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
    get busy() {
      return busy;
    },
    get pending() {
      return pending;
    },
    get saved() {
      return tail;
    },
    replaceVersions,
    atomic,
    commit,
    edit,
    sync,
  };
}
