import { setupCompletion } from "./complete.js";
import { setupCommands } from "./commands.js";
import { showLinks } from "/links.js";
import { setupArchive } from "/archive.js";
import { readMarkdown, planImport, importBatch } from "/import.js";
import {
  compileSearch,
  catalog,
  matches,
  metadata,
  organize,
  pathOf,
} from "/library.js";
import { icons } from "/icons.js";
import { createController } from "/controller.js";
import { openStorage } from "/storage.js";
import { connect } from "/sync.js";
import { scheduleSync } from "/schedule.js";
import { managed, watch } from "/device.js";
import { setupPairing } from "/pairing.js";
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
  dialog = $("dialog");
function askVault(setup, submit) {
  const modal = $("#vaultDialog");
  $("#vaultTitle").textContent = setup
    ? "Encrypt this profile"
    : "Unlock Tiznal";
  $("#vaultInfo").textContent = setup
    ? "Keep a tested backup first. Choose a unique passphrase of at least 12 characters. There is no password reset. This does not encrypt previous backups or other browsers."
    : "Unlock the local collection to edit or sync. Clearing site data removes this vault.";
  $("#vaultConfirm").hidden = $("#vaultCancel").hidden = !setup;
  $("#vaultConfirm").required = setup;
  $("#vaultSubmit").textContent = setup ? "Encrypt and lock" : "Unlock";
  $("#vaultError").textContent = "";
  modal.oncancel = (e) => {
    if (!setup || $("#vaultSubmit").disabled) e.preventDefault();
  };
  $("#vaultCancel").onclick = () => modal.close();
  modal.onclose = () => $("#vaultForm").reset();
  if (!setup) document.body.inert = false;
  modal.showModal();
  return new Promise((resolve) => {
    $("#vaultForm").onsubmit = async (e) => {
      e.preventDefault();
      const password = $("#vaultPassword").value;
      if (setup && password !== $("#vaultConfirm").value) {
        $("#vaultError").textContent = "Passphrases must match.";
        return;
      }
      $("#vaultSubmit").disabled = $("#vaultCancel").disabled = true;
      try {
        const result = await submit(password);
        modal.close();
        resolve(result);
      } catch {
        $("#vaultError").textContent = setup
          ? "Could not encrypt. Check storage space and try again."
          : "Unable to unlock. Check your passphrase and try again.";
      } finally {
        $("#vaultForm").reset();
        $("#vaultSubmit").disabled = $("#vaultCancel").disabled = false;
      }
    };
  });
}

navigator.serviceWorker.register("/sw.js");
navigator.locks.request("inkchain", { ifAvailable: true }, async (lock) => {
  if (!lock) {
    document.body.textContent =
      "Tiznal is open in another tab. Close it and reload this page.";
    return;
  }
  let storage;
  document.body.inert = true;
  try {
    storage = await openStorage(askVault);
  } catch {
    document.body.textContent =
      "Cannot open the local collection. Check storage permissions and free space, then reload. Do not clear site data.";
    return;
  } finally {
    document.body.inert = false;
  }
  let alpha = false;
  const narrow = () => matchMedia("(max-width:600px)").matches;
  const focus = (on) => document.body.classList.toggle("focus", on);
  setupCommands(() => focus(false));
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
    if (e.target === body && ["b", "i"].includes(k)) {
      e.preventDefault();
      $("#tools button:nth-child(" + (k === "b" ? 1 : 2) + ")").click();
    }
  });
  title.onkeydown = (e) => {
    if (e.key === "Enter" && !preview) body.focus();
  };
  let wake,
    confirmed,
    unconfirmed = false;
  function report(text, hint = "") {
    status.textContent = text;
    $("#syncMessage").textContent = text;
    $("#lastSync").textContent = confirmed
      ? "Last confirmed sync · " + confirmed.toLocaleString("en-US")
      : "No confirmed sync this session";
    $("#syncHint").textContent = [
      unconfirmed ? "Local changes awaiting confirmation." : "",
      hint,
    ]
      .filter(Boolean)
      .join(" ");
  }
  function resetSync() {
    confirmed = undefined;
    unconfirmed = false;
    report(storage.chain ? "Connecting…" : "Only in this browser");
  }
  const state = createController({
    initial: storage.initial,
    storage,
    connect: (code, joining) =>
      code.startsWith("{") ? managed(JSON.parse(code)) : connect(code, joining),
    onSaved: () => {
      if (storage.chain) {
        unconfirmed = true;
        report(status.textContent);
      }
      wake?.(450);
    },
    onConfirmed: () => {
      confirmed = new Date();
      unconfirmed = false;
    },
    report,
    changed(previous) {
      const old = previous.notes.find((x) => x.id === active);
      if (!current())
        active =
          state.db.notes.find((x) => x.group === old?.group)?.id ||
          state.db.notes[0]?.id;
      render(old?.id !== active);
    },
    paired() {
      dialog.close();
    },
    invalid() {
      $("#error").textContent = "Check your code and connection to the server.";
    },
  });
  const { sync } = state;
  let locking = false;
  $("#vault").textContent = storage.encrypted ? "Lock" : "Encrypt";
  $("#vault").onclick = async () => {
    if (state.pending || state.failed || (!storage.encrypted && state.busy)) {
      alert(
        "Wait for pending writes and sync to finish. Export any unsaved changes.",
      );
      return;
    }
    if (storage.encrypted) {
      locking = true;
      document.body.replaceChildren();
      location.reload();
      return;
    }
    await askVault(true, async (password) => {
      locking = true;
      try {
        if (state.busy || state.failed || state.pending) throw Error();
        await storage.encrypt(password);
      } catch (error) {
        locking = false;
        throw error;
      }
    });
    document.body.replaceChildren();
    location.reload();
  };

  let active = state.db.notes[0]?.id,
    preview = false;
  const current = () => state.db.notes.find((x) => x.id === active);
  function edit(add = false, del = false) {
    active = state.edit(
      add ? null : current(),
      del
        ? null
        : { title: add ? "" : title.value, text: add ? "" : body.value },
    );
    render(add || del);
  }
  window.addEventListener("beforeunload", (e) => {
    if (state.pending || state.failed) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  const folder = $("#folderFilter"),
    tag = $("#tagFilter"),
    organizer = $("#organizer");
  function options(el, values, label) {
    const previous = el.value;
    el.replaceChildren(
      new Option(label, ""),
      ...[...values].sort().map((v) => new Option(v, v)),
    );
    el.value = previous;
    if (el.selectedIndex < 0) el.selectedIndex = 0;
  }
  let favoritesOnly = false;
  $("#favorites").onclick = () => {
    favoritesOnly = !favoritesOnly;
    render(false);
  };
  for (const flag of ["favorite", "pinned"]) {
    $("#" + flag).onclick = () => {
      const note = current();
      if (!note) return;
      active = state.edit(note, {
        title: note.title,
        text: note.text,
        [flag]: !note[flag],
      });
      render(false);
    };
  }
  function clearFilters() {
    favoritesOnly = false;
    folder.value = tag.value = "";
  }
  folder.onchange = tag.onchange = () => render(false);
  $("#organize").onclick = () => {
    const note = current();
    if (!note) return;
    $("#path").value = pathOf(note);
    $("#tags").value = (note.tags ?? []).join(", ");
    $("#whole").checked = false;
    $("#whole").disabled = !pathOf(note);
    $("#organizeError").textContent = "";
    $("#paths").replaceChildren(
      ...Array.from(
        catalog(state.db.notes).paths.keys(),
        (v) => new Option(v, v),
      ),
    );
    organizer.showModal();
    $("#apply").onclick = async () => {
      document.body.inert = true;
      try {
        const index = state.db.notes.indexOf(note);
        const next = organize(
          state.db,
          note,
          $("#path").value,
          $("#tags").value,
          $("#whole").checked,
        );
        await state.atomic(next);
        active = next.notes[index].id;
        clearFilters();
        organizer.close();
        render();
      } catch (error) {
        $("#organizeError").textContent = error.message;
      } finally {
        document.body.inert = false;
      }
    };
  };
  let live = localStorage.livePreview === "on";
  $("#live").onclick = () => {
    live = preview || !live;
    localStorage.livePreview = live ? "on" : "off";
    if (preview) $("#mode").click();
    else render(false);
    body.focus();
  };
  const closeSuggestions = setupCompletion(body, () => state.db.notes);
  function render(reset = true) {
    if (reset) closeSuggestions();
    $("#live").setAttribute("aria-pressed", String(live && !preview));
    $("#paper").classList.toggle("split", live && !preview);
    $("article").hidden = !(live || preview);

    const note = current();
    if (reset) {
      title.value = note?.title || "";
      body.value = note?.text || "";
    }
    if (preview || live)
      $("article").innerHTML = purify.sanitize(marked.parse(body.value), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: [
          "img",
          "style",
          "form",
          "input",
          "video",
          "audio",
          "button",
          "textarea",
          "select",
          "iframe",
          "object",
          "embed",
          "source",
          "picture",
          "track",
        ],
        FORBID_ATTR: ["style", "id", "name"],
      });
    showLinks(
      state.db.notes,
      note,
      (target) => {
        clearFilters();
        $("#search").value = "";
        active = target.id;
        render();
        body.scrollTop = $("article").scrollTop = 0;
        title.focus();
      },
      preview || live ? $("article") : null,
    );
    const index = catalog(state.db.notes);
    options(folder, index.paths.keys(), "All folders");
    options(tag, index.tags, "All tags");
    $("#organize").disabled = !note;
    $("#organize").textContent =
      [pathOf(note), ...(note?.tags ?? []).map((t) => "#" + t)]
        .filter(Boolean)
        .join(" · ") || "Folder & tags";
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
    for (const x of state.db.notes)
      groups.set(x.group, (groups.get(x.group) || 0) + 1);
    $("#compare").hidden = !(groups.get(note?.group) > 1);
    $("#favorites").setAttribute("aria-pressed", String(favoritesOnly));
    for (const flag of ["favorite", "pinned"]) {
      const button = $("#" + flag);
      button.disabled = !note;
      button.setAttribute("aria-pressed", String(Boolean(note?.[flag])));
    }
    const input = $("#search");
    const query = compileSearch(input.value);
    const filtered = Boolean(
      input.value || favoritesOnly || folder.value || tag.value,
    );
    $("#resetSearch").hidden = !filtered;
    input.setAttribute("aria-invalid", String(!!query.error));
    $("#searchError").textContent = query.error || "";
    $("#searchError").hidden = !query.error;
    const sorted = query.error
      ? []
      : state.db.notes.filter(
          (x) =>
            (!favoritesOnly || x.favorite) &&
            matches(x, folder.value, tag.value) &&
            query.test(x),
        );
    $("#count").textContent =
      "NOTES　" +
      (filtered ? sorted.length + " / " : "") +
      state.db.notes.length;
    sorted.sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (alpha ? a.title.localeCompare(b.title, "en") : b.time - a.time),
    );
    for (const x of sorted) {
      const btn = document.createElement("button"),
        label = document.createElement("strong"),
        snippet = document.createElement("span");
      label.textContent =
        (x.pinned ? "Pinned · " : "") +
        (x.favorite ? "★ " : "") +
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
    if (!nav.childElementCount && !query.error) {
      const p = document.createElement("p");
      p.textContent = state.db.notes.length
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
    reviewed = planImport(state.db, selection);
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
    accept.disabled = !notes.length || state.failed;
    if (state.failed)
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
  accept.onclick = async () => {
    if (!selection || state.failed || reading) return;
    const plan = planImport(state.db, selection);
    if (JSON.stringify(plan) !== JSON.stringify(reviewed)) {
      review();
      summary.textContent =
        "Notes changed. Review again. " + summary.textContent;
      return;
    }
    if (!plan.notes.length) return;
    try {
      document.body.inert = true;
      try {
        await state.atomic(importBatch(state.db, plan));
      } finally {
        document.body.inert = false;
      }
    } catch (error) {
      summary.textContent =
        error.name === "QuotaExceededError"
          ? "Browser storage full. No notes imported."
          : error.message;
      return;
    }
    finishImport();
  };
  setupArchive(state, finishImport);
  function finishImport() {
    active = state.db.notes[0].id;
    clearFilters();
    $("#search").value = "";
    importer.close();
    render();
    if (narrow()) focus(true);
  }
  $("#add").onclick = () => {
    clearFilters();
    $("#search").value = "";
    if (preview) $("#mode").click();
    if (narrow()) focus(true);
    edit(true);
    title.focus();
  };
  const conflict = $("#conflict");
  $("#cancelMerge").onclick = () => conflict.close();
  $("#compare").onclick = () => {
    const left = current();
    const right = state.db.notes.find(
      (n) => n.group === left.group && n !== left,
    );
    if (!right) return;
    for (const [side, entry] of [
      ["#left", left],
      ["#right", right],
    ]) {
      $(side).textContent = (entry.title || "Untitled") + "\n\n" + entry.text;
    }
    $("#draftTitle").value = left.title;
    $("#draft").value = left.text + "\n\n" + right.text;
    $("#compareError").textContent = "";
    conflict.showModal();
    $("#resolve").onclick = async () => {
      if (!confirm("Replace the two displayed versions with this draft?"))
        return;
      $("#resolve").disabled = true;
      try {
        active = await state.replaceVersions([left, right], {
          title: $("#draftTitle").value,
          text: $("#draft").value,
        });
        conflict.close();
        render();
      } catch (error) {
        $("#compareError").textContent = error.message;
      } finally {
        $("#resolve").disabled = false;
      }
    };
  };
  const recovery = $("#recovery");
  $("#trash").onclick = () => openRecovery();
  $("#history").onclick = () => openRecovery(true);
  function openRecovery(history = false) {
    const original = current();
    $("#recoveryTitle").textContent = history ? "Version history" : "Trash";

    $("#recoveryInfo").textContent = history
      ? "Local revisions only. Restoring adds a new revision."
      : "Deleted notes stay on this browser until removed. Restore creates a new copy.";
    const items = $("#items");
    items.replaceChildren();
    const rows = history
      ? storage.history.filter((n) => n.group === original?.group)
      : storage.trash;
    if (!rows.length)
      items.textContent = history ? "No earlier versions." : "Trash is empty.";
    for (const entry of rows) {
      const card = document.createElement("details");
      const label = document.createElement("summary");
      label.textContent =
        (entry.title || "Untitled") +
        " · " +
        new Date(entry.time).toLocaleString("en-US");
      const preview = document.createElement("pre");
      preview.textContent = entry.text;
      card.append(label, preview);
      for (const remove of history ? [false] : [false, true]) {
        const button = document.createElement("button");
        button.textContent = remove ? "Delete permanently" : "Restore";
        button.onclick = async () => {
          if (
            remove &&
            !confirm("Permanently remove this trash copy from this browser?")
          )
            return;
          if (history) {
            if (!confirm("Restore this revision to the active note?")) return;
            document.body.inert = true;
            try {
              active = await state.replaceVersions([original], entry);
              recovery.close();
              render();
            } catch (error) {
              alert(error.message);
            } finally {
              document.body.inert = false;
            }
            return;
          }
          if (!storage.trash.includes(entry)) return openRecovery();
          document.body.inert = true;
          try {
            const next = remove
              ? state.db
              : importBatch(state.db, {
                  notes: [
                    {
                      title: entry.title,
                      text: entry.text,
                      ...metadata(entry),
                    },
                  ],
                });
            await state.atomic(next, { remove: entry.id });
            recovery.close();
            if (!remove) finishImport();
          } catch {
            alert("Could not save. Check available space and retry.");
          } finally {
            document.body.inert = false;
          }
        };
        card.append(button);
      }
      items.append(card);
    }
    if (!recovery.open) recovery.showModal();
  }
  $("#remove").onclick = () => {
    if (
      current() &&
      confirm(
        "Remove this version from the chain and keep a local copy in Trash?",
      )
    )
      edit(false, true);
  };
  title.oninput = body.oninput = () => edit();
  $("#resetSearch").onclick = () => {
    clearFilters();
    $("#search").value = "";
    render(false);
    $("#search").focus();
  };
  $("#search").oninput = () => render(false);
  $("#mode").onclick = () => {
    preview = !preview;
    body.hidden = $("#tools").hidden = preview;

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
  const pairing = setupPairing({ state, storage, dialog, sync, resetSync });
  resetSync();
  render();
  wake = scheduleSync({
    chain: () => storage.chain,
    blocked: () =>
      locking || pairing.busy || state.busy || state.pending || state.failed,
    sync,
    watch,
  });
  window.addEventListener("online", () => wake());
  window.addEventListener("pageshow", () => wake());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) wake();
  });
  await new Promise(() => {});
});
