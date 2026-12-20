import { zipSync, unzipSync } from "/fflate.js";
import { metadata } from "./library.js";
import { importBatch } from "./import.js";

const encode = (s) => new TextEncoder().encode(s);
const decode = (b) =>
  new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
const path = (i) => "notes/" + String(i + 1).padStart(6, "0") + ".md";
const limit = 16000000;

export function archive(notes) {
  const files = {};
  const entries = notes.map((note, i) => {
    const { title, text } = note;
    const file = path(i);
    files[file] = encode(text);
    return { title, file, ...metadata(note) };
  });
  files["manifest.json"] = encode(
    JSON.stringify({ version: 1, entries }, null, 2),
  );
  // Fixed local ZIP timestamp and stored entries make v1 byte-reproducible.
  return zipSync(files, { level: 0, mtime: new Date(2026, 0, 1) });
}

export function unpack(bytes) {
  const invalid = () => {
    throw Error("Invalid or modified Tiznal backup. No changes made.");
  };
  if (bytes.length > limit) invalid();
  const names = new Set();
  let total = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, size, originalSize, compression }) => {
      total += size;
      if (
        compression !== 0 ||
        size !== originalSize ||
        total > limit ||
        names.has(name) ||
        !(name === "manifest.json" || /^notes\/\d{6}\.md$/.test(name))
      )
        invalid();
      names.add(name);
      return true;
    },
  });
  if (!files["manifest.json"]) invalid();
  const { version, entries } = JSON.parse(decode(files["manifest.json"]));
  if (
    version !== 1 ||
    !Array.isArray(entries) ||
    entries.length + 1 !== names.size
  )
    invalid();
  const notes = entries.map((note, i) => {
    const { file, title } = note;
    if (file !== path(i) || typeof title !== "string" || !files[file])
      invalid();
    return { title, text: decode(files[file]), ...metadata(note) };
  });
  // Reject damaged payloads, mismatched CRCs and unexpected ZIP metadata.
  const canonical = archive(notes);
  if (
    bytes.length !== canonical.length ||
    !bytes.every((x, i) => x === canonical[i])
  )
    invalid();
  return notes;
}

export function setupArchive(state, refresh) {
  const input = document.querySelector("#restoreFile");
  document.querySelector("#backup").onclick = () => {
    if (
      !confirm(
        "Download all active notes as a plaintext ZIP? Anyone with the file can read them. Keep it private.",
      )
    )
      return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([archive(state.db.notes)], { type: "application/zip" }),
    );
    a.download = "tiznal-" + new Date().toISOString().slice(0, 10) + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  document.querySelector("#restore").onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    let notes;
    try {
      if (file.size > limit) throw Error();
      notes = unpack(new Uint8Array(await file.arrayBuffer()));
    } catch {
      return alert("Invalid or modified Tiznal ZIP. No notes imported.");
    }
    if (!notes.length) return alert("This backup is empty.");
    if (
      !confirm(
        "Add " +
          notes.length +
          " notes as new copies? Existing notes remain. Copies will sync if paired.",
      )
    )
      return;
    try {
      document.body.inert = true;
      try {
        await state.atomic(importBatch(state.db, { notes }));
      } finally {
        document.body.inert = false;
      }
      refresh();
    } catch {
      alert(
        "Restore failed. Check free space and collection size. No notes imported.",
      );
    }
  };
}
