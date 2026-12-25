// Service worker for the public site: lets it be installed and keeps pages readable without a connection.
// The build fills in the version and the list of pages to save up front (scripts/build-static.js).
const VERSION = '__VERSION__', CORE = '__CORE__';
const PAGES = 'pages-' + VERSION, RUNTIME = 'runtime';
// Other sites whose files the pages need: fonts, repo icons and screenshots, uploaded images.
const KEEP = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|raw\.githubusercontent\.com|avatars\.githubusercontent\.com)$/;

self.addEventListener('install', e => e.waitUntil(
  caches.open(PAGES).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== PAGES && k !== RUNTIME).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const save = (name, req, res) => { if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(name).then(c => c.put(req, copy)); } return res; };

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // The admin, Cloudflare's own endpoints and the worker itself always go to the network.
    // So does /routes/, a separate app with its own service worker (see the Pages workflow).
    if (/^\/(admin|cdn-cgi|routes)(\/|$)/.test(url.pathname) || url.pathname === '/sw.js' || url.pathname === '/content.json') return;
    if (req.mode === 'navigate') {
      // Pages: the network first so a visit always gets the newest build, the saved copy when offline or the network stalls.
      const saved = () => caches.match(url.pathname, { ignoreSearch: true }).then(r => r || caches.match('/'));
      const fresh = fetch(req).then(res => save(PAGES, url.pathname, res));
      e.respondWith(Promise.race([fresh, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => saved().then(r => r || fresh)).catch(saved));
      return;
    }
    // Files: saved copy first (their URLs change with every build), then the network.
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => save(PAGES, req, res)).catch(() => caches.match(req, { ignoreSearch: true }))));
    return;
  }
  if (KEEP.test(url.hostname) || /\/storage\/v1\/object\/public\//.test(url.pathname)) {
    // Fonts and images from elsewhere: show the saved copy at once and refresh it in the background.
    e.respondWith(caches.match(req).then(hit => { const fresh = fetch(req).then(res => save(RUNTIME, req, res)).catch(() => hit); return hit || fresh; }));
  }
});
