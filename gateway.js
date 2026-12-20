import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

export function gateway(secret, env, now = Date.now) {
  const proxy = env.TIZNAL_PROXY === "1";
  const origin = env.TIZNAL_PUBLIC_URL;
  const registration = env.TIZNAL_REGISTRATION ?? "open";
  if (!["open", "closed"].includes(registration))
    throw Error("Invalid TIZNAL_REGISTRATION");
  if (proxy && !origin) throw Error("Missing TIZNAL_PUBLIC_URL");
  if (origin !== undefined) {
    const url = new URL(origin);
    if (url.protocol !== "https:" || url.origin !== origin)
      throw Error("Expected a canonical HTTPS origin");
  }
  if (!/^[a-f0-9]{64}$/.test(secret))
    throw Error("Expected a random 64-character hex password");
  const expected = Buffer.from(
    "Basic " + Buffer.from("tiznal:" + secret).toString("base64"),
  );
  const failures = new Map();
  function check(req) {
    const h = req.headers;
    if (origin && "https://" + h.host !== origin) return 421;
    if (h.origin && h.origin !== "https://" + h.host) return 403;
    const ip = proxy ? h["x-tiznal-client"] : req.socket.remoteAddress;
    if (proxy && (h["x-forwarded-proto"] !== "https" || !isIP(ip || "")))
      return 403;
    const time = now();
    const previous = failures.get(ip);
    if (previous?.until > time && previous.count >= 10) return 429;
    const supplied = Buffer.from(h.authorization || "");
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      if (h.authorization) {
        if (failures.size >= 4096 && !previous) {
          for (const [key, value] of failures)
            if (value.until <= time) failures.delete(key);
          if (failures.size >= 4096) return 429;
        }
        const entry =
          previous?.until > time ? previous : { until: time + 60000, count: 0 };
        entry.count++;
        failures.set(ip, entry);
      }
      return 401;
    }
    failures.delete(ip);
    return 200;
  }
  return { check, proxy, allowCreate: registration === "open" };
}
