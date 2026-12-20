import { relay } from "./relay.js";
import https from "node:https";
import { timingSafeEqual } from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
const dir = process.env.DATA_DIR || "data";
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const devices = relay(
  dir,
  Date.now,
  process.env.TIZNAL_PRIVATE === "1" ? 16 : Infinity,
);
const watchers = new Map();
function watch(group, res, end) {
  const listeners = watchers.get(group) || new Set();
  if (listeners.size >= 64) return end(429);
  watchers.set(group, listeners);
  const finish = () => end(200, JSON.stringify({ changed: true }));
  const timer = setTimeout(
    () => end(200, JSON.stringify({ changed: false })),
    20000,
  );
  listeners.add(finish);
  res.once("close", () => {
    clearTimeout(timer);
    listeners.delete(finish);
    if (!listeners.size) watchers.delete(group);
  });
}
const files = {
  "/schedule.js": "public/schedule.js",
  "/qr.js": "node_modules/qrcode-generator/dist/qrcode.mjs",
  "/scan.js": "node_modules/jsqr/dist/jsQR.js",
  "/pairing.js": "public/pairing.js",
  "/device.js": "public/device.js",
  "/vault.js": "public/vault.js",
  "/links.js": "public/links.js",
  "/library.js": "public/library.js",
  "/archive.js": "public/archive.js",
  "/storage.js": "public/storage.js",
  "/tiznal.svg": "public/tiznal.svg",
  "/": "public/index.html",
  "/style.css": "public/style.css",
  "/app.js": "public/app.js",
  "/fflate.js": "node_modules/fflate/esm/browser.js",
  "/controller.js": "public/controller.js",
  "/import.js": "public/import.js",
  "/icons.js": "public/icons.js",
  "/sync.js": "public/sync.js",
  "/model.js": "public/model.js",
  "/sw.js": "public/sw.js",
  "/marked.js": "node_modules/marked/lib/marked.esm.js",
  "/purify.js": "node_modules/dompurify/dist/purify.es.mjs",
};
const remote = process.env.TIZNAL_PRIVATE === "1";
const port = Number(process.env.PORT || 4173);
const host = remote ? "0.0.0.0" : "127.0.0.1";
function privateServer() {
  const secret = fs.readFileSync("/run/tiznal/password", "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(secret))
    throw Error("Expected a random 64-character hex password");
  const expected = Buffer.from(
    "Basic " + Buffer.from("tiznal:" + secret).toString("base64"),
  );
  return https.createServer(
    {
      key: fs.readFileSync("/run/tiznal/key.pem"),
      cert: fs.readFileSync("/run/tiznal/cert.pem"),
    },
    (req, res) => {
      const supplied = Buffer.from(req.headers.authorization || "");
      if (
        supplied.length !== expected.length ||
        !timingSafeEqual(supplied, expected)
      ) {
        res.writeHead(401, {
          "WWW-Authenticate": 'Basic realm="Tiznal"',
          "Cache-Control": "no-store",
        });
        return res.end();
      }
      if (
        req.headers.origin &&
        req.headers.origin !== "https://" + req.headers.host
      ) {
        res.writeHead(403);
        return res.end();
      }
      if (req.url.startsWith("/sync/")) {
        res.writeHead(404);
        return res.end();
      }
      return handle(req, res);
    },
  );
}
async function handle(req, res) {
  const end = (status, body = "") => {
    if (res.writableEnded || res.destroyed) return;
    res.writeHead(status);
    res.end(body);
  };
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  try {
    const path = req.url;
    if (
      path === "/devices" &&
      req.method === "POST" &&
      req.headers["x-ink"] === "1"
    ) {
      let message = "";
      for await (const chunk of req) {
        message += chunk;
        if (message.length > 6500000) return end(413);
      }
      const input = JSON.parse(message);
      const result = devices(input);
      if (
        result.rev &&
        ["approve", "rotate", "write", "patch"].includes(input.action)
      ) {
        for (const finish of watchers.get(input.group) || []) finish();
      }
      res.setHeader("Content-Type", "application/json");
      if (input.action === "watch" && result.changed === false)
        return watch(input.group, res, end);
      return end(result.status || 200, JSON.stringify(result));
    }
    if (Object.hasOwn(files, path) && req.method === "GET") {
      res.setHeader(
        "Content-Type",
        path === "/"
          ? "text/html; charset=utf-8"
          : path.endsWith(".svg")
            ? "image/svg+xml"
            : path.endsWith(".css")
              ? "text/css"
              : "text/javascript",
      );
      return end(200, fs.readFileSync(files[path]));
    }
    if (!/^\/sync\/[a-f0-9]{64}$/.test(path) || req.headers["x-ink"] !== "1")
      return end(404);
    const file = dir + "/" + path.slice(6);
    let body = "";
    if (req.method === "PUT") {
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 6000000) return end(413);
      }
      if (!/^[A-Za-z0-9+/=]{40,}$/.test(body)) return end(400);
    }
    const current = fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file))
      : { rev: "0", body: "" };
    if (req.method === "GET") return end(200, JSON.stringify(current));
    if (req.method !== "PUT") return end(405);
    if (req.headers["if-match"] !== current.rev) return end(409);
    const tmp = file + randomUUID();
    fs.writeFileSync(tmp, JSON.stringify({ rev: randomUUID(), body }), {
      mode: 0o600,
    });
    fs.renameSync(tmp, file);
    end(204);
  } catch {
    end(500);
  }
}
const server = remote ? privateServer() : http.createServer(handle);
server.listen(port, host, () =>
  console.log(
    "Tiznal " + (remote ? "https" : "http") + "://" + host + ":" + port,
  ),
);

process.on("SIGTERM", () => {
  server.close();
  for (const listeners of watchers.values())
    for (const finish of listeners) finish();
});
