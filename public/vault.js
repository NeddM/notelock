const text = new TextEncoder();
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

async function derive(password, salt) {
  const base = await crypto.subtle.importKey(
    "raw",
    text.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function protect(key, salt, record) {
  const iv = random(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    text.encode(JSON.stringify(record)),
  );
  return { version: 2, salt, iv, ciphertext };
}

export async function unlock(password, envelope) {
  const { salt, iv, ciphertext } = envelope;
  if (envelope.version !== 2 || salt?.length !== 16 || iv?.length !== 12)
    throw Error("Unsupported vault");
  const key = await derive(password, salt);
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext,
  );
  return { key, salt, record: JSON.parse(new TextDecoder().decode(bytes)) };
}

export async function enableVault(password, record, write) {
  if (password.length < 12) throw Error("Use at least 12 characters.");
  const salt = random(16);
  const candidate = await protect(await derive(password, salt), salt, record);
  const verified = await unlock(password, candidate);
  if (JSON.stringify(record) !== JSON.stringify(verified.record))
    throw Error("Verification failed");
  await write(candidate);
  return verified;
}
