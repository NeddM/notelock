const cacheName = "tiznal-v27";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) =>
        c.addAll([
          "/",
          "/tiznal.svg",
          "/app.js",
          "/commands.js",
          "/complete.js",
          "/schedule.js",
          "/qr.js",
          "/scan.js",
          "/pairing.js",
          "/device.js",
          "/vault.js",
          "/links.js",
          "/library.js",
          "/fflate.js",
          "/archive.js",
          "/storage.js",
          "/controller.js",
          "/import.js",
          "/icons.js",
          "/sync.js",
          "/model.js",
          "/style.css",
          "/marked.js",
          "/purify.js",
        ]),
      ),
  );
self.onfetch = (e) => {
  if (e.request.method === "GET" && !e.request.url.includes("/sync/"))
    e.respondWith(
      caches
        .open(cacheName)
        .then((c) => c.match(e.request))
        .then((r) => r || fetch(e.request)),
    );
};

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
