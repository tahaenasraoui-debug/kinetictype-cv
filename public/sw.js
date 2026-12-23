// The build fills in these two values (see precacheServiceWorker in vite.config.ts).
const VERSION = '__VERSION__';
const PRECACHE = ['__PRECACHE__'];

const SHELL_CACHE = `kinetictype-cv-shell-${VERSION}`;
// Kept across releases: the hand-tracking runtime and model are large and their URLs are versioned.
const VISION_CACHE = 'kinetictype-cv-vision-v1';
// Some servers send "Vary: Origin", which would stop module scripts matching their cached copy.
const MATCH = { ignoreVary: true };
const VISION_HOSTS = new Set(['cdn.jsdelivr.net', 'storage.googleapis.com']);

self.addEventListener('install', (event) => {
  // If any file fails, the install fails and the previous version keeps working offline.
  // No skipWaiting: pages still open on the old version keep the files they were built with.
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, VISION_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('kinetictype-cv-') && !keep.has(name))
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, MATCH);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch {
    const cached =
      (await cache.match(request, MATCH)) ??
      (request.mode === 'navigate' ? await cache.match('./index.html', MATCH) : undefined);
    return cached ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (VISION_HOSTS.has(url.hostname)) {
    event.respondWith(cacheFirst(request, VISION_CACHE));
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith('/v1/')) return;

  // Hashed files never change, so the cached copy is always right
  const isHashedAsset = url.pathname.includes('/assets/');
  event.respondWith(isHashedAsset ? cacheFirst(request, SHELL_CACHE) : networkFirst(request));
});
