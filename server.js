import http from "node:http";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
const dir = process.env.DATA_DIR || "data";
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const files = {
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
http
  .createServer(async (req, res) => {
    const end = (status, body = "") => {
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
  })
  .listen(Number(process.env.PORT || 4173), "127.0.0.1", () =>
    console.log("Tiznal http://127.0.0.1:" + (process.env.PORT || 4173)),
  );
