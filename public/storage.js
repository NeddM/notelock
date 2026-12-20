import { enableVault, protect, unlock } from "./vault.js";
import { metadata } from "./library.js";
export function validate(data) {
  const clock = data?.clock,
    ids = new Set(),
    ticks = new Set();
  const valid =
    clock &&
    typeof clock === "object" &&
    !Array.isArray(clock) &&
    Object.values(clock).every((n) => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(data.notes) &&
    data.notes.every((note) => {
      if (
        !note ||
        !["id", "w", "group"].every(
          (k) => typeof note[k] === "string" && note[k],
        ) ||
        !Number.isSafeInteger(note.n) ||
        note.n < 1 ||
        !Object.hasOwn(clock, note.w) ||
        !(clock[note.w] >= note.n) ||
        !Number.isFinite(note.time) ||
        typeof note.text !== "string" ||
        typeof note.title !== "string"
      )
        return false;
      metadata(note);
      const tick = JSON.stringify([note.w, note.n]);
      if (ids.has(note.id) || ticks.has(tick)) return false;
      ids.add(note.id);
      ticks.add(tick);
      return true;
    });
  if (!valid) throw Error("Invalid note collection");
  return data;
}

export async function migrate(store, legacy) {
  let record = await store.read();
  if (record === undefined) {
    const data = validate(legacy());
    const first = { version: 1, data };
    await store.write(first);
    record = await store.read();
    if (JSON.stringify(record) !== JSON.stringify(first))
      throw Error("Migration verification failed");
  }
  if (record?.version !== 1) throw Error("Unsupported storage version");
  return validate(record.data);
}

export async function openStorage(ask) {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("tiznal", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("vault");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.onversionchange = () => db.close();
  function transact(record) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("vault", record ? "readwrite" : "readonly");
      const store = tx.objectStore("vault");
      const request = record
        ? store.put(record, "current")
        : store.get("current");
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || Error("Transaction aborted"));
    });
  }
  let snapshot = await transact(),
    session = null;
  function clearLegacy() {
    localStorage.removeItem("chain");
    localStorage.removeItem("ink");
  }
  if (snapshot?.version === 2) {
    session = await ask(false, (password) => unlock(password, snapshot));
    snapshot = session.record;
    clearLegacy();
  }
  let chain = snapshot?.chain ?? localStorage.chain;
  async function write(record) {
    const value = session
      ? await protect(session.key, session.salt, { ...record, chain })
      : record;
    await transact(value);
  }

  let trash = snapshot?.trash ?? [],
    history = snapshot?.history ?? [];
  const initial = await migrate(
    { read: () => snapshot ?? transact(), write: transact },
    () => JSON.parse(localStorage.ink || '{"clock":{},"notes":[]}'),
  );
  let previous = initial;
  return {
    initial,
    get history() {
      return history;
    },
    get trash() {
      return trash;
    },
    async save(data, action = {}) {
      const ids = new Set(data.notes.map((n) => n.id));
      const groups = new Set(data.notes.map((n) => n.group));
      const removed = previous.notes.filter(
        (n) =>
          !ids.has(n.id) && (!groups.has(n.group) || n.id === action.deleted),
      );
      const nextTrash = [...removed, ...trash].filter(
        (n) => n.id !== action.remove,
      );
      const replaced = previous.notes.filter(
        (n) => !ids.has(n.id) && groups.has(n.group) && n.id !== action.deleted,
      );
      const keep = new Set([...groups, ...nextTrash.map((n) => n.group)]);
      const updated = boundedHistory(
        [...replaced, ...history].filter((n) => keep.has(n.group)),
      );
      history = await writeWithHistory(
        write,
        { version: 1, data: validate(data), trash: nextTrash },
        updated,
      );
      trash = nextTrash;
      previous = data;
    },
    get chain() {
      return chain;
    },
    async setChain(code) {
      if (session)
        await transact(
          await protect(session.key, session.salt, {
            version: 1,
            data: previous,
            history,
            trash,
            chain: code,
          }),
        );
      else if (code) localStorage.chain = code;
      else localStorage.removeItem("chain");
      chain = code;
    },
    get encrypted() {
      return !!session;
    },
    async encrypt(password) {
      if (session) throw Error("Vault already encrypted");
      session = await enableVault(
        password,
        { version: 1, data: previous, history, trash, chain },
        transact,
      );
      clearLegacy();
    },
  };
}

export function boundedHistory(entries) {
  const counts = new Map();
  let remaining = 8000000;
  return entries.filter((entry) => {
    const count = counts.get(entry.group) || 0;
    if (count >= 30) return false;
    const size = new TextEncoder().encode(JSON.stringify(entry)).length;
    if (size > remaining) return false;
    remaining -= size;
    counts.set(entry.group, count + 1);
    return true;
  });
}

export async function writeWithHistory(write, record, history) {
  try {
    await write({ ...record, history });
    return history;
  } catch (error) {
    if (error.name !== "QuotaExceededError" || !history.length) throw error;
    // A failed transaction leaves the previous snapshot intact.
    await write({ ...record, history: [] });
    return [];
  }
}
