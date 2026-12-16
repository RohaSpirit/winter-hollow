const CACHE_VERSION = "__BUILD_VERSION__";
const APP_CACHE = `winter-hollow-app-${CACHE_VERSION}`;
const ASSET_CACHE = `winter-hollow-assets-${CACHE_VERSION}`;
const ACTIVE_CACHES = new Set([APP_CACHE, ASSET_CACHE]);

const IMAGE_EXT_RE = /\.(avif|webp|png|jpe?g|gif|svg|ico)$/i;
const BUNDLE_EXT_RE = /\.(js|css|woff2?)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !ACTIVE_CACHES.has(key))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableResponse(response) {
  return Boolean(response && response.ok && response.type === "basic");
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (isCacheableResponse(response)) {
    void cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      void cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, APP_CACHE));
    return;
  }

  if (IMAGE_EXT_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }

  if (BUNDLE_EXT_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(request, APP_CACHE));
  }
});
