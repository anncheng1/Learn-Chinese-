// Offline support. The app's own files: network first for the page, cached copy
// then background refresh for the rest. The scanner's big files (scan/lib) are kept
// once downloaded and never re-fetched: raise LIB's number whenever one of them changes. Pinned fonts from the CDNs: cache first.
const CACHE = 'learn-chinese-v3', LIB = 'scan-lib-v1';
const CORE = ['./', 'examples.json', 'links.js', 'manifest.webmanifest', 'vendor/hanzi-writer.min.js', 'icons/icon-192.png',
  'scan/', 'scan/app.js', 'scan/ocr-worker.js', 'scan/manifest.webmanifest'];
const STROKES = Array.from({ length: 20 }, (_, i) => `strokes/t${i}.json`);
const FONTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // Only this app's old caches: other apps share the github.io origin.
    for (const k of await caches.keys()) if ((k.startsWith('learn-chinese-') && k !== CACHE) || (k.startsWith('scan-lib-') && k !== LIB)) await caches.delete(k);
    await self.clients.claim();
    const c = await caches.open(CACHE);
    await Promise.allSettled(STROKES.map(async u => (await c.match(u)) || c.add(u)));
  })());
});

async function lib(req) {
  const c = await caches.open(LIB), hit = await c.match(req.url);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req.url, res.clone()).catch(() => {});
  return res;
}

async function fresh(req, key = req) {
  const res = await fetch(req);
  if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    const page = url.pathname.includes('/scan/') ? 'scan/' : './';
    e.respondWith(fresh(req, page).catch(async () => (await (await caches.open(CACHE)).match(page)) || Response.error()));
  } else if (url.origin === location.origin && url.pathname.includes('/scan/lib/')) {
    e.respondWith(lib(req));
  } else if (url.origin === location.origin || FONTS.includes(url.hostname)) {
    e.respondWith((async () => {
      const hit = await (await caches.open(CACHE)).match(req);
      if (!hit) return fresh(req);
      if (url.origin === location.origin) e.waitUntil(fresh(req).catch(() => {}));
      return hit;
    })());
  }
});
