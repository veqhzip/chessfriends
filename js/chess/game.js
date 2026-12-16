import { Chess } from '../lib/chess.js';
import { backend } from '../backend/index.js';
import { state, TIME_CONTROLS, nameOf } from '../state.js';

const now = () => backend.now();
export const gamePath = id => `games/${id}`;

export function chessFromMoves(moves) {
  const c = new Chess();
  for (const m of moves || []) c.move(m);
  return c;
}

export async function createGame(oppUid, tcId, { rematchOf = null, whiteUid = null } = {}) {
  const me = state.user.uid;
  const tc = TIME_CONTROLS.find(t => t.id === tcId) || TIME_CONTROLS[1];
  const white = whiteUid || (Math.random() < 0.5 ? me : oppUid);
  const black = white === me ? oppUid : me;
  const game = {
    players: [me, oppUid], white, black, createdBy: me,
    names: { [me]: state.profile.pseudo, [oppUid]: nameOf(oppUid) },
    emojis: { [me]: state.profile.emoji || '😎' },
    status: 'invited', tc: { id: tc.id, label: tc.label, kind: tc.kind, base: tc.base },
    moves: [], fen: new Chess().fen(), clocks: { w: tc.base, b: tc.base }, turnStart: null,
    pause: null, resumeAt: null, drawOffer: null, undoReq: null, result: null,
    createdAt: now(), startedAt: null, finishedAt: null, lastMoveAt: null, analysis: null, rematchOf, rematchId: null,
  };
  return backend.add('games', game);
}

export async function acceptGame(g) {
  await backend.update(gamePath(g.id), {
    status: 'active', startedAt: now(), turnStart: now(),
    [`names.${state.user.uid}`]: state.profile.pseudo, [`emojis.${state.user.uid}`]: state.profile.emoji || '😎',
  });
}
export const declineGame = g => backend.update(gamePath(g.id), { status: 'declined', finishedAt: now() });

export const colorOf = (g, uid = state.user.uid) => (g.white === uid ? 'w' : g.black === uid ? 'b' : null);
export const opponentOf = (g, uid = state.user.uid) => g.players.find(p => p !== uid);
export const turnOf = g => (g.moves.length % 2 === 0 ? 'w' : 'b');
export const isMyTurn = g => g.status === 'active' && !g.pause && turnOf(g) === colorOf(g);

// Temps restant d'une couleur à l'instant t.
export function remaining(g, color, t = now()) {
  if (!g.tc.base) return null;
  let r = g.clocks[color];
  if (g.status === 'active' && !g.pause && turnOf(g) === color && g.turnStart) r -= Math.max(0, t - g.turnStart);
  return r;
}

function endInfo(c) {
  if (c.isCheckmate()) return { winner: c.turn() === 'w' ? 'b' : 'w', reason: 'mat' };
  if (c.isStalemate()) return { winner: 'draw', reason: 'pat' };
  if (c.isInsufficientMaterial()) return { winner: 'draw', reason: 'matériel insuffisant' };
  if (c.isThreefoldRepetition()) return { winner: 'draw', reason: 'répétition' };
  if (c.isDraw()) return { winner: 'draw', reason: 'règle des 50 coups' };
  return null;
}

export async function makeMove(g, from, to, promotion = 'q') {
  const c = chessFromMoves(g.moves);
  let mv;
  try { mv = c.move({ from, to, promotion }); } catch { return null; }
  const t = now();
  const color = mv.color;
  const patch = { moves: [...g.moves, mv.san], fen: c.fen(), lastMoveAt: t, drawOffer: null, undoReq: null };
  if (g.tc.base) {
    const left = remaining(g, color, t);
    if (left <= 0) { await finish(g, { winner: color === 'w' ? 'b' : 'w', reason: 'temps écoulé' }); return null; }
    patch[`clocks.${color}`] = left;
  }
  patch.turnStart = t;
  const end = endInfo(c);
  if (end) Object.assign(patch, { status: 'finished', result: end, finishedAt: t, turnStart: null });
  await backend.update(gamePath(g.id), patch);
  return mv;
}

export async function finish(g, result) {
  if (g.status === 'finished') return;
  const patch = { status: 'finished', result, finishedAt: now(), turnStart: null, pause: null, drawOffer: null, undoReq: null };
  // On fige les pendules au moment de la fin.
  if (g.tc.base && g.status === 'active' && !g.pause) { const tc = turnOf(g); patch[`clocks.${tc}`] = Math.max(0, remaining(g, tc)); }
  await backend.update(gamePath(g.id), patch);
}

export const resign = g => finish(g, { winner: colorOf(g) === 'w' ? 'b' : 'w', reason: 'abandon' });
export const claimTimeout = (g, color) => finish(g, { winner: color === 'w' ? 'b' : 'w', reason: 'temps écoulé' });

export const offerDraw = g => backend.update(gamePath(g.id), { drawOffer: state.user.uid });
export const answerDraw = (g, yes) => yes ? finish(g, { winner: 'draw', reason: 'nulle acceptée' }) : backend.update(gamePath(g.id), { drawOffer: null });

export const requestUndo = g => backend.update(gamePath(g.id), { undoReq: state.user.uid });
export async function answerUndo(g, yes) {
  if (!yes) return backend.update(gamePath(g.id), { undoReq: null });
  const req = g.undoReq; const reqColor = colorOf(g, req);
  const moves = [...g.moves];
  const lastMover = moves.length % 2 === 1 ? 'w' : 'b';
  moves.splice(-(lastMover === reqColor ? 1 : 2));
  const patch = { moves, fen: chessFromMoves(moves).fen(), undoReq: null, drawOffer: null, turnStart: now() };
  // On garde les temps restants tels quels, on fige seulement le temps du joueur qui jouait.
  if (g.tc.base) { const tc = turnOf(g); patch[`clocks.${tc}`] = remaining(g, tc); }
  await backend.update(gamePath(g.id), patch);
}

export async function pauseGame(g) {
  if (g.status !== 'active' || g.pause) return;
  const patch = { pause: { by: state.user.uid, at: now(), ready: {} }, resumeAt: null };
  if (g.tc.base) { const tc = turnOf(g); patch[`clocks.${tc}`] = remaining(g, tc); }
  await backend.update(gamePath(g.id), patch);
}

export async function setReady(g) {
  if (!g.pause) return;
  const ready = { ...(g.pause.ready || {}), [state.user.uid]: true };
  if (g.players.every(p => ready[p])) {
    const at = now() + 3000;
    await backend.update(gamePath(g.id), { pause: null, resumeAt: at, turnStart: at });
  } else await backend.update(gamePath(g.id), { 'pause.ready': ready });
}

export async function rematch(g) {
  if (g.rematchId) return g.rematchId;
  const opp = opponentOf(g);
  const id = await createGame(opp, g.tc.id, { rematchOf: g.id, whiteUid: g.black });
  await backend.update(gamePath(g.id), { rematchId: id });
  return id;
}

// Résultat d'une partie terminée pour un joueur : 'V' | 'N' | 'D'.
export function resultFor(g, uid = state.user.uid) {
  if (!g.result) return null;
  if (g.result.winner === 'draw') return 'N';
  return g.result.winner === colorOf(g, uid) ? 'V' : 'D';
}

export const finishedGames = () => state.games.filter(g => g.status === 'finished').sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));

export function duelStats(oppUid) {
  const gs = finishedGames().filter(g => !oppUid || g.players.includes(oppUid));
  const s = { V: 0, N: 0, D: 0, total: gs.length, byColor: { w: { V: 0, N: 0, D: 0 }, b: { V: 0, N: 0, D: 0 } }, byTc: {}, last: [], streak: null, best: 0, games: gs };
  for (const g of gs) {
    const r = resultFor(g); s[r]++;
    s.byColor[colorOf(g)][r]++;
    const k = g.tc.kind; s.byTc[k] = s.byTc[k] || { V: 0, N: 0, D: 0 }; s.byTc[k][r]++;
  }
  s.last = gs.slice(0, 10).map(g => resultFor(g));
  if (gs.length) {
    const first = resultFor(gs[0]); let n = 0;
    for (const g of gs) { if (resultFor(g) === first) n++; else break; }
    s.streak = { r: first, n };
  }
  let cur = 0;
  for (const g of [...gs].reverse()) { if (resultFor(g) === 'V') { cur++; s.best = Math.max(s.best, cur); } else cur = 0; }
  return s;
}

export function streakText(st) {
  if (!st) return 'Pas encore de partie';
  const w = { V: ['victoire', 'victoires'], N: ['nulle', 'nulles'], D: ['défaite', 'défaites'] }[st.r];
  return `${st.n} ${st.n > 1 ? w[1] : w[0]}${st.r === 'V' && st.n >= 3 ? ' 🔥' : ''}`;
}
