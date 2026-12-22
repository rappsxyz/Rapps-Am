const CACHE_NAME = "am-shell-v3";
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

async function networkFirst(request, cacheKey = request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    // Revalidate with the server so installed PWAs do not keep old assets.
    const response = await fetch(request, { cache: "no-cache" });
    if (response && response.ok && (response.type === "basic" || response.type === "default")) {
      await cache.put(cacheKey, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request) || await cache.match(request, { ignoreSearch: true }) || await cache.match(cacheKey);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API, authentication, or other user-specific responses.
  const path = url.pathname.replace(/\\/+$/, "") || "/";
  if (path === "/api" || path.startsWith("/api/") ||
      path === "/auth" || path.startsWith("/auth/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, "./index.html").catch(async () =>
      (await caches.match("./index.html")) || (await caches.match("./"))));
    return;
  }

  // Static same-origin assets use network-first with an offline cache fallback.
  const isStaticAsset = /\\.(?:css|js|mjs|png|jpe?g|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith(networkFirst(request));
  }
});
