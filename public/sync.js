const encode = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};
const decode = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
export const newCode = () => encode(random(32));
export async function connect(candidate, joining) {
  const raw = decode(candidate);
  if (raw.length !== 32) throw Error();
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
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
    if (!r.ok) throw Error();
    return r;
  };
  const remote = await (await request()).json();
  if (!remote.body && joining) throw Error();
  if (remote.body) {
    const bytes = decode(remote.body);
    const other = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: bytes.slice(0, 12) },
          key,
          bytes.slice(12),
        ),
      ),
    );
    return { other, push };
  }
  return { push };
  async function push(snapshot) {
    const iv = random(12);
    const encrypted = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        key,
        new TextEncoder().encode(snapshot),
      ),
    );
    const packet = new Uint8Array(12 + encrypted.length);
    packet.set(iv);
    packet.set(encrypted, 12);
    await request("PUT", remote.rev, encode(packet));
  }
}
