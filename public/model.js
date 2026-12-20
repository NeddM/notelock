export function merge(a, b) {
  const clock = { ...a.clock };
  for (const [w, n] of Object.entries(b.clock))
    clock[w] = Math.max(clock[w] || 0, n);
  const unseen = (x, d) => (d.clock[x.w] || 0) < x.n;
  const ids = new Set(b.notes.map((x) => x.id));
  return {
    clock,
    notes: [
      ...a.notes.filter((x) => ids.has(x.id) || unseen(x, b)),
      ...b.notes.filter((x) => unseen(x, a)),
    ].sort((x, y) => y.time - x.time || x.id.localeCompare(y.id)),
  };
}

export function load() {
  return JSON.parse(localStorage.ink || '{"clock":{},"notes":[]}');
}
export function save(db) {
  localStorage.ink = JSON.stringify(db);
}
export function same(a, b) {
  const ids = new Set(a.notes.map((x) => x.id));
  return (
    a.notes.length === b.notes.length &&
    b.notes.every((x) => ids.has(x.id)) &&
    Object.keys(a.clock).length === Object.keys(b.clock).length &&
    Object.entries(a.clock).every(([w, n]) => b.clock[w] === n)
  );
}
