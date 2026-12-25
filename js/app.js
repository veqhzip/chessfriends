import { initBackend, backend, usingFirebase } from './backend/index.js';
import { state, emit, ensureProfile, applyTheme, settings, esc, APP_VERSION } from './state.js';
import { pauseGame, colorOf, takeSecrets, revealSecrets } from './chess/game.js';
import { reportTours, myTours } from './chess/tour.js';
import { DEMO_USERS } from './backend/mock.js';
import { maybeAnalyzeInBackground } from './chess/analysis.js';

import * as home from './screens/home.js';
import * as play from './screens/play.js';
import * as games from './screens/games.js';
import * as analysis from './screens/analysis.js';
import * as openings from './screens/openings.js';
import * as bot from './screens/bot.js';
import * as puzzles from './screens/puzzles.js';
import { puzzlesToDo } from './screens/puzzles.js';
import { rateGames } from './chess/elo.js';
import { applyCustomLines } from './chess/openings.js';
import * as trainer from './screens/trainer.js';
import * as stats from './screens/stats.js';
import * as tour from './screens/tour.js';
import * as weak from './screens/weak.js';
import * as settingsScreen from './screens/settings.js';
import * as onboarding from './screens/onboarding.js';

const ROUTES = [
  [/^\/?$/, home, 'home'],
  [/^\/new(?:\/(.+))?$/, home, 'home', 'new'],
  [/^\/game\/(.+)$/, play, null],
  [/^\/bot$/, bot, 'home'],
  [/^\/bot\/play$/, bot, null, 'play'],
  [/^\/games$/, games, 'games'],
  [/^\/analysis\/([^/]+)(?:\/(\d+))?$/, analysis, 'games'],
  [/^\/openings$/, openings, 'openings'],
  [/^\/opening\/([^/]+)$/, openings, 'openings', 'detail'],
  [/^\/opening\/([^/]+)\/new$/, openings, null, 'new'],
  [/^\/review$/, trainer, 'openings', 'review'],
  [/^\/train\/([^/]+)(?:\/([^/]+))?$/, trainer, 'openings'],
  [/^\/stats$/, stats, 'stats'],
  [/^\/puzzles$/, puzzles, 'stats'],
  [/^\/puzzles\/solve$/, puzzles, null, 'solve'],
  [/^\/duel\/(.+)$/, stats, 'stats', 'duel'],
  [/^\/brilliants$/, stats, 'stats', 'brilliants'],
  [/^\/brilliant\/([^/]+)\/(\d+)$/, stats, 'stats', 'brilliant'],
  [/^\/weak$/, weak, 'stats'],
  [/^\/tours$/, tour, 'home'],
  [/^\/tour\/([^/]+)$/, tour, 'home', 'one'],
  [/^\/settings$/, settingsScreen, 'settings'],
];

const app = document.getElementById('app');
const nav = document.getElementById('nav');
let current = null; let cleanup = null;

function route() {
  if (!state.user || !state.profile) return;
  if (!state.profile.pseudo) { mount(onboarding, [], null, null); return; }
  const path = location.hash.replace(/^#/, '') || '/';
  for (const [re, mod, tab, sub] of ROUTES) {
    const m = path.match(re);
    if (m) { mount(mod, m.slice(1), tab, sub); return; }
  }
  location.hash = '#/';
}

function mount(mod, params, tab, sub) {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = null; current = { mod, params, sub };
  nav.hidden = !tab;
  app.classList.toggle('nonav', !tab);
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  window.scrollTo(0, 0);
  cleanup = mod.render(app, params, sub) || null;
  // Apparition douce de l'écran
  app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter');
  clearTimeout(mount.t); mount.t = setTimeout(() => app.classList.remove('enter'), 300);
}

// Les écrans se redessinent quand les données changent (s'ils le demandent).
state.listeners.add(() => { if (current?.mod.onData) current.mod.onData(); });

// Pastille rouge sur l'onglet Stats : nombre d'exercices à faire (comme une notification).
function updateBadges() {
  const a = document.querySelector('#nav [data-tab="stats"]'); if (!a) return;
  let n = 0; try { n = state.user && state.profile ? puzzlesToDo() : 0; } catch {}
  let b = a.querySelector('.nbadge');
  if (n) { if (!b) { b = document.createElement('span'); b.className = 'nbadge'; a.appendChild(b); } b.textContent = n > 9 ? '9+' : n; }
  else b?.remove();
}
state.listeners.add(updateBadges);

function loginScreen(err = '') {
  nav.hidden = true; app.classList.add('nonav');
  const local = backend.mode === 'local';
  app.innerHTML = `<div class="login">
    <img src="icons/chessfriends-icon-512.png" alt="">
    <div class="logo" style="font-size:34px">Chess<span>Friends</span></div>
    <p>Les échecs entre potes : parties en direct, scores, analyse et ouvertures.</p>
    ${local ? `<p style="font-size:13px;background:rgba(255,255,255,.1);padding:10px;border-radius:12px">Mode test local (Firebase pas encore configuré). Choisis un joueur de démo ; ouvre un 2ᵉ onglet pour jouer l'autre.</p>
      ${DEMO_USERS.map(u => `<button class="gbtn" data-demo="${u.uid}">♟ Jouer en tant que ${esc(u.displayName)}</button>`).join('')}`
    : `<button class="gbtn" id="g"><svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continuer avec Google</button>`}
    ${err ? `<p style="color:#fca5a5">${esc(err)}</p>` : ''}
  </div>`;
  app.querySelector('#g')?.addEventListener('click', () => backend.signIn().catch(e => loginScreen('Connexion impossible : ' + e.message)));
  app.querySelectorAll('[data-demo]').forEach(b => b.addEventListener('click', () => backend.signIn(b.dataset.demo)));
}

let unsubs = [];
const friendSubs = new Map();
function watchFriends() {
  const ids = new Set([...(state.profile.friends || []), ...state.games.flatMap(g => g.players), ...myTours().flatMap(t => t.players)]);
  ids.delete(state.user.uid);
  for (const id of ids) if (!friendSubs.has(id)) {
    friendSubs.set(id, backend.watch(`users/${id}`, p => { if (p) { const nb = Object.keys(p.tours || {}).length; const had = Object.keys(state.profiles[id]?.tours || {}).length; state.profiles[id] = p; if (nb !== had || !had) setTimeout(watchFriends, 0); emit(); } }));
  }
}

// Démarrage instantané : on garde sur le téléphone les dernières données (profil, parties, potes)
// et on les affiche tout de suite, pendant que Firebase se connecte et les met à jour.
const SNAP = 'cf_snap_v1';
function loadSnap() { try { const s = JSON.parse(localStorage.getItem(SNAP) || 'null'); return s && s.user && s.profile ? s : null; } catch { return null; } }
let snapTimer = null;
function saveSnapSoon() {
  if (!usingFirebase || !state.user || !state.profile || snapTimer) return;
  snapTimer = setTimeout(() => {
    snapTimer = null; if (!state.user || !state.profile) return;
    const u = state.user;
    const snap = { user: { uid: u.uid, displayName: u.displayName || '', photoURL: u.photoURL || '', email: u.email || '' }, profile: state.profile, games: state.games, profiles: state.profiles, at: Date.now() };
    try { localStorage.setItem(SNAP, JSON.stringify(snap)); }
    catch { try { snap.games = state.games.slice(0, 60).map(g => ({ ...g, analysis: null })); localStorage.setItem(SNAP, JSON.stringify(snap)); } catch {} }
  }, 1500);
}
state.listeners.add(saveSnapSoon);

async function start() {
  let fromCache = false;
  const snap = usingFirebase ? loadSnap() : null;
  if (snap) {
    state.user = snap.user; state.profile = snap.profile; state.games = snap.games || []; state.gamesLoaded = true; state.profiles = snap.profiles || {};
    try { applyCustomLines(state.profile.customLines || {}); } catch {}
    applyTheme(); fromCache = true; route();
  } else applyTheme();
  await initBackend();
  backend.onAuth(async user => {
    unsubs.forEach(u => u()); unsubs = []; friendSubs.forEach(u => u()); friendSubs.clear();
    const keep = fromCache && user && state.user && user.uid === state.user.uid; fromCache = false;
    if (!keep) { state.user = user; state.profile = null; state.games = []; state.profiles = {}; state.gamesLoaded = false; }
    else state.user = user;
    if (!user) { try { localStorage.removeItem(SNAP); } catch {} loginScreen(); return; }
    if (!keep) {
      try { state.profile = await ensureProfile(user); applyCustomLines(state.profile.customLines || {}); }
      catch (e) { console.error(e); loginScreen('Erreur de chargement du profil : ' + e.message); return; }
      applyTheme();
    } else ensureProfile(user).catch(e => console.warn(e));
    let first = !keep;
    unsubs.push(backend.watch(`users/${user.uid}`, p => {
      if (!p) return;
      state.profile = p; applyCustomLines(p.customLines || {}); applyTheme(); watchFriends(); rateGames();
      if (first) { first = false; route(); } else emit();
    }));
    unsubs.push(backend.watchQuery('games', 'players', 'array-contains', user.uid, list => {
      state.games = takeSecrets(list); state.gamesLoaded = true; watchFriends(); emit();
      maybeAnalyzeInBackground(); rateGames(); reportTours(); revealSecrets();
    }));
    if (keep) watchFriends();
  });
}

window.addEventListener('hashchange', route);

// Journal d'erreurs : si un bug arrive chez toi ou un pote, il est noté discrètement dans ton profil
// (20 dernières erreurs, avec l'écran et la version) pour pouvoir le corriger sans avoir à le décrire.
const seenErr = new Set(); let errCount = 0;
function logError(kind, msg, stack) {
  try {
    msg = String(msg || '').slice(0, 300); if (!msg || /ResizeObserver|Script error/.test(msg)) return;
    const key = kind + msg; if (seenErr.has(key) || errCount >= 5 || !state.user || !state.profile || backend.mode === 'local') return;
    seenErr.add(key); errCount++;
    const e = { at: Date.now(), v: APP_VERSION, kind, msg, stack: String(stack || '').slice(0, 600), screen: location.hash.replace(/\/[A-Za-z0-9_-]{15,}/g, '/…'), ua: navigator.userAgent.slice(0, 160) };
    const list = [...(state.profile.errLog || []), e].slice(-20);
    state.profile.errLog = list;
    backend.update(`users/${state.user.uid}`, { errLog: list }).catch(() => {});
  } catch {}
}
addEventListener('error', e => logError('error', e.message, e.error && e.error.stack));
addEventListener('unhandledrejection', e => { const r = e.reason; logError('promise', r && (r.message || r), r && r.stack); });
const _ce = console.error; console.error = (...a) => { _ce.apply(console, a); const er = a.find(x => x instanceof Error); logError('console', er ? er.message : a.map(String).join(' '), er && er.stack); };

// Petit indicateur quand la connexion internet est coupée.
const off = document.createElement('div'); off.id = 'offline'; off.innerHTML = '<i></i>Hors connexion · reconnexion…'; document.body.appendChild(off);
const netState = () => off.classList.toggle('on', navigator.onLine === false);
addEventListener('online', netState); addEventListener('offline', netState); netState();

// Pause automatique quand on quitte l'appli (ex. téléphone verrouillé pour un client).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || !state.user || !settings().autoPause) return;
  if (backend.mode === 'local') return; // en mode test à 2 onglets, changer d'onglet ne doit pas mettre en pause
  for (const g of state.games) if (g.status === 'active' && !g.pause && colorOf(g) && !g.tc?.perMove) pauseGame(g);
});

// Mises à jour : on vérifie au lancement et à chaque retour dans l'appli, et on recharge dès qu'une nouvelle version est prête.
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false, pending = false;
  // Nouvelle version prête : on recharge tout de suite, sauf pendant une partie (on attend de changer d'écran ou de quitter l'appli).
  const busy = () => /^#\/(game\/|bot\/play|puzzles\/solve|train\/)/.test(location.hash);
  const doReload = () => { if (!reloaded) { reloaded = true; location.reload(); } };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController) return; if (busy()) pending = true; else doReload(); });
  window.addEventListener('hashchange', () => { if (pending && !busy()) doReload(); });
  document.addEventListener('visibilitychange', () => { if (pending && document.visibilityState === 'hidden') doReload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}

// Pas de zoom au double-toucher ni au pincement (iPhone).
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
let lastTouch = 0;
document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastTouch < 350 && !e.target.closest('input,select,textarea,button,a,[data-act]')) e.preventDefault(); lastTouch = n; }, { passive: false });

start();
