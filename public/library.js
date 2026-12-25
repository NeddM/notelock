export const pathOf = (note) =>
  (note?.folder ?? []).map((part) => part.name).join("/");
const validName = (s) =>
  typeof s === "string" &&
  s.trim() === s &&
  s.length > 0 &&
  s.length <= 100 &&
  ![".", ".."].includes(s) &&
  !s.includes("/") &&
  Array.from(s).every((c) => c.charCodeAt(0) >= 32);
export function metadata(note) {
  const result = {};
  for (const flag of ["favorite", "pinned"]) {
    if (note?.[flag] !== undefined) {
      if (typeof note[flag] !== "boolean")
        throw Error("Invalid note preference.");
      result[flag] = note[flag];
    }
  }
  if (note?.folder !== undefined) {
    const folder = note.folder;
    if (
      !Array.isArray(folder) ||
      folder.length > 24 ||
      !folder.every((p) => validName(p?.id) && validName(p.name)) ||
      new Set(folder.map((p) => p.id)).size !== folder.length
    )
      throw Error("Invalid folder path.");
    result.folder = folder.map(({ id, name }) => ({ id, name }));
  }
  if (note?.tags !== undefined) {
    if (
      !Array.isArray(note.tags) ||
      note.tags.length > 50 ||
      !note.tags.every(validName)
    )
      throw Error("Use up to 50 tags of 1–100 characters without slashes.");
    result.tags = [...note.tags];
  }
  return result;
}
export function catalog(notes) {
  const paths = new Map(),
    tags = new Set();
  for (const note of notes) {
    const parts = note.folder ?? [];
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i);
      paths.set(pathOf({ folder: prefix }), prefix);
    }
    for (const tag of note.tags ?? []) tags.add(tag);
  }
  return { paths, tags };
}
export function folderFor(value, paths) {
  const parts = value.trim() ? value.split("/").map((s) => s.trim()) : [];
  if (parts.length > 24 || !parts.every(validName))
    throw Error("Use up to 24 non-empty folder names separated by /.");
  return parts.map(
    (name, i) =>
      paths.get(parts.slice(0, i + 1).join("/"))?.at(-1) ?? {
        id: crypto.randomUUID(),
        name,
      },
  );
}
export function organize(db, note, value, tagText, whole) {
  if (!db.notes.includes(note)) throw Error("Note changed. Reopen Organize.");
  const paths = catalog(db.notes).paths;
  const target = folderFor(value, paths);
  const tags = [
    ...new Set(
      tagText
        .split(",")
        .map((s) => s.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean),
    ),
  ];
  const source = pathOf(note),
    dest = pathOf({ folder: target });
  const moving = whole && source && source !== dest;
  if (moving) {
    if (!dest || paths.has(dest) || dest.startsWith(source + "/"))
      throw Error("Choose a new path outside this folder.");
    target.at(-1).id = note.folder.at(-1).id;
  }
  const w = crypto.randomUUID();
  let n = 0;
  const notes = db.notes.map((original) => {
    const path = pathOf(original);
    const child = moving && (path === source || path.startsWith(source + "/"));
    if (original !== note && !child) return original;
    const folder = child
      ? [...target, ...original.folder.slice(note.folder.length)]
      : target;
    return {
      ...original,
      ...metadata({ folder, tags: original === note ? tags : original.tags }),
      id: crypto.randomUUID(),
      w,
      n: ++n,
      time: Date.now(),
    };
  });
  return { clock: { ...db.clock, [w]: n }, notes };
}
export function matches(note, folder, tag) {
  const path = pathOf(note);
  return (
    (!folder || path === folder || path.startsWith(folder + "/")) &&
    (!tag || note.tags?.includes(tag))
  );
}

// Compile once per search. Quoted and escaped text is always literal.
export function compileSearch(input) {
  const tests = [];
  let i = 0;
  while (i < input.length) {
    if (/\s/.test(input[i])) {
      i++;
      continue;
    }
    const negative =
      input[i] === "-" && i + 1 < input.length && !/\s/.test(input[i + 1]);
    if (negative) i++;
    let field = "";
    for (const prefix of ["tag:", "folder:", "title:"]) {
      if (input.slice(i, i + prefix.length).toLowerCase() === prefix) {
        field = prefix;
        i += prefix.length;
        break;
      }
    }
    let quoted = false,
      value = "";
    while (i < input.length && (quoted || !/\s/.test(input[i]))) {
      const char = input[i++];
      if (char === '"') quoted = !quoted;
      else if (char === "\\" && i < input.length && /["\\\s-]/.test(input[i]))
        value += input[i++];
      else value += char;
    }
    if (quoted)
      return { error: "Close the double quote to finish the phrase." };
    if (!value)
      return {
        error: field
          ? "Enter a value after " + field
          : "Enter text between the quotes.",
      };
    tests.push({ negative, field, value: value.toLowerCase() });
  }
  return {
    test(note) {
      let title, text, path;
      for (const { negative, field, value } of tests) {
        let found;
        if (field === "tag:")
          found = !!note.tags?.some((tag) => tag.toLowerCase() === value);
        else if (field === "folder:") {
          path ??= pathOf(note).toLowerCase();
          found = path === value || path.startsWith(value + "/");
        } else {
          title ??= note.title.toLowerCase();
          found = title.includes(value);
          if (!found && !field) {
            text ??= note.text.toLowerCase();
            found = text.includes(value);
          }
        }
        if (found === negative) return false;
      }
      return true;
    },
  };
}
