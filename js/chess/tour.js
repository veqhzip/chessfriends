// Tournois entre potes : chacun affronte tous les autres (une ou deux fois).
// Le tournoi est rangé dans le profil de l'organisateur (lisible par ses potes) ; chaque joueur note le résultat
// de ses propres parties dans son profil (« tourRes »), car une partie n'est lisible que par ses deux joueurs.
import { backend } from '../backend/index.js';
import { state, nameOf, profileOf, TIME_CONTROLS } from '../state.js';
import { createGame, acceptGame, gamePath } from './game.js';

export const WIN = 1, DRAW = 0.5;

// Tous les tournois où je joue (les miens et ceux de mes potes).
export function myTours() {
  const me = state.user?.uid; const out = [];
  for (const p of [state.profile, ...Object.values(state.profiles)]) {
    for (const t of Object.values(p?.tours || {})) if (t && t.players?.includes(me) && !out.some(x => x.id === t.id)) out.push(t);
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}
export const tourById = id => myTours().find(t => t.id === id) || null;

// Calendrier « tous contre tous » : à chaque journée, chacun joue au plus une partie.
export function pairings(t) {
  const n = t.players.length; const ids = [...Array(n).keys()]; if (n % 2) ids.push(-1); // -1 = exempt
  const N = ids.length, out = []; let arr = [...ids];
  for (let r = 0; r < N - 1; r++) {
    for (let k = 0; k < N / 2; k++) {
      const a = arr[k], b = arr[N - 1 - k]; if (a < 0 || b < 0) continue;
      const i = Math.min(a, b), j = Math.max(a, b);
      out.push({ i, j, leg: 0, round: r + 1, white: (i + j) % 2 ? i : j });
    }
    arr = [arr[0], arr[N - 1], ...arr.slice(1, N - 1)];
  }
  if (t.legs === 2) for (const p of [...out]) out.push({ ...p, leg: 1, round: p.round + N - 1, white: p.white === p.i ? p.j : p.i });
  return out.map(p => ({ ...p, key: `${p.i}_${p.j}_${p.leg}`, a: t.players[p.i], b: t.players[p.j], whiteUid: t.players[p.white] }));
}

export const tourGameId = (t, p) => `t_${t.id}_${p.key}`;
export const myTourGame = (t, p) => state.games.find(g => g.id === tourGameId(t, p) && g.status !== 'declined') || null;
// Résultat d'un match : uid du gagnant, 'draw', ou null.
export function resultOf(t, p) {
  const g = myTourGame(t, p); if (g?.status === 'finished') return winnerUid(g);
  for (const u of [p.a, p.b]) { const r = profileOf(u)?.tourRes?.[t.id]?.[p.key]; if (r) return r; }
  return null;
}
const winnerUid = g => (g.result.winner === 'draw' ? 'draw' : g.result.winner === 'w' ? g.white : g.black);

// Classement : points, puis résultats entre joueurs à égalité, puis nombre de victoires.
export function standings(t, results = null) {
  const ps = pairings(t).map(p => ({ ...p, r: results ? results[p.key] || null : resultOf(t, p) }));
  const rows = t.players.map(uid => {
    const s = { uid, pts: 0, V: 0, N: 0, D: 0, played: 0, h2h: 0 };
    for (const p of ps) { if (!p.r || (p.a !== uid && p.b !== uid)) continue; s.played++; if (p.r === 'draw') { s.N++; s.pts += DRAW; } else if (p.r === uid) { s.V++; s.pts += WIN; } else s.D++; }
    return s;
  });
  for (const s of rows) {
    const tied = new Set(rows.filter(x => x.pts === s.pts).map(x => x.uid));
    for (const p of ps) if (p.r && tied.has(p.a) && tied.has(p.b) && (p.a === s.uid || p.b === s.uid)) s.h2h += p.r === 'draw' ? DRAW : p.r === s.uid ? WIN : 0;
  }
  const cmp = (a, b) => b.pts - a.pts || b.h2h - a.h2h || b.V - a.V;
  rows.sort(cmp);
  rows.forEach((s, i) => { s.rank = i && cmp(rows[i - 1], s) === 0 ? rows[i - 1].rank : i + 1; });
  const done = ps.filter(p => p.r).length;
  const over = !!t.endedAt || done === ps.length;
  return { rows, done, total: ps.length, over, champions: over && done ? rows.filter(s => s.rank === 1).map(s => s.uid) : [] };
}

export const tourName = (t, uid) => profileOf(uid)?.pseudo || t.names?.[uid] || nameOf(uid);
export const myTodo = t => (standings(t).over ? [] : pairings(t).filter(p => (p.a === state.user.uid || p.b === state.user.uid) && !resultOf(t, p)));

export async function createTour({ name, players, tc, inc = 0, legs = 1 }) {
  const id = 'c' + Math.random().toString(36).slice(2, 10); const me = state.user.uid;
  // Ordre tiré au sort (il décide des couleurs et du calendrier).
  const order = [me, ...players]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const t = { id, name, by: me, players: order, names: Object.fromEntries(order.map(u => [u, nameOf(u)])), tc, inc, legs, createdAt: backend.now(), endedAt: null };
  await backend.update(`users/${me}`, { [`tours.${id}`]: t });
  state.profile.tours = { ...(state.profile.tours || {}), [id]: t };
  return id;
}
export const endTour = t => backend.update(`users/${t.by}`, { [`tours.${t.id}.endedAt`]: backend.now() });
export const deleteTour = t => backend.update(`users/${t.by}`, { [`tours.${t.id}`]: null });

// Lance (ou rejoint) mon match. L'identifiant de la partie est fixe : impossible de la créer en double.
export async function playPairing(t, p) {
  const id = tourGameId(t, p);
  const cur = myTourGame(t, p) || await backend.get(gamePath(id)).catch(() => null);
  if (cur && cur.status !== 'declined') { if (cur.status === 'invited' && cur.createdBy !== state.user.uid) await acceptGame(cur); return id; }
  const opp = p.a === state.user.uid ? p.b : p.a;
  const inc = TIME_CONTROLS.find(x => x.id === t.tc)?.perMove ? 0 : t.inc || 0;
  return createGame(opp, t.tc, { id, players: [p.a, p.b], whiteUid: p.whiteUid, inc, tour: { id: t.id, key: p.key, name: t.name } });
}

// Note dans mon profil le résultat de mes parties de tournoi, pour que les autres le voient.
const sent = new Set();
export function reportTours() {
  if (!state.profile || !state.user) return;
  const patch = {}; const keys = [];
  for (const g of state.games) {
    if (!g.tour || g.status !== 'finished' || !g.result) continue;
    const r = winnerUid(g); const k = `${g.tour.id}.${g.tour.key}`;
    if (state.profile.tourRes?.[g.tour.id]?.[g.tour.key] === r || sent.has(k + r)) continue;
    patch[`tourRes.${k}`] = r; keys.push(k + r); sent.add(k + r);
  }
  if (keys.length) backend.update(`users/${state.user.uid}`, patch).catch(() => keys.forEach(k => sent.delete(k)));
}
