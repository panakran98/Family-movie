// Keeps a copy of the app on the device so that it opens without a connection.
// Online, the newest files are used, so an update on GitHub shows up by itself.
const CACHE = 'family-movie-shelf-4';
const FILES = ['./', 'index.html', 'i18n.js', 'style.css', 'app.js', 'store.js', 'config.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png',
  'vendor/firebase-app.js', 'vendor/firebase-auth.js', 'vendor/firebase-firestore.js',
  'vendor/sofia-sans-latin-wght-normal.woff2', 'vendor/sofia-sans-greek-wght-normal.woff2',
  'vendor/sofia-sans-condensed-latin-wght-normal.woff2', 'vendor/sofia-sans-condensed-greek-wght-normal.woff2'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('family-movie-shelf-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(request, { ignoreSearch: true });
    const net = fetch(request).then(r => { if (r.ok) cache.put(request, r.clone()); return r; });
    if (!saved) return net;
    net.catch(() => { });
    return Promise.race([net, new Promise(ok => setTimeout(() => ok(saved), 3000))]).catch(() => saved);
  })());
});
