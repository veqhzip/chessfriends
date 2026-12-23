import { Chess } from '../lib/chess.js';
import { backend } from '../backend/index.js';
import { state, TIME_CONTROLS, nameOf } from '../state.js';

const now = () => backend.now();
export const gamePath = id => `games/${id}`;

// ---------- Modes Fun ----------
export const FUN_MODES = [
  { id: 'hidden-queen', name: 'Dame cachée', icon: '👑', desc: 'Chacun choisit en secret un pion qui est en fait une dame. Il joue comme un pion, et tu peux le révéler à tout moment en le jouant comme une dame.' },
  { id: 'chess960', name: 'Échecs 960', icon: '🔀', desc: 'Les pièces de la dernière rangée sont mélangées au hasard (pareil pour les deux camps). Fini la théorie ! Pour roquer, pose ton roi sur ta tour.' },
  { id: 'three-check', name: '3 échecs', icon: '➕', desc: 'Le premier qui met 3 fois le roi adverse en échec gagne. Le mat gagne aussi.' },
  { id: 'koth', name: 'Roi de la colline', icon: '⛰️', desc: 'Amène ton roi sur une des 4 cases du centre (d4, e4, d5, e5) pour gagner. Le mat gagne aussi.' },
  { id: 'fog', name: 'Brouillard de guerre', icon: '🌫️', desc: 'Tu ne vois que les cases que tes pièces contrôlent ou où elles peuvent aller. Le reste de l\'échiquier est caché.' },
];
export const HILL = ['d4', 'e4', 'd5', 'e5'];

// Nombre d'échecs donnés par chaque camp (mode 3 échecs).
export function checksGiven(moves) {
  const n = { w: 0, b: 0 };
  (moves || []).forEach((m, i) => { const t = moveText(m); if (t.includes('+') || t.includes('#')) n[i % 2 === 0 ? 'w' : 'b']++; });
  return n;
}
// Victoires propres aux modes Fun (en plus du mat).
function modeWin(g, moves, c, color) {
  if (g.mode === 'three-check' && checksGiven(moves)[color] >= 3) return { winner: color, reason: '3 échecs' };
  if (g.mode === 'koth') { const k = kingSq(c, color); if (HILL.includes(k)) return { winner: color, reason: 'roi au centre' }; }
  return null;
}

// Position de départ des échecs 960 (fous de couleurs opposées, roi entre les tours).
export function random960() {
  const r = Array(8).fill(null); const free = () => r.map((x, i) => (x ? -1 : i)).filter(i => i >= 0);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  r[pick([0, 2, 4, 6])] = 'b'; r[pick([1, 3, 5, 7])] = 'b';
  r[pick(free())] = 'q'; r[pick(free())] = 'n'; r[pick(free())] = 'n';
  const [a, b, c] = free(); r[a] = 'r'; r[b] = 'k'; r[c] = 'r';
  const back = r.join('');
  return `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w - - 0 1`;
}
export const FUN_BY_ID = Object.fromEntries(FUN_MODES.map(m => [m.id, m]));
export const isFun = g => !!g?.mode;

// Coups spéciaux stockés dans g.moves : « R:e2e5|Qe5 » (dame cachée révélée), « K:e2e8|Qxe8 » (roi capturé).
export const moveText = m => (m.includes('|') ? m.split('|')[1] : m);
const other = col => (col === 'w' ? 'b' : 'w');
function revealOn(c, sq, col) { c.remove(sq); c.put({ type: 'q', color: col }, sq); }
function kingSq(c, col) { for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === col) return p.square; return null; }

// Rejoue la partie et suit les pions dame cachée (hq = case actuelle, null si révélée, promue ou prise).
export function replayGame(moves, hqStart = null, startFen = null) {
  const c = startFen ? new Chess(startFen) : new Chess(); const hq = { w: hqStart?.w || null, b: hqStart?.b || null }; const events = []; let last = null;
  // Échecs 960 : on suit nous-mêmes les droits de roque (chess.js ne gère pas le roque 960).
  const homes = startFen ? home960(startFen) : null;
  const rights = homes ? { w: { k: !!homes.w.k, q: !!homes.w.q }, b: { k: !!homes.b.k, q: !!homes.b.q } } : null;
  (moves || []).forEach((m, i) => {
    const col = c.turn();
    if (m.startsWith('K:')) { last = [m.slice(2, 4), m.slice(4, 6)]; events.push({ ply: i, type: 'king', color: col, sq: m.slice(2, 4) }); return; }
    if (m.startsWith('C:')) {
      const cm = castleMoves(c, col, rights, homes, true).find(x => x.side === m[2]);
      if (cm) { doCastle(c, col, cm); last = [cm.kingFrom, cm.kingTo]; }
      if (rights) rights[col] = { k: false, q: false };
      return;
    }
    let mv;
    if (m.startsWith('R:')) {
      const from = m.slice(2, 4), to = m.slice(4, 6);
      revealOn(c, from, col); mv = c.move({ from, to }); hq[col] = null;
      events.push({ ply: i, type: 'reveal', color: col, sq: from, to });
    } else {
      mv = c.move(m);
      if (hq[col] && hq[col] === mv.from) hq[col] = mv.promotion ? null : mv.to;
    }
    last = [mv.from, mv.to];
    const opp = other(col);
    if (rights) {
      if (mv.piece === 'k') rights[col] = { k: false, q: false };
      if (mv.from === homes[col].k) rights[col].k = false;
      if (mv.from === homes[col].q) rights[col].q = false;
      if (mv.to === homes[opp].k) rights[opp].k = false;
      if (mv.to === homes[opp].q) rights[opp].q = false;
    }
    const capSq = mv.flags.includes('e') ? mv.to[0] + mv.from[1] : mv.to;
    if (mv.captured && hq[opp] === capSq) { hq[opp] = null; events.push({ ply: i, type: 'captured', color: opp, sq: capSq }); }
  });
  return { c, hq, events, last, rights, homes };
}

// ---------- Roque des échecs 960 ----------
const FILES8 = 'abcdefgh';
// Cases de départ du roi et des tours (côté roi « k » et côté dame « q ») pour chaque camp.
export function home960(fen) {
  const rows = fen.split(' ')[0].split('/');
  const parse = (row, rank, col) => {
    let f = 0; const out = { king: null, k: null, q: null }; const rooks = [];
    for (const ch of row) { if (/\d/.test(ch)) { f += +ch; continue; } const sq = FILES8[f] + rank;
      if (ch.toLowerCase() === 'k' && (ch === 'K') === (col === 'w')) out.king = sq;
      if (ch.toLowerCase() === 'r' && (ch === 'R') === (col === 'w')) rooks.push(sq); f++; }
    for (const r of rooks) { if (!out.king) continue; if (r[0] > out.king[0]) out.k = r; else out.q = r; }
    return out;
  };
  return { w: parse(rows[7], 1, 'w'), b: parse(rows[0], 8, 'b') };
}
// Roques possibles pour le camp au trait.
export function castleMoves(c, col, rights, homes, skipChecks = false) {
  if (!rights || !homes) return [];
  const out = []; const r = col === 'w' ? 1 : 8; const opp = other(col);
  for (const side of ['k', 'q']) {
    if (!rights[col][side]) continue;
    const kingFrom = homes[col].king, rookFrom = homes[col][side];
    const kp = c.get(kingFrom), rp = c.get(rookFrom);
    if (!kp || kp.type !== 'k' || kp.color !== col || !rp || rp.type !== 'r' || rp.color !== col) continue;
    const kingTo = (side === 'k' ? 'g' : 'c') + r, rookTo = (side === 'k' ? 'f' : 'd') + r;
    const files = [kingFrom, kingTo, rookFrom, rookTo].map(q => FILES8.indexOf(q[0]));
    let ok = true;
    for (let f = Math.min(...files); f <= Math.max(...files); f++) { const q = FILES8[f] + r; if (q !== kingFrom && q !== rookFrom && c.get(q)) ok = false; }
    if (ok && !skipChecks) {
      if (c.inCheck()) ok = false;
      const a = FILES8.indexOf(kingFrom[0]), b = FILES8.indexOf(kingTo[0]);
      for (let f = Math.min(a, b); f <= Math.max(a, b); f++) if (c.isAttacked(FILES8[f] + r, opp)) ok = false;
    }
    if (ok) out.push({ side, kingFrom, rookFrom, kingTo, rookTo, san: side === 'k' ? 'O-O' : 'O-O-O' });
  }
  return out;
}
function doCastle(c, col, cm) {
  c.remove(cm.kingFrom); c.remove(cm.rookFrom);
  c.put({ type: 'k', color: col }, cm.kingTo); c.put({ type: 'r', color: col }, cm.rookTo);
  const f = c.fen().split(' ');
  f[1] = other(col); f[2] = '-'; f[3] = '-'; f[4] = String(+f[4] + 1); if (col === 'b') f[5] = String(+f[5] + 1);
  c.load(f.join(' '));
}

// Coups possibles de la dame cachée (hors coups normaux de pion), dont la capture du roi.
export function revealMoves(c, sq, col) {
  if (!sq) return [];
  const p = c.get(sq); if (!p || p.type !== 'p' || p.color !== col) return [];
  const pawnTos = new Set(c.moves({ square: sq, verbose: true }).map(m => m.to));
  const c2 = new Chess(c.fen()); revealOn(c2, sq, col);
  const k = kingSq(c2, other(col));
  const out = c2.moves({ square: sq, verbose: true }).filter(m => !pawnTos.has(m.to) && m.to !== k).map(m => ({ from: sq, to: m.to, san: m.san }));
  if (k && c2.attackers(k, col).includes(sq)) out.push({ from: sq, to: k, san: `Qx${k}`, king: true });
  return out;
}

export function chessFromMoves(moves, startFen = null) {
  if ((moves || []).some(m => m.includes(':'))) return replayGame(moves, null, startFen).c;
  const c = startFen ? new Chess(startFen) : new Chess();
  for (const m of moves || []) c.move(m);
  return c;
}

export async function createGame(oppUid, tcId, { rematchOf = null, whiteUid = null, mode = null, inc = 0 } = {}) {
  const me = state.user.uid;
  const tc = TIME_CONTROLS.find(t => t.id === tcId) || TIME_CONTROLS[1];
  const white = whiteUid || (Math.random() < 0.5 ? me : oppUid);
  const black = white === me ? oppUid : me;
  const game = {
    players: [me, oppUid], white, black, createdBy: me,
    names: { [me]: state.profile.pseudo, [oppUid]: nameOf(oppUid) },
    emojis: { [me]: state.profile.emoji || '😎' },
    status: 'invited', tc: { id: tc.id, label: tc.label + (tc.base && inc && !tc.perMove ? ` + ${inc / 1000} s` : ''), kind: tc.kind, base: tc.base, inc: tc.base && !tc.perMove ? inc : 0, perMove: !!tc.perMove },
    moves: [], fen: new Chess().fen(), clocks: { w: tc.base, b: tc.base }, turnStart: null,
    pause: null, resumeAt: null, drawOffer: null, undoReq: null, result: null,
    createdAt: now(), startedAt: null, finishedAt: null, lastMoveAt: null, analysis: null, rematchOf, rematchId: null,
  };
  if (mode) {
    game.mode = mode;
    if (mode === 'hidden-queen') game.hq = { w: null, b: null };
    if (mode === 'chess960') { game.startFen = random960(); game.fen = game.startFen; }
  }
  return backend.add('games', game);
}

export async function acceptGame(g) {
  await backend.update(gamePath(g.id), {
    status: 'active', startedAt: now(), turnStart: g.mode === 'hidden-queen' ? null : now(),
    [`names.${state.user.uid}`]: state.profile.pseudo, [`emojis.${state.user.uid}`]: state.profile.emoji || '😎',
  });
}
export const declineGame = g => backend.update(gamePath(g.id), { status: 'declined', finishedAt: now() });

export const colorOf = (g, uid = state.user.uid) => (g.white === uid ? 'w' : g.black === uid ? 'b' : null);
export const opponentOf = (g, uid = state.user.uid) => g.players.find(p => p !== uid);
export const turnOf = g => (g.moves.length % 2 === 0 ? 'w' : 'b');
export const needsPick = g => g.mode === 'hidden-queen' && g.status === 'active' && !(g.hq?.w && g.hq?.b);
export const isMyTurn = g => g.status === 'active' && !g.pause && !needsPick(g) && turnOf(g) === colorOf(g);

// Choix secret du pion dame cachée. La pendule démarre quand les deux ont choisi.
export async function pickHidden(g, sq) {
  const col = colorOf(g); if (!col || g.hq?.[col]) return;
  const patch = { [`hq.${col}`]: sq };
  if (g.hq?.[other(col)]) patch.turnStart = now();
  await backend.update(gamePath(g.id), patch);
}

// Temps restant d'une couleur à l'instant t.
export function remaining(g, color, t = now()) {
  if (!g.tc.base) return null;
  let r = g.clocks[color];
  if (g.status === 'active' && !g.pause && !needsPick(g) && turnOf(g) === color && g.turnStart) r -= Math.max(0, t - g.turnStart);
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

// Fin de partie en mode Dame cachée : le joueur au trait peut encore avoir des coups de dame cachée.
function funEnd(c, hq) {
  const col = c.turn();
  const has = c.moves().length > 0 || revealMoves(c, hq[col], col).length > 0;
  if (!has) return c.inCheck() ? { winner: other(col), reason: 'mat' } : { winner: 'draw', reason: 'pat' };
  if (c.isInsufficientMaterial() && !hq.w && !hq.b) return { winner: 'draw', reason: 'matériel insuffisant' };
  if (c.isThreefoldRepetition()) return { winner: 'draw', reason: 'répétition' };
  if (c.isDraw() && !c.isInsufficientMaterial()) return { winner: 'draw', reason: 'règle des 50 coups' };
  return null;
}

// Calcule le coup (normal ou dame cachée) sans l'envoyer. Renvoie { token, san, c, end } ou null.
export function prepareMove(g, from, to, promotion = 'q') {
  const rep = g.mode ? replayGame(g.moves, g.hq, g.startFen) : { c: chessFromMoves(g.moves, g.startFen), hq: {} };
  const c = rep.c; const col = c.turn();
  if (g.mode === 'chess960' || g.startFen) {
    const rp = g.mode ? rep : replayGame(g.moves, null, g.startFen);
    const normal = (() => { try { return new Chess(c.fen()).moves({ square: from, verbose: true }).some(m => m.to === to); } catch { return false; } })();
    const cm = castleMoves(c, col, rp.rights, rp.homes).find(x => from === x.kingFrom && (to === x.rookFrom || (to === x.kingTo && !normal)));
    if (cm) { doCastle(c, col, cm); const san = cm.san + (c.inCheck() ? '+' : ''); return { token: `C:${cm.side}|${san}`, san, c, color: col }; }
  }
  try { const mv = c.move({ from, to, promotion }); return { token: mv.san, san: mv.san, c, color: col }; } catch {}
  if (g.mode !== 'hidden-queen' || from !== rep.hq[col]) return null;
  const rm = revealMoves(c, from, col).find(m => m.to === to); if (!rm) return null;
  if (rm.king) return { token: `K:${from}${to}|${rm.san}`, san: rm.san, c, color: col, king: true };
  revealOn(c, from, col); c.move({ from, to });
  return { token: `R:${from}${to}|${rm.san}`, san: rm.san, c, color: col, reveal: true };
}

export async function makeMove(g, from, to, promotion = 'q') {
  const pm = prepareMove(g, from, to, promotion); if (!pm) return null;
  const { c, color } = pm;
  const t = now();
  const moves = [...g.moves, pm.token];
  const patch = { moves, fen: c.fen(), lastMoveAt: t, drawOffer: null, undoReq: null };
  if (g.tc.base) {
    const left = remaining(g, color, t);
    if (left <= 0) { await finish(g, { winner: color === 'w' ? 'b' : 'w', reason: 'temps écoulé' }); return null; }
    patch[`clocks.${color}`] = g.tc.perMove ? g.tc.base : left + (g.tc.inc || 0); // partie longue : le temps repart à chaque coup ; sinon ajout par coup
  }
  patch.turnStart = t;
  let end = pm.king ? { winner: color, reason: 'roi capturé' } : g.mode === 'hidden-queen' ? funEnd(c, replayGame(moves, g.hq, g.startFen).hq) : endInfo(c);
  if (!end) end = modeWin(g, moves, c, color);
  if (end) Object.assign(patch, { status: 'finished', result: end, finishedAt: t, turnStart: null });
  // Écriture vérifiée sur le serveur (transaction) : le coup est soit bien enregistré, soit refusé — jamais « perdu ».
  let already = false;
  const res = await backend.transact(gamePath(g.id), doc => {
    const dm = (doc && doc.moves) || [];
    if (dm.length === moves.length && dm[dm.length - 1] === pm.token) { already = true; return null; } // déjà envoyé (réponse perdue)
    if (!doc || doc.status !== 'active' || doc.pause || dm.length !== g.moves.length) return null;
    return patch;
  });
  return res || already ? pm : null;
}

export async function finish(g, result) {
  if (g.status === 'finished') return;
  const patch = { status: 'finished', result, finishedAt: now(), turnStart: null, pause: null, drawOffer: null, undoReq: null };
  // On fige les pendules au moment de la fin.
  if (g.tc.base && g.status === 'active' && !g.pause) { const tc = turnOf(g); patch[`clocks.${tc}`] = Math.max(0, remaining(g, tc)); }
  await backend.update(gamePath(g.id), patch);
}

// Victoire au temps vérifiée sur le serveur : on ne la déclare que si l'adversaire n'a vraiment pas joué.
// Renvoie true si la partie a été terminée, sinon la version serveur de la partie (ou null).
export async function safeClaimTimeout(g, color) {
  let fresh = null;
  const patch = await backend.transact(gamePath(g.id), doc => {
    fresh = doc;
    if (!doc || doc.status !== 'active' || doc.pause || (doc.moves || []).length !== g.moves.length || turnOf(doc) !== color) return null;
    if (doc.resumeAt && now() < doc.resumeAt) return null;
    const left = remaining(doc, color);
    if (left == null || left > 0) return null;
    return { status: 'finished', result: { winner: color === 'w' ? 'b' : 'w', reason: 'temps écoulé' }, finishedAt: now(), turnStart: null, pause: null, drawOffer: null, undoReq: null, [`clocks.${color}`]: 0 };
  }).catch(e => { console.warn('Vérification du temps impossible', e); return null; });
  return patch ? true : (fresh ? { ...fresh, id: g.id } : null);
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
  const patch = { moves, fen: chessFromMoves(moves, g.startFen).fen(), undoReq: null, drawOffer: null, turnStart: now() };
  // On garde les temps restants tels quels, on fige seulement le temps du joueur qui jouait.
  if (g.tc.base) { const tc = turnOf(g); patch[`clocks.${tc}`] = remaining(g, tc); }
  await backend.update(gamePath(g.id), patch);
}

export async function pauseGame(g) {
  if (g.status !== 'active' || g.pause) return;
  await backend.transact(gamePath(g.id), doc => {
    if (!doc || doc.status !== 'active' || doc.pause) return null;
    const patch = { pause: { by: state.user.uid, at: now(), ready: {} }, resumeAt: null };
    if (doc.tc.base) { const tc = turnOf(doc); patch[`clocks.${tc}`] = remaining(doc, tc); }
    return patch;
  });
}

export const RESUME_DELAY = 10000; // compte à rebours de 10 s à la reprise

// Transaction : les deux « Prêt » sont lus et écrits sur le serveur, la pause ne peut plus rester bloquée d'un côté.
export async function setReady(g) {
  if (!g.pause) return;
  await backend.transact(gamePath(g.id), doc => {
    if (!doc || !doc.pause) return null;
    const ready = { ...(doc.pause.ready || {}), [state.user.uid]: true };
    if (doc.players.every(p => ready[p])) { const at = now() + RESUME_DELAY; return { pause: null, resumeAt: at, turnStart: at }; }
    return { 'pause.ready': ready };
  });
}

export async function rematch(g) {
  if (g.rematchId) return g.rematchId;
  const opp = opponentOf(g);
  const id = await createGame(opp, g.tc.id, { rematchOf: g.id, whiteUid: g.black, mode: g.mode || null, inc: g.tc.inc || 0 });
  await backend.update(gamePath(g.id), { rematchId: id });
  return id;
}

// Résultat d'une partie terminée pour un joueur : 'V' | 'N' | 'D'.
export function resultFor(g, uid = state.user.uid) {
  if (!g.result) return null;
  if (g.result.winner === 'draw') return 'N';
  return g.result.winner === colorOf(g, uid) ? 'V' : 'D';
}

export const finishedGames = (fun = false) => state.games.filter(g => g.status === 'finished' && isFun(g) === fun && !g.bot).sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));

export function duelStats(oppUid, fun = false) {
  const gs = finishedGames(fun).filter(g => !oppUid || g.players.includes(oppUid));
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
