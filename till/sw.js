// The POS service worker: keeps the app itself on the device, so a till can be opened or reloaded
// with no connection (ADR-002 stage 5). The build fills in FILES and VERSION (see vite.config.ts).
// It never touches the API (/pos, /terminal): what the till does offline is the app's own business.
const VERSION = 'e10c96089e44';
const FILES = ["/assets/client-CmHMkgbs.js","/assets/index-5n-Ku0Tr.css","/assets/index-DkP3WZzN.js","/assets/plus-jakarta-sans-latin-ext-wght-normal-DmpS2jIq.woff2","/assets/plus-jakarta-sans-latin-wght-normal-eXO_dkmS.woff2","/assets/plus-jakarta-sans-vietnamese-wght-normal-qRpaaN48.woff2","/assets/preload-helper-N8i69Xbc.js","/assets/syne-greek-wght-normal-5tOOQDeJ.woff2","/assets/syne-latin-ext-wght-normal-JjI8ZrW1.woff2","/assets/syne-latin-wght-normal-BVsvWWA4.woff2","/icon.svg","/index.html","/manifest.webmanifest"];
const CACHE = `dine365-pos-${VERSION}`;
const PAGE_WAIT_MS = 3000;

self.addEventListener('install', (event) => {
  // Every file of this build is fetched now, so the next start needs nothing from the network.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dine365-pos-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isApi = (url) => url.pathname.startsWith('/pos/') || url.pathname.startsWith('/terminal/') || url.pathname === '/pos' || url.pathname === '/terminal';

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || isApi(url)) return;

  if (req.mode === 'navigate') {
    // The page: the newest from the server when it answers quickly, else the one kept here.
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const fresh = await Promise.race([fetch(req), new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), PAGE_WAIT_MS))]);
          if (fresh.ok) return fresh;
        } catch {
          // no connection, or too slow to wait for
        }
        return (await cache.match('/index.html', { ignoreVary: true })) ?? Response.error();
      })(),
    );
    return;
  }
  // Built files carry a hash in their name: what is kept is always right.
  // Matched by address alone: a server's Vary header must not make a kept file look missing.
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(url.pathname, { ignoreVary: true, ignoreSearch: true })) ?? fetch(req)));
});
