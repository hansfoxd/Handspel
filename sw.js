// Beat Digits service worker: precache everything, then serve cache-first.
// Bump VERSION whenever any file below changes so phones pick up the update.
const VERSION = 'v6';
const CACHE = `beat-digits-${VERSION}`;

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/main.js',
  './js/scene.js',
  './js/hands.js',
  './js/audio.js',
  './js/problems.js',
  './js/lessons.js',
  './vendor/three.module.js',
  './vendor/three.core.js',
  './vendor/vision_bundle.mjs',
  './wasm/vision_wasm_internal.js',
  './wasm/vision_wasm_internal.wasm',
  './models/hand_landmarker.task',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

async function broadcast(msg) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const c of clients) c.postMessage(msg);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let done = 0;
    // One at a time: the WASM binary and model are large, and a phone on a
    // weak link copes better with sequential downloads than a burst.
    for (const url of ASSETS) {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error(`precache failed: ${url} (${res.status})`);
      await cache.put(url, res);
      done++;
      broadcast({ type: 'precache-progress', done, total: ASSETS.length });
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('beat-digits-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    broadcast({ type: 'offline-ready' });
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'status') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      const keys = await cache.keys();
      event.source.postMessage({ type: keys.length >= ASSETS.length ? 'offline-ready' : 'precache-progress', done: keys.length, total: ASSETS.length });
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // the app makes no cross-origin requests
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
