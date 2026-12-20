export interface Note {
  group: string;
  title: string;
  text: string;
}

// A logical note keeps its group across revisions and concurrent branches.
export interface Revision extends Note {
  id: string;
  w: string;
  n: number;
  time: number;
}

export type Clock = Record<string, number>;
export interface Collection {
  clock: Clock;
  notes: Revision[];
}

export function merge(a: Collection, b: Collection): Collection {
  const clock = { ...a.clock };
  for (const [w, n] of Object.entries(b.clock))
    clock[w] = Math.max(clock[w] || 0, n);
  const unseen = (x: Revision, d: Collection) => (d.clock[x.w] || 0) < x.n;
  const ids = new Set(b.notes.map((x) => x.id));
  return {
    clock,
    notes: [
      ...a.notes.filter((x) => ids.has(x.id) || unseen(x, b)),
      ...b.notes.filter((x) => unseen(x, a)),
    ].sort((x, y) => y.time - x.time || x.id.localeCompare(y.id)),
  };
}

export function load(): Collection {
  return JSON.parse(localStorage.ink || '{"clock":{},"notes":[]}');
}
export function save(db: Collection): void {
  localStorage.ink = JSON.stringify(db);
}
export function same(a: Collection, b: Collection): boolean {
  const ids = new Set(a.notes.map((x) => x.id));
  return (
    a.notes.length === b.notes.length &&
    b.notes.every((x) => ids.has(x.id)) &&
    Object.keys(a.clock).length === Object.keys(b.clock).length &&
    Object.entries(a.clock).every(([w, n]) => b.clock[w] === n)
  );
}
