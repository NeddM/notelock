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
      "NoteLock está abierto en otra pestaña. Ciérrala y recarga esta página.";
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
    $("#sort").title = alpha ? "Ordenar por fecha" : "Ordenar por título";
    render(false);
  };
  document.addEventListener("keydown", (e) => {
    if (dialog.open || !(e.metaKey || e.ctrlKey)) return;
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
      status.textContent = "Sin espacio. Exporta tus cambios.";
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
        ? "Guardado local · Pendiente"
        : "Guardado local";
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
      (words === 1 ? " palabra" : " palabras") +
      " · " +
      chars +
      (chars === 1 ? " carácter" : " caracteres");
    const nav = $("nav");
    nav.replaceChildren();
    $("#count").textContent = "NOTAS　" + db.notes.length;
    $("#name").textContent = title.value || "Sin título";
    $("#date").textContent = new Date(
      note?.time || Date.now(),
    ).toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    const groups = new Map();
    for (const x of db.notes)
      groups.set(x.group, (groups.get(x.group) || 0) + 1);
    for (const x of alpha
      ? [...db.notes].sort((a, b) => a.title.localeCompare(b.title, "es"))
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
        (groups.get(x.group) > 1 ? "⚠ Versión · " : "") +
        (x.title || "Sin título");
      snippet.textContent = x.text.slice(0, 70) || "Nota vacía";
      const time = document.createElement("time");
      time.textContent = new Date(x.time).toLocaleString("es-ES", {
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
        ? "No hay coincidencias."
        : "Escribe en el editor o pulsa «Nueva nota» para empezar.";
      nav.append(p);
    }
  }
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
      confirm("¿Eliminar esta versión de la nota en toda la cadena?")
    )
      edit(false, true);
  };
  title.oninput = body.oninput = () => edit();
  $("#search").oninput = () => render(false);
  $("#mode").onclick = () => {
    preview = !preview;
    body.hidden = $("#tools").hidden = preview;
    $("article").hidden = !preview;
    $("#mode span").textContent = preview ? "Editar" : "Vista previa";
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
    a.download = (title.value || "Nota") + ".md";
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
          status.textContent = "✓ Sincronizado";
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
          status.textContent = "✓ Sincronizado";
          return;
        }
      }
      const snapshot = JSON.stringify(db);
      await push(snapshot);
      if (snapshot === JSON.stringify(db))
        status.textContent = "✓ Sincronizado";
    } catch {
      if (joining)
        $("#error").textContent =
          "Comprueba el código y la conexión al servidor.";
      else status.textContent = "Pendiente · Reintentando…";
    } finally {
      busy = false;
    }
  }
  $("#sync").onclick = () => {
    $("#info").textContent = secret
      ? "Este código permanente da acceso a todas tus notas. Compártelo solo con tus dispositivos y guárdalo en privado."
      : "Crea una cadena o pega el código de otro navegador. Al unirte se compartirán todas tus notas locales.";
    $("#create").hidden = $("#join").hidden = !!secret;
    $("#copy").hidden = !secret;
    code.readOnly = !!secret;
    code.value = secret || "";
    $("#error").textContent = "";
    $("#copy").textContent = "Copiar código";
    if (!dialog.open) dialog.showModal();
  };
  $("#close").onclick = () => dialog.close();
  $("#copy").onclick = async () => {
    code.select();
    await navigator.clipboard.writeText(code.value);
    $("#copy").textContent = "Copiado";
  };
  $("#create").onclick = () => {
    secret = newCode();
    localStorage.chain = secret;
    $("#sync").onclick();
    sync();
  };
  $("#join").onclick = () => sync(code.value.trim(), true);
  status.textContent = secret ? "Conectando…" : "Solo en este navegador";
  render();
  sync();
  setInterval(() => sync(), 2000);
  await new Promise(() => {});
});
