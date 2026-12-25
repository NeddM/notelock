import { rotate } from "./device.js";
import qrcode from "/qr.js";
import { call, create, invite, claim, approve, fingerprint } from "./device.js";

const $ = (id) => document.getElementById(id);
function draw(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const canvas = $("qr"),
    ctx = canvas.getContext("2d");
  const size = qr.getModuleCount();
  canvas.width = canvas.height = (size + 8) * 5;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "black";
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++)
      if (qr.isDark(i, j)) ctx.fillRect((j + 4) * 5, (i + 4) * 5, 5, 5);
}
function decodeFrame(image, width, height) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(width, height));
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return window.jsQR(pixels.data, pixels.width, pixels.height);
}
async function scan(file) {
  const image = await createImageBitmap(file);
  try {
    const decoded = decodeFrame(image, image.width, image.height);
    if (!decoded?.data.startsWith("tz1."))
      throw Error("No Tiznal invitation found.");
    return decoded.data;
  } finally {
    image.close();
  }
}
export function setupPairing({ state, storage, dialog, sync, resetSync }) {
  let busy = false,
    guest,
    profile,
    ticket,
    request,
    listed = "";
  const code = $("code");
  const visible = (id, show) => ($(id).hidden = !show);
  function resetTicket() {
    ticket = request = null;
    code.value = "";
    $("verify").textContent = "";
    for (const id of ["approve", "cancelInvite", "qr", "copy"])
      visible(id, false);
  }
  const camera = $("camera"),
    video = $("cameraPreview");
  let session = 0,
    scanning = false,
    timer;
  function stopCamera() {
    session++;
    scanning = false;
    clearTimeout(timer);
    video.srcObject?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    video.hidden = true;
    camera.textContent = "Scan with camera";
    for (const id of ["create", "join", "scan", "code"]) $(id).disabled = false;
  }
  camera.onclick = async () => {
    if (scanning) return stopCamera();
    if (busy) return;
    const id = ++session;
    scanning = true;
    camera.textContent = "Stop camera";
    $("error").textContent = "";
    for (const name of ["create", "join", "scan", "code"])
      $(name).disabled = true;
    const fail = () => {
      if (id !== session) return;
      stopCamera();
      $("error").textContent =
        "Camera unavailable. Check permissions, paste the invitation or use Read QR image.";
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (id !== session || !dialog.open) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      video.srcObject = stream;
      stream.getVideoTracks().forEach((track) => (track.onended = fail));
      video.hidden = false;
      await video.play();
      function tick() {
        if (id !== session) return;
        try {
          if (video.readyState >= 2 && video.videoWidth) {
            const result = decodeFrame(
              video,
              video.videoWidth,
              video.videoHeight,
            );
            if (result?.data.startsWith("tz1.")) {
              stopCamera();
              code.value = result.data;
              $("join").focus();
              return;
            }
          }
          timer = setTimeout(tick, 250);
        } catch {
          fail();
        }
      }
      tick();
    } catch {
      fail();
    }
  };
  window.addEventListener("pagehide", stopCamera);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && scanning) stopCamera();
  });
  function show() {
    stopCamera();
    resetTicket();
    listed = "";
    guest = null;
    const account = storage.chain;
    profile = account?.startsWith("{") ? JSON.parse(account) : null;
    $("devices").replaceChildren();
    $("error").textContent = "";
    $("info").textContent = profile
      ? "Only approve a device after comparing its fingerprint on both screens."
      : account
        ? "Legacy chain. Back up and sync all profiles before disconnecting. Old shared codes still work on the legacy server."
        : "Create a chain or enter a two-minute invitation. Joining shares all your local notes.";
    code.readOnly = !!account;
    for (const id of ["create", "join", "scan", "code"]) visible(id, !account);
    visible("syncDetails", !!account);
    visible("camera", !account && !!navigator.mediaDevices?.getUserMedia);
    visible("leave", !!account);
    visible("invite", false);
    visible("rotate", false);
    if (!dialog.open) dialog.showModal();
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    $("error").textContent = "";
    try {
      await fn();
    } catch (error) {
      $("error").textContent = error.message;
    } finally {
      busy = false;
    }
  }
  function bind(id, fn) {
    $(id).onclick = () => run(fn);
  }
  $("sync").onclick = () => {
    show();
    run(refresh);
  };
  $("close").onclick = () => {
    if (!busy) dialog.close();
  };
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  dialog.onclose = () => {
    stopCamera();
    guest = null;
    resetTicket();
  };
  bind("create", async () => {
    if (state.pending || state.failed) throw Error("Finish saving first.");
    const owner = await create(state.db);
    await storage.setChain(JSON.stringify(owner));
    resetSync();
    show();
    await sync();
    await refresh();
  });
  bind("invite", async () => {
    ticket = await invite(profile);
    code.value = ticket.code;
    draw(ticket.code);
    for (const id of ["code", "qr", "copy", "cancelInvite"]) visible(id, true);
    $("copy").textContent = "Copy code";
    visible("invite", false);
    await refresh();
  });
  bind("copy", async () => {
    await navigator.clipboard.writeText(code.value);
    $("copy").textContent = "Copied";
  });
  bind("cancelInvite", async () => {
    await call(profile, "cancel");
    show();
    await refresh();
  });
  bind("approve", async () => {
    if (!request) return;
    await approve(profile, request);
    show();
    await refresh();
  });
  $("scan").onclick = () => $("qrImage").click();
  $("qrImage").onchange = () =>
    run(async () => {
      const file = $("qrImage").files[0];
      $("qrImage").value = "";
      if (file) code.value = await scan(file);
    });
  bind("join", async () => {
    guest = await claim(code.value.trim());
    $("verify").textContent =
      "Compare on the owner screen: " + (await fingerprint(guest.member));
    for (const id of ["code", "create", "join", "scan", "camera"])
      visible(id, false);
    $("info").textContent =
      "Keep this dialog open while the owner approves this device.";
  });
  $("retrySync").onclick = async () => {
    if (state.failed || state.pending || state.busy) {
      $("error").textContent = state.failed
        ? "Save or export your edits before retrying."
        : "A save or sync is already running.";
      return;
    }
    $("retrySync").disabled = true;
    $("error").textContent = "";
    try {
      await sync();
    } finally {
      $("retrySync").disabled = false;
    }
  };
  bind("leave", async () => {
    if (state.busy || state.failed || state.pending)
      throw Error("Wait for syncing and saving to finish.");
    if (
      !confirm(
        "Keep local notes and disconnect? Unsynced edits will stay here. Disconnecting an owner loses management access. Other devices keep their copies.",
      )
    )
      return;
    await storage.setChain(null);
    resetSync();
    show();
  });
  async function changeKey(member) {
    if (state.failed || state.pending || state.busy)
      throw Error("Wait for pending writes before rotating.");
    const message = member
      ? "Remove " +
        (await fingerprint(member)) +
        " and rotate the key? Its local copies will remain."
      : "Rotate the collection key for all authorized devices?";
    if (!confirm(message + " Pending invitations will be cancelled.")) return;
    await rotate(profile, member?.id ?? null);
    show();
    await refresh();
    $("info").textContent = member
      ? "Device removed and key rotated."
      : "Key rotated for all authorized devices.";
    await sync();
  }
  bind("rotate", () => changeKey(null));
  async function refresh() {
    if (guest) {
      try {
        const result = await call(guest, "wait");
        if (!result.waiting) await sync(JSON.stringify(guest), true);
      } catch (error) {
        if (error.status === 403) show();
        throw error;
      }
      return;
    }
    if (!profile) return;
    const group = await call(profile, "list");
    const owner = group.owner === profile.member.id;
    visible("invite", owner && !ticket);
    visible("rotate", owner);
    if ((request || ticket) && !group.pending) {
      show();
      $("error").textContent = "Invitation expired or cancelled.";
      return;
    }
    if (group.pending && owner) {
      request = group.pending.member;
      visible("cancelInvite", true);
      visible("approve", !!request);
      $("verify").textContent = request
        ? "Check fingerprint: " + (await fingerprint(request))
        : "Expires in " +
          Math.max(0, Math.ceil((group.pending.until - Date.now()) / 1000)) +
          " seconds";
    }
    if (listed === group.rev) return;
    const rows = [];
    for (const m of group.members) {
      const row = document.createElement("p");
      row.textContent =
        (group.owner === m.id ? "Owner" : "Device") +
        (profile.member.id === m.id ? " (this profile)" : "") +
        " · " +
        (await fingerprint(m));
      if (owner && m.id !== profile.member.id) {
        const revoke = document.createElement("button");
        revoke.textContent = "Revoke";
        revoke.onclick = () => run(() => changeKey(m));
        row.append(revoke);
      }
      rows.push(row);
    }
    $("devices").replaceChildren(...rows);
    listed = group.rev;
  }
  setInterval(() => {
    if (dialog.open && !busy && (guest || profile)) run(refresh);
  }, 1200);
  return {
    get busy() {
      return busy;
    },
  };
}
