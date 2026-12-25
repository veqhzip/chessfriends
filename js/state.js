export const APP_VERSION = 38;
import { backend } from './backend/index.js';

export const DEFAULT_SETTINGS = {
  theme: 'neon', pieces: 'staunty',
  sound: true, vibrate: true, discreet: false,
  showMoves: true, lastMove: true, premove: true, animate: true, confirmMove: false, autoQueen: true, coords: true, autoPause: true,
  showEval: true, photo: 'google',
};

export const THEMES = {
  neon: { bgStart: '#1f2a44', bgEnd: '#0b0f1a', name: 'Néon', bg: 'linear-gradient(180deg,#1f2a44 0%,#141b2d 45%,#0b0f1a 100%)', nav: '#05070d', light: '#d6deea', dark: '#4b5b7a', ink: '#0f172a', chip: 'rgba(255,255,255,.12)' },
  ocean: { bgStart: '#22c1f0', bgEnd: '#1e3a8a', name: 'Océan', bg: 'linear-gradient(180deg,#22c1f0 0%,#2f6bff 50%,#1e3a8a 100%)', nav: '#0b1b3f', light: '#e6f3ff', dark: '#4a8fe0', ink: '#0b2350', chip: 'rgba(255,255,255,.2)' },
  emerald: { bgStart: '#34d399', bgEnd: '#065f46', name: 'Émeraude', bg: 'linear-gradient(180deg,#34d399 0%,#10a37f 50%,#065f46 100%)', nav: '#062b22', light: '#f4f7dc', dark: '#5fa86a', ink: '#05362b', chip: 'rgba(255,255,255,.2)' },
  sun: { bgStart: '#ffb020', bgEnd: '#d62246', name: 'Soleil', bg: 'linear-gradient(180deg,#ffb020 0%,#ff6a3d 50%,#d62246 100%)', nav: '#3a0d12', light: '#fff1d9', dark: '#e0804f', ink: '#4a1414', chip: 'rgba(255,255,255,.22)' },
  green: { bgStart: '#3a3f36', bgEnd: '#1d201b', name: 'Classique vert', bg: 'linear-gradient(180deg,#3a3f36 0%,#2a2e27 50%,#1d201b 100%)', nav: '#141612', light: '#eeeed2', dark: '#769656', ink: '#1d201b', chip: 'rgba(255,255,255,.12)' },
};
export const PIECE_SETS = {
  staunty: 'Staunty', cardinal: 'Cardinal', california: 'California', maestro: 'Maestro', cburnett: 'Classique', merida: 'Merida',
  alpha: 'Alpha', chessnut: 'Chessnut', fantasy: 'Fantasy', horsey: 'Horsey', anarcandy: 'Anarcandy', pixel: 'Pixel',
};
export const EMOJIS = ['😎', '🔥', '👑', '😂', '💪', '🥳', '😈', '🧠', '🐐', '⚡'];
export const AVATAR_COLORS = ['#ff8a3d', '#3db4ff', '#22c55e', '#ef4444', '#a855f7', '#ffd60a', '#14c8e6', '#f472b6'];

export const TIME_CONTROLS = [
  { id: 'blitz3', label: 'Blitz 3 min', kind: 'blitz', base: 3 * 60000 },
  { id: 'blitz5', label: 'Blitz 5 min', kind: 'blitz', base: 5 * 60000 },
  { id: 'rapid10', label: 'Rapide 10 min', kind: 'rapid', base: 10 * 60000 },
  { id: 'rapid15', label: 'Rapide 15 min', kind: 'rapid', base: 15 * 60000 },
  { id: 'free', label: 'Sans limite', kind: 'free', base: null },
  { id: 'corr1', label: '1 jour / coup', kind: 'corr', base: 24 * 3600000, perMove: true },
  { id: 'corr3', label: '3 jours / coup', kind: 'corr', base: 72 * 3600000, perMove: true },
];
export const TC_ICON = { blitz: '⚡', rapid: '⏱', free: '∞', corr: '📅' };
export const TC_NAME = { blitz: 'Blitz', rapid: 'Rapide', free: 'Sans limite', corr: 'Partie longue' };

export const state = {
  user: null, profile: null, games: [], profiles: {}, pauseDiscreet: false,
  listeners: new Set(),
};
export function emit() { for (const l of state.listeners) l(); }

export const settings = () => ({ ...DEFAULT_SETTINGS, ...(state.profile?.settings || {}) });

export function applyTheme() {
  const s = settings(); const t = THEMES[s.theme] || THEMES.neon;
  const r = document.documentElement.style;
  r.setProperty('--bg', t.bg); r.setProperty('--bg-end', t.bgEnd); r.setProperty('--bg-start', t.bgStart); r.setProperty('--nav', t.nav); r.setProperty('--sq-light', t.light);
  r.setProperty('--sq-dark', t.dark); r.setProperty('--ink', t.ink); r.setProperty('--chip', t.chip);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.nav);
  // Gardé sur le téléphone pour afficher les bonnes couleurs dès l'ouverture (avant même le chargement de l'appli).
  try { localStorage.setItem('cf_theme', JSON.stringify({ bg: t.bg, 'bg-end': t.bgEnd, 'bg-start': t.bgStart, nav: t.nav, 'sq-light': t.light, 'sq-dark': t.dark, ink: t.ink, chip: t.chip })); } catch {}
}

export async function saveSetting(key, value) {
  state.profile.settings = { ...settings(), [key]: value };
  applyTheme(); emit();
  await backend.update(`users/${state.user.uid}`, { [`settings.${key}`]: value });
}

function randomCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = ''; for (let i = 0; i < 6; i++) s += A[Math.floor(Math.random() * A.length)];
  return s.slice(0, 3) + '-' + s.slice(3);
}

export async function ensureProfile(user) {
  let p = await backend.get(`users/${user.uid}`);
  if (!p || !p.friendCode) {
    let code;
    for (let i = 0; i < 5; i++) { code = randomCode(); if (!(await backend.get(`friendCodes/${code}`))) break; }
    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    p = {
      uid: user.uid, pseudo: p?.pseudo || '', photoURL: user.photoURL || '', avatarColor: color,
      emoji: '😎', friendCode: code, friends: [], settings: { ...DEFAULT_SETTINGS }, openings: {}, createdAt: backend.now(),
      ...(p || {}),
    };
    p.friendCode = code;
    await backend.set(`users/${user.uid}`, p, { merge: true });
    await backend.set(`friendCodes/${code}`, { uid: user.uid });
  }
  if (user.photoURL && p.photoURL !== user.photoURL) { p.photoURL = user.photoURL; backend.update(`users/${user.uid}`, { photoURL: user.photoURL }); }
  return p;
}

// --- Petites aides d'affichage ---
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function avatar(p, size = 42) {
  if (!p) return `<div class="pic" style="width:${size}px;height:${size}px;background:#64748b">?</div>`;
  const initial = esc((p.pseudo || '?').trim().charAt(0).toUpperCase());
  const usePhoto = p.photoURL && (p.settings?.photo || 'google') === 'google';
  if (usePhoto) return `<img class="pic" referrerpolicy="no-referrer" src="${esc(p.photoURL)}" style="width:${size}px;height:${size}px" alt="">`;
  return `<div class="pic" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .43)}px;background:${p.avatarColor || '#ff8a3d'}">${initial}</div>`;
}

const FR = { N: 'C', B: 'F', R: 'T', Q: 'D', K: 'R' };
export const frSan = san => san ? san.replace(/^[NBRQK]/, m => FR[m]).replace(/=([NBRQ])/, (_, m) => '=' + FR[m]) : '';
export function moveLabel(ply, san) { const n = Math.floor(ply / 2) + 1; return ply % 2 === 0 ? `${n}. ${frSan(san)}` : `${n}… ${frSan(san)}`; }

export function toast(msg, ms = 2600) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); requestAnimationFrame(() => t.classList.add('on'));
  setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); }, ms);
}

export function fmtClock(ms) {
  if (ms == null) return '∞';
  ms = Math.max(0, ms);
  const s = Math.ceil(ms / 1000);
  if (ms >= 3600000) { const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000); return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : `${h} h ${String(m).padStart(2, '0')}`; }
  if (ms < 10000) return `0:${(ms / 1000).toFixed(1).padStart(4, '0')}`;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export function fmtDate(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (diff === 0) return `auj. ${hm}`;
  if (diff === 1) return 'hier';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function profileOf(uid) { return uid === state.user?.uid ? state.profile : state.profiles[uid]; }
export function nameOf(uid, game) { return profileOf(uid)?.pseudo || game?.names?.[uid] || 'Pote'; }
