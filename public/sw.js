// Mise en cache pour l'ouverture instantanee et l'usage hors connexion.
const CACHE = 'anatomia-c7f465db80';
const SHELL = ['./', 'style.css?v=c7f465db80', 'boot.js?v=c7f465db80', 'app.js?v=c7f465db80', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('anatomia-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}
async function networkFirst(request, keep, key = request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && keep(response)) cache.put(key, response.clone());
    return response;
  } catch (error) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.pathname;
  if (path.endsWith('/api/organ')) {
    // Les contenus reserves a un abonne ne sont jamais gardes dans le cache partage.
    event.respondWith(networkFirst(request, r => (r.headers.get('cache-control') || '').includes('public')));
  } else if (path.includes('/api/')) {
    return;
  } else if (url.searchParams.has('v')) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === 'navigate') {
    const home = path.endsWith('/') || path.endsWith('index.html');
    event.respondWith(networkFirst(request, () => true, home ? './' : request));
  } else {
    event.respondWith(networkFirst(request, () => true));
  }
});
