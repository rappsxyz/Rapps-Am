const CACHE_NAME = "am-shell-v4";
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

  const path = url.pathname.replace(/\\/+$/, "") || "/";
  if (path === "/api" || path.startsWith("/api/") ||
      path === "/auth" || path.startsWith("/auth/")) return;

  // App navigation: try the live page first, keep the cached shell for offline use.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put("./index.html", response.clone());
        }
        return response;
      } catch {
        return (await caches.match("./index.html")) || (await caches.match("./"));
      }
    })());
    return;
  }

  // Keep app assets stable during in-app menu changes. The new cache version
  // is populated during install; updates are picked up when the new worker activates.
  const isStaticAsset = /\\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith((async () => {
      const cached = await caches.match(request) ||
        await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    })());
  }
});
