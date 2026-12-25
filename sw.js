// Service worker ChessFriends (fichier généré par tools/build_sw.py — ne pas modifier sw.js à la main).
// Code de l'appli : gardé sur le téléphone et servi instantanément ; une nouvelle version est téléchargée
// en arrière-plan puis appliquée. Moteur, pièces, sons, icônes et Firebase : téléchargés une seule fois.
const VERSION = '6ffe1b9f6cf9';
const CODE = 'cf-code-' + VERSION;
const ASSETS = 'cf-assets-v1';
const PRECACHE = [
  'index.html',
  'js/app.js',
  'js/backend/firebase.js',
  'js/backend/index.js',
  'js/backend/mock.js',
  'js/backend/util.js',
  'js/chess/analysis.js',
  'js/chess/elo.js',
  'js/chess/engine.js',
  'js/chess/explain.js',
  'js/chess/game.js',
  'js/chess/openings.js',
  'js/chess/progress.js',
  'js/chess/theory.js',
  'js/chess/tour.js',
  'js/chess/variants.js',
  'js/chess/weak.js',
  'js/config.js',
  'js/lib/chess.js',
  'js/screens/analysis.js',
  'js/screens/bot.js',
  'js/screens/games.js',
  'js/screens/home.js',
  'js/screens/onboarding.js',
  'js/screens/openings.js',
  'js/screens/play.js',
  'js/screens/puzzles.js',
  'js/screens/settings.js',
  'js/screens/stats.js',
  'js/screens/tour.js',
  'js/screens/trainer.js',
  'js/screens/weak.js',
  'js/state.js',
  'js/ui/board.js',
  'js/ui/modal.js',
  'js/ui/review.js',
  'js/ui/share.js',
  'js/ui/sounds.js',
  'manifest.webmanifest',
  'styles.css'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CODE).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  const assets = await caches.open(ASSETS);
  for (const k of await caches.keys()) {
    if (k === CODE || k === ASSETS) continue;
    // Anciennes versions : on récupère le moteur et les fichiers lourds pour ne pas les retélécharger.
    if (k.startsWith('chessfriends-')) {
      const old = await caches.open(k);
      for (const req of await old.keys()) if (/\/(engine|pieces|icons|sounds)\//.test(req.url) && !(await assets.match(req))) { const r = await old.match(req); if (r) await assets.put(req, r); }
    }
    await caches.delete(k);
  }
  await self.clients.claim();
})()));

const isAsset = url => /\/(engine|pieces|icons|sounds)\//.test(url.pathname) || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isAsset(url)) {
    e.respondWith(caches.open(ASSETS).then(c => c.match(req).then(r => r || fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(CODE).then(c => c.match('index.html')).then(r => r || fetch(req)).catch(() => fetch(req)));
    return;
  }
  e.respondWith(caches.open(CODE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || fetch(req, { cache: 'no-cache' })));
});
