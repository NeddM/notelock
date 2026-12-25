export const encode = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};
export const decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function connect(candidate, joining) {
  const raw = decode(candidate);
  if (raw.length !== 32) throw Error();
  const url =
    "/sync/" +
    Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", raw)),
      (x) => x.toString(16).padStart(2, "0"),
    ).join("");
  const request = async (method = "GET", rev = "", body) => {
    const r = await fetch(url, {
      method,
      headers: { "X-Ink": "1", "If-Match": rev },
      body,
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw Object.assign(Error(), { status: r.status });
    return r;
  };
  const remote = await (await request()).json();
  if (!remote.body && joining) throw Error();

  return {
    other: remote.body ? await open(raw, remote.body) : null,
    push: async (snapshot) =>
      request("PUT", remote.rev, await seal(raw, snapshot)),
  };
}
const aes = (raw) =>
  crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
export async function open(raw, body) {
  const bytes = decode(body);
  const data = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12) },
    await aes(raw),
    bytes.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(data));
}
export async function seal(raw, snapshot) {
  const iv = random(12);
  const encrypted = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await aes(raw),
      new TextEncoder().encode(snapshot),
    ),
  );
  const packet = new Uint8Array(12 + encrypted.length);
  packet.set(iv);
  packet.set(encrypted, 12);
  return encode(packet);
}
