const limit = 4_000_000;
const tooLarge =
  "Collection too large. Import a smaller selection (4 MB total including existing notes).";
export async function readMarkdown(files) {
  const entries = [];
  let skipped = 0,
    bytes = 0;
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    const parts = path.split("/");
    if (
      parts.some((part) => part.startsWith(".")) ||
      !/^.+\.(md|markdown)$/i.test(file.name)
    ) {
      skipped++;
      continue;
    }
    bytes += file.size;
    if (bytes > limit) throw Error(tooLarge);
    const title = parts
      .slice(parts.length > 1 ? 1 : 0)
      .join(" / ")
      .replace(/\.(md|markdown)$/i, "");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      if (text.includes("\0")) throw Error();
    } catch {
      throw Error(
        "Cannot read " + path + " as UTF-8 Markdown. No notes imported.",
      );
    }
    entries.push({ title, text });
  }
  return { entries, skipped };
}

export function planImport(db, selection) {
  const byTitle = new Map();
  const add = (title, text) => {
    if (!byTitle.has(title)) byTitle.set(title, new Set());
    byTitle.get(title).add(text);
  };
  for (const note of db.notes) add(note.title, note.text);
  let duplicates = 0;
  const notes = [];
  for (const entry of selection.entries) {
    let title = entry.title,
      i = 1;
    while (byTitle.has(title) && !byTitle.get(title).has(entry.text))
      title = entry.title + " (" + ++i + ")";
    if (byTitle.has(title)) {
      duplicates++;
      continue;
    }
    add(title, entry.text);
    notes.push({ title, text: entry.text });
  }
  return { notes, duplicates, skipped: selection.skipped };
}

export function importBatch(db, plan) {
  const w = crypto.randomUUID(),
    time = Date.now();
  const notes = plan.notes.map((note, index) => ({
    ...note,
    id: crypto.randomUUID(),
    group: crypto.randomUUID(),
    w,
    n: index + 1,
    time: time - index,
  }));
  const next = {
    clock: { ...db.clock, [w]: notes.length },
    notes: [...notes, ...db.notes],
  };
  if (new TextEncoder().encode(JSON.stringify(next)).length > limit)
    throw Error(tooLarge);
  return next;
}
