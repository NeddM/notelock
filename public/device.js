import { encode, decode, seal, open } from "./sync.js";
export const hex = (bytes) =>
  Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (text) =>
  hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
  );
const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
const freshKey = () => crypto.getRandomValues(new Uint8Array(32));
export const fingerprint = async (member) =>
  (await digest(member.publicKey)).slice(0, 16).match(/.{4}/g).join("-");
export async function identity(group = secret()) {
  const keys = await crypto.subtle.generateKey(
    { ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ["encrypt", "decrypt"],
  );
  const token = secret();
  return {
    group,
    token,
    member: {
      id: await digest(token),
      publicKey: encode(
        new Uint8Array(await crypto.subtle.exportKey("spki", keys.publicKey)),
      ),
    },
    privateKey: encode(
      new Uint8Array(await crypto.subtle.exportKey("pkcs8", keys.privateKey)),
    ),
  };
}
async function wrap(member, raw) {
  const key = await crypto.subtle.importKey(
    "spki",
    decode(member.publicKey),
    rsa,
    false,
    ["encrypt"],
  );
  return encode(
    new Uint8Array(await crypto.subtle.encrypt({ name: rsa.name }, key, raw)),
  );
}
async function unwrap(profile, envelope) {
  const key = await crypto.subtle.importKey(
    "pkcs8",
    decode(profile.privateKey),
    rsa,
    false,
    ["decrypt"],
  );
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: rsa.name }, key, decode(envelope)),
  );
}
export async function call({ group, token }, action, fields = {}, signal) {
  const response = await fetch("/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ink": "1" },
    body: JSON.stringify({ group, token, action, ...fields }),
    signal: signal || AbortSignal.timeout(8000),
  });
  if (!response.ok)
    throw Object.assign(
      Error(
        response.status === 403
          ? "Access denied or invitation unavailable."
          : response.status === 409
            ? "Chain changed. Refresh and retry."
            : "Device request failed.",
      ),
      { status: response.status },
    );
  return response.json();
}
export async function create(snapshot) {
  const p = await identity(),
    raw = freshKey();
  await call(p, "create", {
    member: p.member,
    envelope: await wrap(p.member, raw),
    body: await seal(raw, JSON.stringify(snapshot)),
  });
  return p;
}
export async function invite(profile) {
  const token = secret();
  const { until } = await call(profile, "invite", {
    digest: await digest(token),
  });
  return { code: ["tz1", profile.group, token].join("."), until };
}
export async function claim(code) {
  if (!/^tz1\.[a-f0-9]{64}\.[a-f0-9]{64}$/.test(code))
    throw Error("Paste a complete Tiznal invitation.");
  const [, group, invitation] = code.split(".");
  const profile = await identity(group);
  await call(profile, "claim", { member: profile.member, invitation });
  return profile;
}
export async function approve(profile, guest) {
  const { rev, raw } = await pull(profile);
  await call(profile, "approve", {
    target: guest.id,
    publicKey: guest.publicKey,
    rev,
    envelope: await wrap(guest, raw),
  });
}

// Keep one confirmed remote revision in memory. A reload starts from a checkpoint.
let cache;
async function pull(profile) {
  const prior =
    cache?.token === profile.token && cache.group === profile.group
      ? cache
      : null;
  const response = await call(profile, "pull", { rev: prior?.rev });
  let raw = prior?.raw,
    snapshot = prior?.snapshot;
  if (response.body) {
    raw = await unwrap(profile, response.envelope);
    snapshot = await open(raw, response.body);
  }
  for (const entry of response.patches || []) {
    const patch = await open(raw, entry.body);
    if (patch.base !== entry.base) throw Error("Invalid patch base");
    const removed = new Set(patch.removed);
    snapshot = {
      clock: patch.clock,
      notes: [
        ...patch.added,
        ...snapshot.notes.filter((n) => !removed.has(n.id)),
      ],
    };
  }
  cache = {
    token: profile.token,
    group: profile.group,
    rev: response.rev,
    budget: response.budget,
    raw,
    snapshot,
  };
  return cache;
}
export async function managed(profile) {
  const current = await pull(profile);
  const { raw, rev, snapshot: other, budget } = current;
  return {
    other,
    push: async (snapshot) => {
      const next = JSON.parse(snapshot);
      let body;
      if (new TextEncoder().encode(snapshot).length > 4800000)
        throw Object.assign(Error("Collection too large for sync"), {
          status: 413,
        });
      if (budget) {
        const before = new Set(other.notes.map((n) => n.id));
        const after = new Set(next.notes.map((n) => n.id));
        const patch = JSON.stringify({
          base: rev,
          clock: next.clock,
          removed: [...before].filter((id) => !after.has(id)),
          added: next.notes.filter((n) => !before.has(n.id)),
        });
        if (patch.length < snapshot.length) body = await seal(raw, patch);
      }
      const incremental = body && body.length <= budget;
      const result = await call(profile, incremental ? "patch" : "write", {
        rev,
        body: incremental ? body : await seal(raw, snapshot),
      });
      if (cache === current)
        cache = { ...current, rev: result.rev, snapshot: next };
    },
  };
}

// Re-encrypt the relay's exact current snapshot. Never replace unobserved
// remote edits with the owner's potentially older local copy.
export async function rotate(profile, target = null) {
  const [group, current] = await Promise.all([
    call(profile, "list"),
    pull(profile),
  ]);
  if (group.rev !== current.rev) throw Error("Chain changed. Retry rotation.");
  const { snapshot } = current;
  const raw = freshKey();
  const envelopes = {};
  for (const member of group.members)
    if (member.id !== target) envelopes[member.id] = await wrap(member, raw);
  await call(profile, "rotate", {
    target,
    rev: current.rev,
    envelopes,
    body: await seal(raw, JSON.stringify(snapshot)),
  });
}

export async function watch(code, signal) {
  const profile = JSON.parse(code);
  if (cache?.token !== profile.token || cache.group !== profile.group)
    throw Error();
  await call(profile, "watch", { rev: cache.rev }, signal);
}
