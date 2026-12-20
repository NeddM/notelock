import { readMarkdown, planImport, importBatch } from "/import.js";
import { icons } from "/icons.js";
import { load, save, merge, same } from "/model.js";
import { newCode, connect } from "/sync.js";
icons();
document.documentElement.classList.toggle(
  "dark",
  localStorage.theme === "dark",
);
import { marked } from "/marked.js";
import purify from "/purify.js";
const $ = (s) => document.querySelector(s),
  title = $("#title"),
  body = $("textarea"),
  status = $("output"),
  dialog = $("dialog"),
  code = $("#code");
navigator.serviceWorker.register("/sw.js");
navigator.locks.request("inkchain", { ifAvailable: true }, async (lock) => {
  if (!lock) {
    document.body.textContent =
      "Tiznal is open in another tab. Close it and reload this page.";
    return;
  }
  const uuid = () => crypto.randomUUID(),
    writer = uuid();
  let alpha = false;
  const narrow = () => matchMedia("(max-width:600px)").matches;
  const focus = (on) => document.body.classList.toggle("focus", on);
  $("#panel").onclick = () => focus(!document.body.classList.contains("focus"));
  $("#theme").onclick = () => {
    localStorage.theme = document.documentElement.classList.toggle("dark")
      ? "dark"
      : "light";
  };
  $("#sort").onclick = () => {
    alpha = !alpha;
    $("#sort").title = alpha ? "Sort by date" : "Sort by title";
    render(false);
  };
  document.addEventListener("keydown", (e) => {
    if ($("dialog[open]") || !(e.metaKey || e.ctrlKey)) return;
    const k = e.key.toLowerCase();
    if (k === "k") {
      e.preventDefault();
      focus(false);
      $("#search").focus();
    }
    if (e.target === body && ["b", "i"].includes(k)) {
      e.preventDefault();
      $("#tools button:nth-child(" + (k === "b" ? 1 : 2) + ")").click();
    }
  });
  title.onkeydown = (e) => {
    if (e.key === "Enter" && !preview) body.focus();
  };
  let db = load(),
    active = db.notes[0]?.id,
    secret = localStorage.chain,
    preview = false,
    busy = false,
    failed = false;
  // A missing revision is obsolete only if the other replica has observed it.
  function persist() {
    try {
      save(db);
      failed = false;
    } catch {
      failed = true;
      status.textContent = "Storage full. Export your changes.";
    }
  }
  const current = () => db.notes.find((x) => x.id === active);
  function edit(add = false, del = false) {
    const old = add ? null : current();
    const n = (db.clock[writer] = (db.clock[writer] || 0) + 1);
    if (old) db.notes = db.notes.filter((x) => x !== old);
    if (!del) {
      active = uuid();
      db.notes.unshift({
        id: active,
        group: old?.group || uuid(),
        w: writer,
        n,
        time: Date.now(),
        title: add ? "" : title.value,
        text: add ? "" : body.value,
      });
    } else active = db.notes[0]?.id;
    persist();
    render(add || del);
    if (!failed)
      status.textContent = secret
        ? "Saved locally · Sync pending"
        : "Saved locally";
  }
  function render(reset = true) {
    const note = current();
    if (reset) {
      title.value = note?.title || "";
      body.value = note?.text || "";
    }
    if (preview)
      $("article").innerHTML = purify.sanitize(marked.parse(body.value), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ["img", "style", "form", "input", "video", "audio"],
        FORBID_ATTR: ["style", "id", "name"],
      });
    const words = (body.value.match(/\S+/g) || []).length,
      chars = Array.from(body.value).length;
    $("#stats").textContent =
      words +
      (words === 1 ? " word" : " words") +
      " · " +
      chars +
      (chars === 1 ? " character" : " characters");
    const nav = $("nav");
    nav.replaceChildren();
    $("#count").textContent = "NOTES　" + db.notes.length;
    $("#name").textContent = title.value || "Untitled";
    $("#date").textContent = new Date(
      note?.time || Date.now(),
    ).toLocaleDateString("en-US", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const groups = new Map();
    for (const x of db.notes)
      groups.set(x.group, (groups.get(x.group) || 0) + 1);
    for (const x of alpha
      ? [...db.notes].sort((a, b) => a.title.localeCompare(b.title, "en"))
      : db.notes) {
      if (
        !(x.title + " " + x.text)
          .toLowerCase()
          .includes($("#search").value.toLowerCase())
      )
        continue;
      const btn = document.createElement("button"),
        label = document.createElement("strong"),
        snippet = document.createElement("span");
      label.textContent =
        (groups.get(x.group) > 1 ? "⚠ Version · " : "") +
        (x.title || "Untitled");
      snippet.textContent = x.text.slice(0, 70) || "Empty note";
      const time = document.createElement("time");
      time.textContent = new Date(x.time).toLocaleString("en-US", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      btn.append(label, snippet, time);
      btn.classList.toggle("active", x === note);
      btn.onclick = () => {
        if (narrow()) focus(true);
        active = x.id;
        render();
      };
      nav.append(btn);
    }
    if (!nav.childElementCount) {
      const p = document.createElement("p");
      p.textContent = db.notes.length
        ? "No matches found."
        : "Start typing or select New note.";
      nav.append(p);
    }
  }
  const importer = $("#importDialog"),
    summary = $("#summary"),
    accept = $("#accept");
  let selection,
    reviewed,
    generation = 0;
  function review() {
    reviewed = planImport(db, selection);
    const { notes, duplicates, skipped } = reviewed;
    summary.textContent =
      "Ready to import: " +
      notes.length +
      " · Duplicates: " +
      duplicates +
      " · Skipped: " +
      skipped;
    $("#titles").textContent =
      notes
        .slice(0, 20)
        .map((n) => n.title)
        .join("\n") + (notes.length > 20 ? "\n…" : "");
    accept.disabled = !notes.length || failed;
    if (failed)
      summary.textContent = "Save or export pending changes before importing.";
  }
  $("#openImport").onclick = () => importer.showModal();
  $("#cancelImport").onclick = () => importer.close();
  importer.onclose = () => {
    generation++;
    selection = reviewed = null;
    summary.textContent = $("#titles").textContent = "";
    accept.disabled = true;
  };
  $("#chooseFiles").onclick = () => $("#files").click();
  $("#chooseFolder").onclick = () => $("#folder").click();
  $("#chooseFolder").hidden = !("webkitdirectory" in $("#folder"));
  let reading = false;
  for (const picker of importer.querySelectorAll("input")) {
    picker.onchange = async () => {
      if (!picker.files.length || reading) return;
      const id = generation;
      reading = true;
      accept.disabled = true;
      summary.textContent = "Reading Markdown…";
      $("#titles").textContent = "";
      const files = Array.from(picker.files);
      picker.value = "";
      try {
        const result = await readMarkdown(files);
        if (id === generation && importer.open) {
          selection = result;
          review();
        }
      } catch (error) {
        if (id === generation) summary.textContent = error.message;
      } finally {
        reading = false;
      }
    };
  }
  accept.onclick = () => {
    if (!selection || failed || reading) return;
    const plan = planImport(db, selection);
    if (JSON.stringify(plan) !== JSON.stringify(reviewed)) {
      review();
      summary.textContent =
        "Notes changed. Review again. " + summary.textContent;
      return;
    }
    if (!plan.notes.length) return;
    let next;
    try {
      next = importBatch(db, plan);
      save(next);
    } catch (error) {
      summary.textContent =
        error.name === "QuotaExceededError"
          ? "Browser storage full. No notes imported."
          : error.message;
      return;
    }
    db = next;
    active = db.notes[0].id;
    $("#search").value = "";
    importer.close();
    render();
    status.textContent = secret
      ? "Saved locally · Sync pending"
      : "Saved locally";
    if (narrow()) focus(true);
  };
  $("#add").onclick = () => {
    $("#search").value = "";
    if (preview) $("#mode").click();
    if (narrow()) focus(true);
    edit(true);
    title.focus();
  };
  $("#remove").onclick = () => {
    if (
      current() &&
      confirm("Delete this version from every browser in the chain?")
    )
      edit(false, true);
  };
  title.oninput = body.oninput = () => edit();
  $("#search").oninput = () => render(false);
  $("#mode").onclick = () => {
    preview = !preview;
    body.hidden = $("#tools").hidden = preview;
    $("article").hidden = !preview;
    $("#mode").setAttribute("aria-label", preview ? "Edit" : "Preview");
    $("#mode span").textContent = preview ? "Edit" : "Preview";
    render(false);
  };
  $("#tools").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const { selectionStart: i, selectionEnd: j } = body,
      w = b.dataset.wrap || "";
    body.setRangeText(
      (b.dataset.prefix || "") +
        w +
        body.value.slice(i, j) +
        (b.dataset.end || w),
      i,
      j,
      "end",
    );
    if (i === j && w) body.setSelectionRange(i + w.length, i + w.length);
    body.focus();
    edit();
  };
  $("#download").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([body.value], { type: "text/markdown" }),
    );
    a.download = (title.value || "Note") + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  async function sync(candidate = secret, joining = false) {
    if (!candidate || busy || failed) return;
    busy = true;
    try {
      const { other, push } = await connect(candidate, joining);
      if (other) {
        if (!joining && same(db, other)) {
          status.textContent = "✓ Synced";
          return;
        }
        const old = current();
        db = merge(db, other);
        if (!current())
          active =
            db.notes.find((x) => x.group === old?.group)?.id || db.notes[0]?.id;
        persist();
        if (failed) return;
        if (old?.id !== active) render();
        else render(false);
        if (joining) {
          localStorage.chain = candidate;
          secret = candidate;
          dialog.close();
        }
        if (same(db, other)) {
          status.textContent = "✓ Synced";
          return;
        }
      }
      const snapshot = JSON.stringify(db);
      await push(snapshot);
      if (snapshot === JSON.stringify(db)) status.textContent = "✓ Synced";
    } catch {
      if (joining)
        $("#error").textContent =
          "Check your code and connection to the server.";
      else status.textContent = "Pending · Retrying…";
    } finally {
      busy = false;
    }
  }
  $("#sync").onclick = () => {
    $("#info").textContent = secret
      ? "This permanent code grants access to all your notes. Keep it private and use it only on your own devices."
      : "Create a chain or paste a code from another browser. Joining shares all your local notes with the chain.";
    $("#create").hidden = $("#join").hidden = !!secret;
    $("#copy").hidden = !secret;
    code.readOnly = !!secret;
    code.value = secret || "";
    $("#error").textContent = "";
    $("#copy").textContent = "Copy code";
    if (!dialog.open) dialog.showModal();
  };
  $("#close").onclick = () => dialog.close();
  $("#copy").onclick = async () => {
    code.select();
    await navigator.clipboard.writeText(code.value);
    $("#copy").textContent = "Copied";
  };
  $("#create").onclick = () => {
    secret = newCode();
    localStorage.chain = secret;
    $("#sync").onclick();
    sync();
  };
  $("#join").onclick = () => sync(code.value.trim(), true);
  status.textContent = secret ? "Connecting…" : "Only in this browser";
  render();
  sync();
  setInterval(() => sync(), 2000);
  await new Promise(() => {});
});
