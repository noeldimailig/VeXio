const CACHE_NAME = 'embedsim-shell-v10';
const ASSETS = ['/', '/index.html', '/sw.js', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    fetch('/manifest.json', { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load asset manifest: HTTP ${response.status}`);
        return response.json();
      })
      .then((manifest) => {
        const assets = new Set(ASSETS);
        for (const entry of Object.values(manifest)) {
          for (const file of [entry.file, ...(entry.css || []), ...(entry.assets || [])]) {
            if (file) assets.add(`/${file}`);
          }
        }
        return caches.open(CACHE_NAME).then((cache) => cache.addAll([...assets]));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }
  const networkResponse = fetch(event.request);
  event.respondWith(networkResponse.catch(() => caches.match(event.request)));
  event.waitUntil(
    networkResponse
      .then((res) => {
        if (!res.ok) return;
        return caches.open(CACHE_NAME).then((cache) => cache.put(event.request, res.clone()));
      }, () => undefined)
      .catch((error) => console.error('Unable to cache response:', error))
  );
});
