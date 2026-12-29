// Always prefer the newest files; fall back to the saved copy when offline.
// ?v= ties index.html to the matching scripts, so an update never mixes old and new files.
const CACHE = 'finance-tracker', V = '?v=5';
const FILES = ['./', 'app.css' + V, 'app.js' + V, 'store.js' + V, 'importer.js' + V, 'config.js' + V, 'libs.js', 'manifest.webmanifest', 'figtree-latin-wght-normal.woff2', 'anuphan-thai-wght-normal.woff2', 'icon-192.png'];
// One saved copy per file: a new version replaces the old one.
const save = async (req, res) => { const c = await caches.open(CACHE); await c.delete(req, { ignoreSearch: true }); await c.put(req, res); };
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(Promise.allSettled(FILES.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (r.ok) await save(f, r); }))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) e.waitUntil(save(e.request, r.clone()));
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
