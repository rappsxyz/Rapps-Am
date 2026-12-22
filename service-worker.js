const CACHE_NAME = "am-shell-v28-service-grid-position-fix";
const CACHE_PREFIX = "am-shell-";

const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./tools.css",
  "./app.js",
  "./preset-player.js",
  "./tools.js",
  "./assets/am-theme-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/api" || path.startsWith("/api/") ||
      path === "/auth" || path.startsWith("/auth/")) return;

  const isStaticAsset = /\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname);

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match("./index.html");
      try {
        const response = await fetch(request, {
          cache: "no-cache",
          signal: AbortSignal.timeout(6000)
        });
        if (response && response.ok) {
          event.waitUntil(cache.put("./index.html", response.clone()).catch(() => {}));
        }
        return response;
      } catch {
        return cached || await cache.match("./") || new Response(
          "AM sedang tidak dapat terhubung. Periksa koneksi lalu coba lagi.",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
    })());
    return;
  }

  if (isStaticAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreSearch: true });
      const isCodeAsset = /\.(?:css|js|mjs)$/i.test(url.pathname);
      // Always try fresh code first so installed PWAs don't keep stale auth/UI logic.
      if (isCodeAsset) {
        try {
          const response = await fetch(request, {
            cache: "no-cache",
            signal: AbortSignal.timeout(7000)
          });
          if (response && response.ok) {
            event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
          }
          return response;
        } catch {
          if (cached) return cached;
          return new Response("Aset AM belum tersedia. Muat ulang halaman.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        }
      }
      if (cached) return cached;
      try {
        const response = await fetch(request, { signal: AbortSignal.timeout(7000) });
        if (response && response.ok) {
          event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
        }
        return response;
      } catch {
        return new Response("Aset AM belum tersedia. Muat ulang halaman.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
    })());
  }
});
