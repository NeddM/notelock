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

export async function openStorage() {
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
  const initial = await migrate(
    { read: () => transact(), write: transact },
    () => JSON.parse(localStorage.ink || '{"clock":{},"notes":[]}'),
  );
  return {
    initial,
    save: (data) => transact({ version: 1, data: validate(data) }),
    get chain() {
      return localStorage.chain;
    },
    set chain(code) {
      localStorage.chain = code;
    },
  };
}
