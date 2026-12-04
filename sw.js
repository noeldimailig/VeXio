const CACHE_NAME = 'embedsim-shell-v8';
const ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/src/app.js',
  '/src/arduino-cc.js',
  '/src/geometry.js',
  '/src/history.js',
  '/src/interaction.js',
  '/src/libraries.js',
  '/src/monaco-cpp.js',
  '/src/panels.js',
  '/src/renderer.js',
  '/src/sim-hal.js',
  '/src/sketch.js',
  '/src/storage.js',
  '/src/svg-utils.js',
  '/src/parts/index.js',
  '/src/parts/boards-displays.js',
  '/src/parts/lights-inputs.js',
  '/src/parts/outputs-power.js'
];
const OPTIONAL_ASSETS = [
  '/vendor/monaco/loader.js',
  '/vendor/monaco/editor/editor.main.js',
  '/vendor/monaco/editor/editor.main.css'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(ASSETS);
        await Promise.allSettled(OPTIONAL_ASSETS.map((u) => cache.add(u)));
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
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
