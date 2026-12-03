/* Njenga Markets Journal service worker.
   - The page itself is always fetched fresh from the network when online (so updates arrive immediately),
     and falls back to the saved copy when offline.
   - Icons, fonts and the Firebase libraries are kept for offline use.
   - Trades and sign-in traffic are never touched here. */
const CACHE = "nm-journal-v2";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-maskable-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);

  // 1) The app page: network first, revalidated, saved copy when offline.
  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r, { cache: "no-cache" })
        .then((res) => {
          if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put("./index.html", cp)); }
          return res;
        })
        .catch(() => caches.match("./index.html").then((m) => m || caches.match("./")))
    );
    return;
  }

  // 2) Our own static files: saved copy first, refreshed in the background.
  if (u.origin === self.location.origin) {
    e.respondWith(
      caches.match(r).then((m) => {
        const net = fetch(r).then((res) => { if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(r, cp)); } return res; }).catch(() => m);
        return m || net;
      })
    );
    return;
  }

  // 3) Fonts and the Firebase libraries: use the saved copy, refresh quietly.
  if (/(^|\.)gstatic\.com$|^fonts\.googleapis\.com$/.test(u.hostname)) {
    e.respondWith(
      caches.open(CACHE).then((c) =>
        c.match(r).then((m) => {
          const net = fetch(r).then((res) => { if (res && (res.ok || res.type === "opaque")) c.put(r, res.clone()); return res; }).catch(() => m);
          return m || net;
        })
      )
    );
  }
  // Everything else (database, sign-in) goes straight to the network.
});
