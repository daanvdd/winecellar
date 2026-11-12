// Service worker: network-first met cache-fallback.
// ⚠️ Verhoog CACHE_NAME bij ELKE deploy, anders blijven mobiele gebruikers oude versies zien.
const CACHE_NAME = 'wijnkelder-v2';

const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css',
  '/js/app.js',
  '/js/state.js',
  '/js/auth.js',
  '/js/model.js',
  '/js/utils.js',
  '/js/photo.js',
  '/js/render/icons.js',
  '/js/render/card.js',
  '/js/render/layout.js',
  '/js/render/voorraad.js',
  '/js/render/binnenkort.js',
  '/js/render/onlangs.js',
  '/js/render/historie.js',
  '/js/render/sommelier.js',
  '/js/render/detail.js',
  '/js/render/form.js',
  '/js/render/import.js',
  '/js/render/misc.js',
  '/icons/icon.svg',
  '/icons/icon-192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // API-routes NOOIT uit de cache: altijd live voorraad (wijzigingen van andere gezinsleden).
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  const cacheable = url.origin === self.location.origin
    || url.hostname === 'fonts.googleapis.com'
    || url.hostname === 'fonts.gstatic.com';
  if (!cacheable) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('/index.html');
        return Response.error();
      }),
  );
});
