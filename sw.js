// Cache hors ligne : l'appli s'ouvre vite, et le moteur (7 Mo) n'est téléchargé qu'une fois.
const CACHE = 'chessfriends-v31';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const heavy = url.pathname.includes('/engine/') || url.pathname.includes('/pieces/') || url.pathname.includes('/icons/') || url.pathname.includes('/sounds/');
  if (heavy) {
    // Moteur, pièces, icônes : cache d'abord.
    e.respondWith(caches.open(CACHE).then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
  } else {
    // Code de l'appli : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
    // cache: 'no-cache' : on ignore le cache HTTP de GitHub Pages (10 min) pour avoir la dernière version tout de suite.
    e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => { if (res.ok) caches.open(CACHE).then(c => c.put(e.request, res.clone())); return res; }).catch(() => caches.match(e.request)));
  }
});
