/* Service Worker: офлайн-кэш приложения.
   Имя кэша автоматически привязано к APP_VERSION из js/state.js.
   Стратегия: network-first для навигации, stale-while-revalidate для своей статики,
   cache-first для CDN. Google API и вход не кэшируются. */
const SHELL = [
  './',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/state.js',
  './js/settings.js',
  './js/stats.js',
  './js/calendar.js',
  './js/render.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

let cacheName = null;

async function resolveCacheName() {
  if (cacheName) return cacheName;
  let ver = 'dev';
  try {
    const res = await fetch('./js/state.js', { cache: 'no-store' });
    const text = await res.text();
    const m = text.match(/APP_VERSION\s*=\s*'([^']+)'/);
    if (m) ver = m[1];
  } catch (e) { /* офлайн — оставляем dev */ }
  cacheName = 'ege-' + ver;
  return cacheName;
}

const canCache = (url) => url.origin === location.origin || url.hostname === 'cdn.jsdelivr.net';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const name = await resolveCacheName();
    const c = await caches.open(name);
    await c.addAll(SHELL);
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('ege-') && k !== name).map((k) => caches.delete(k)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!canCache(url)) return;

  e.respondWith((async () => {
    const name = await resolveCacheName();
    const c = await caches.open(name);
    const isCDN = url.hostname === 'cdn.jsdelivr.net';

    if (req.mode === 'navigate') {
      try {
        const res = await fetch(req);
        const copy = res.clone();
        await c.put('./', copy);
        return res;
      } catch (err) {
        const hit = await c.match('./');
        return hit || Response.error();
      }
    }

    if (isCDN) {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) {
        const copy = res.clone();
        await c.put(req, copy);
      }
      return res;
    }

    const cached = await c.match(req);
    const network = fetch(req)
      .then(async (res) => {
        if (res && res.ok) {
          const copy = res.clone();
          await c.put(req, copy);
        }
        return res;
      })
      .catch(() => cached);
    return cached || network;
  })());
});