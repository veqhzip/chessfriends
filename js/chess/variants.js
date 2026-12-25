// Moteur de règles des variantes Fun (indépendant de chess.js, qui n'accepte que les échecs classiques).
// Modes : atomic, antichess, racing, horde, marseillais, trap, mystery.

export const VARIANT_IDS = ['atomic', 'antichess', 'racing', 'horde', 'marseillais', 'trap', 'mystery'];
export const isVariant = mode => VARIANT_IDS.includes(mode);

const FILES = 'abcdefgh';
export const sqName = i => FILES[i & 7] + ((i >> 3) + 1);
export const sqIdx = s => FILES.indexOf(s[0]) + (+s[1] - 1) * 8;
const other = c => (c === 'w' ? 'b' : 'w');
const fileOf = i => i & 7, rankOf = i => i >> 3; // rang 0 = 1re rangée

const START = {
  standard: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  horde: 'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1',
  racing: '8/8/8/8/8/8/krbnNBRK/qrbnNBRQ w - - 0 1',
  antichess: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1',
};

// Pièces mystères : roi + 7 pièces tirées au hasard (au plus 2 dames, 3 tours/fous/cavaliers), même rangée pour les deux camps, sans roque.
export function randomMystery() {
  const pool = () => { const r = Math.random(); return r < .1 ? 'q' : r < .35 ? 'r' : r < .67 ? 'b' : 'n'; };
  for (;;) {
    const row = []; for (let i = 0; i < 7; i++) row.push(pool());
    const n = t => row.filter(x => x === t).length;
    if (n('q') > 2 || n('r') > 3 || n('b') > 3 || n('n') > 3) continue; // pas trop déséquilibré
    row.splice(Math.floor(Math.random() * 8), 0, 'k');
    const back = row.join('');
    return `${back}/pppppppp/8/8/8/8/PPPPPPPP/${back.toUpperCase()} w - - 0 1`;
  }
}
export function startFenFor(mode) {
  if (mode === 'horde') return START.horde;
  if (mode === 'racing') return START.racing;
  if (mode === 'antichess') return START.antichess;
  if (mode === 'mystery') return randomMystery();
  return START.standard;
}

// ---------- Position ----------
export function parseFen(fen) {
  const [pl, turn, cas, ep, half] = fen.split(' ');
  const b = Array(64).fill(null);
  pl.split('/').forEach((row, ri) => {
    let f = 0; const r = 7 - ri;
    for (const ch of row) { if (/\d/.test(ch)) { f += +ch; continue; } b[r * 8 + f] = { t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? 'w' : 'b' }; f++; }
  });
  return {
    b, turn: turn || 'w', sub: 0, first: true,
    castle: { w: { k: cas.includes('K'), q: cas.includes('Q') }, b: { k: cas.includes('k'), q: cas.includes('q') } },
    ep: ep && ep !== '-' ? { sq: sqIdx(ep), by: other(turn) } : null,
    half: +half || 0, trap: { w: null, b: null },
  };
}
export function toFen(p) {
  let s = '';
  for (let r = 7; r >= 0; r--) {
    let e = 0;
    for (let f = 0; f < 8; f++) { const x = p.b[r * 8 + f]; if (!x) { e++; continue; } if (e) { s += e; e = 0; } s += x.c === 'w' ? x.t.toUpperCase() : x.t; }
    if (e) s += e; if (r) s += '/';
  }
  const cas = (p.castle.w.k ? 'K' : '') + (p.castle.w.q ? 'Q' : '') + (p.castle.b.k ? 'k' : '') + (p.castle.b.q ? 'q' : '') || '-';
  return `${s} ${p.turn} ${cas} ${p.ep && p.ep.by !== p.turn ? sqName(p.ep.sq) : '-'} ${p.half} 1`;
}
const clone = p => ({ ...p, b: p.b.slice(), castle: { w: { ...p.castle.w }, b: { ...p.castle.b } }, trap: { ...p.trap }, ep: p.ep ? { ...p.ep } : null });
const kingOf = (p, c) => p.b.findIndex(x => x && x.t === 'k' && x.c === c);
const hasCastling = mode => ['atomic', 'marseillais', 'trap', 'horde'].includes(mode);

// ---------- Attaques ----------
const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);

export function attacked(p, sq, by) {
  const f = fileOf(sq), r = rankOf(sq);
  const pd = by === 'w' ? -1 : 1; // un pion blanc attaque vers le haut : il est une rangée en dessous
  for (const df of [-1, 1]) { const i = at(f + df, r + pd); if (i >= 0 && p.b[i] && p.b[i].c === by && p.b[i].t === 'p') return true; }
  for (const [a, c] of KN) { const i = at(f + a, r + c); if (i >= 0 && p.b[i] && p.b[i].c === by && p.b[i].t === 'n') return true; }
  for (const [a, c] of KG) { const i = at(f + a, r + c); if (i >= 0 && p.b[i] && p.b[i].c === by && p.b[i].t === 'k') return true; }
  for (const [dirs, types] of [[DIAG, 'bq'], [ORTH, 'rq']]) for (const [a, c] of dirs) {
    for (let k = 1; k < 8; k++) { const i = at(f + a * k, r + c * k); if (i < 0) break; const x = p.b[i]; if (!x) continue; if (x.c === by && types.includes(x.t)) return true; break; }
  }
  return false;
}
const adjacent = (a, b) => a >= 0 && b >= 0 && Math.abs(fileOf(a) - fileOf(b)) <= 1 && Math.abs(rankOf(a) - rankOf(b)) <= 1;

export function inCheck(p, c, mode) {
  if (mode === 'antichess') return false;
  const k = kingOf(p, c); if (k < 0) return false;
  if (mode === 'atomic' && adjacent(k, kingOf(p, other(c)))) return false; // rois collés : pas d'échec en atomique
  return attacked(p, k, other(c));
}

// ---------- Coups ----------
function pseudo(p, mode) {
  const c = p.turn, out = [], dir = c === 'w' ? 1 : -1;
  const lastRank = c === 'w' ? 7 : 0;
  const promos = mode === 'antichess' ? ['q', 'r', 'b', 'n', 'k'] : ['q', 'r', 'b', 'n'];
  const add = (from, to, extra = {}) => out.push({ from, to, ...extra });
  for (let i = 0; i < 64; i++) {
    const x = p.b[i]; if (!x || x.c !== c) continue;
    const f = fileOf(i), r = rankOf(i);
    if (x.t === 'p') {
      const one = at(f, r + dir);
      const pushP = (to, extra) => { if (rankOf(to) === lastRank) promos.forEach(pr => add(i, to, { ...extra, promo: pr })); else add(i, to, extra); };
      if (one >= 0 && !p.b[one]) {
        pushP(one, {});
        const startRank = c === 'w' ? 1 : 6;
        const canDouble = r === startRank || (mode === 'horde' && c === 'w' && r === 0);
        const two = at(f, r + 2 * dir);
        if (canDouble && two >= 0 && !p.b[two]) add(i, two, { double: true });
      }
      for (const df of [-1, 1]) {
        const t = at(f + df, r + dir); if (t < 0) continue;
        if (p.b[t] && p.b[t].c !== c) pushP(t, { cap: true });
        else if (!p.b[t] && p.ep && p.ep.by !== c && p.ep.sq === t) add(i, t, { cap: true, ep: true });
      }
      continue;
    }
    const step = (dirs, slide) => {
      for (const [a, b] of dirs) for (let k = 1; k < 8; k++) {
        const t = at(f + a * k, r + b * k); if (t < 0) break;
        const y = p.b[t];
        if (!y) add(i, t); else { if (y.c !== c) add(i, t, { cap: true }); break; }
        if (!slide) break;
      }
    };
    if (x.t === 'n') step(KN, false);
    if (x.t === 'b') step(DIAG, true);
    if (x.t === 'r') step(ORTH, true);
    if (x.t === 'q') step([...DIAG, ...ORTH], true);
    if (x.t === 'k') {
      step(KG, false);
      if (hasCastling(mode) && !inCheck(p, c, mode)) {
        const home = c === 'w' ? 0 : 56;
        if (i === home + 4) {
          const rk = p.b[home + 7], rq = p.b[home];
          if (p.castle[c].k && rk && rk.t === 'r' && rk.c === c && !p.b[home + 5] && !p.b[home + 6] && !attacked(p, home + 5, other(c))) add(i, home + 6, { castle: 'k' });
          if (p.castle[c].q && rq && rq.t === 'r' && rq.c === c && !p.b[home + 1] && !p.b[home + 2] && !p.b[home + 3] && !attacked(p, home + 3, other(c))) add(i, home + 2, { castle: 'q' });
        }
      }
    }
  }
  // Atomique : le roi ne peut pas prendre (il exploserait).
  return mode === 'atomic' ? out.filter(m => !(m.cap && p.b[m.from].t === 'k')) : out;
}

// Applique un coup (sans vérifier sa légalité). opts.probe : simple test de légalité (le piège est ignoré pour ne pas le révéler).
export function apply(p, m, mode, opts = {}) {
  const n = clone(p); const c = p.turn; const piece = n.b[m.from]; const events = [];
  let captured = m.cap ? (m.ep ? n.b[m.to + (c === 'w' ? -8 : 8)] : n.b[m.to]) : null;
  if (m.ep) n.b[m.to + (c === 'w' ? -8 : 8)] = null;
  n.b[m.to] = m.promo ? { t: m.promo, c } : piece; n.b[m.from] = null;
  if (m.castle) { const home = c === 'w' ? 0 : 56; if (m.castle === 'k') { n.b[home + 5] = n.b[home + 7]; n.b[home + 7] = null; } else { n.b[home + 3] = n.b[home]; n.b[home] = null; } }
  // Suivi de la pièce piégée.
  if (n.trap[c] === m.from) n.trap[c] = m.to;
  const capSq = m.ep ? m.to + (c === 'w' ? -8 : 8) : m.to;
  if (captured && mode === 'atomic') {
    n.b[m.to] = null; events.push({ type: 'boom', sq: sqName(m.to) });
    const f = fileOf(m.to), r = rankOf(m.to);
    for (const [a, b] of KG) { const i = at(f + a, r + b); if (i >= 0 && n.b[i] && n.b[i].t !== 'p') n.b[i] = null; }
  }
  // 'hid' : piège adverse inconnu de ce téléphone ; opts.boom = le propriétaire a confirmé que c'était la pièce piégée.
  if (captured && mode === 'trap' && (n.trap[other(c)] === capSq || (n.trap[other(c)] === 'hid' && opts.boom))) {
    n.trap[other(c)] = null;
    if (!opts.probe && piece.t !== 'k') { n.b[m.to] = null; if (n.trap[c] === m.to) n.trap[c] = null; events.push({ type: 'trap', sq: sqName(m.to), color: c }); }
    else events.push({ type: 'trap-safe', sq: sqName(m.to), color: c });
  }
  // Droits de roque : on les perd si le roi ou la tour quitte (ou perd) sa case.
  for (const col of ['w', 'b']) {
    const home = col === 'w' ? 0 : 56; const k = n.b[home + 4];
    if (!k || k.t !== 'k' || k.c !== col) n.castle[col] = { k: false, q: false };
    const rk = n.b[home + 7], rq = n.b[home];
    if (!rk || rk.t !== 'r' || rk.c !== col) n.castle[col].k = false;
    if (!rq || rq.t !== 'r' || rq.c !== col) n.castle[col].q = false;
  }
  if (piece.t === 'k') n.castle[c] = { k: false, q: false };
  if (m.from === (c === 'w' ? 7 : 63)) n.castle[c].k = false;
  if (m.from === (c === 'w' ? 0 : 56)) n.castle[c].q = false;
  // Prise en passant : valable pour le prochain coup de l'adversaire.
  if (m.double) n.ep = { sq: (m.from + m.to) / 2, by: c };
  else if (n.ep && n.ep.by !== c) n.ep = null;
  n.half = piece.t === 'p' || captured ? 0 : p.half + 1;
  n.events = events;
  // Changement de tour (Double coup : 2 coups par tour, sauf le tout premier coup des blancs ; un échec termine le tour).
  if (mode === 'marseillais' && !p.first && p.sub === 0 && !inCheck(n, other(c), mode)) { n.sub = 1; n.turn = c; }
  else { n.sub = 0; n.turn = other(c); }
  n.first = false;
  // Double coup : si le 2e coup est impossible, le tour passe directement.
  if (n.sub === 1 && !opts.probe && !legalMoves(n, mode).length) { n.sub = 0; n.turn = other(c); }
  return n;
}

function isLegal(p, m, mode) {
  if (mode === 'antichess') return true;
  const c = p.turn, o = other(c);
  const n = apply(p, m, mode, { probe: true });
  if (mode === 'atomic') {
    if (kingOf(n, c) < 0) return false; // on ne peut pas faire sauter son propre roi
    if (kingOf(n, o) < 0) return true; // le roi adverse saute : coup gagnant
  }
  const k = kingOf(n, c);
  if (k >= 0) {
    if (mode === 'atomic') { if (!adjacent(k, kingOf(n, o)) && attacked(n, k, o)) return false; }
    else if (attacked(n, k, o)) return false;
  }
  if (mode === 'racing' && inCheck(n, o, mode)) return false; // course de rois : interdit de mettre en échec
  return true;
}

export function legalMoves(p, mode) {
  let ms = pseudo(p, mode).filter(m => isLegal(p, m, mode));
  if (mode === 'racing') ms = ms.filter(m => !m.cap || p.b[m.to].t !== 'k');
  if (mode === 'antichess' && ms.some(m => m.cap)) ms = ms.filter(m => m.cap); // prise obligatoire
  return ms;
}

// Notation (style SAN).
export function sanOf(p, m, mode, after) {
  const x = p.b[m.from]; let s;
  if (m.castle) s = m.castle === 'k' ? 'O-O' : 'O-O-O';
  else {
    const L = x.t === 'p' ? '' : x.t.toUpperCase();
    let dis = '';
    if (x.t === 'p') { if (m.cap) dis = FILES[fileOf(m.from)]; }
    else {
      const twins = legalMoves(p, mode).filter(o => o.to === m.to && o.from !== m.from && p.b[o.from].t === x.t);
      if (twins.length) dis = twins.some(o => fileOf(o.from) === fileOf(m.from)) ? (twins.some(o => rankOf(o.from) === rankOf(m.from)) ? sqName(m.from) : String(rankOf(m.from) + 1)) : FILES[fileOf(m.from)];
    }
    s = L + dis + (m.cap ? 'x' : '') + sqName(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
  }
  const o = other(p.turn);
  if (after && kingOf(after, o) >= 0 && inCheck(after, o, mode)) s += '+';
  return s;
}

// Jeton stocké dans g.moves : « e2e4|e4 » (+ lettre de promotion : « e7e8q|e8=Q »).
export const tokenOf = (m, san) => `${sqName(m.from)}${sqName(m.to)}${m.promo || ''}|${san}`;
const parseToken = t => { const u = t.split('|')[0]; return { from: sqIdx(u.slice(0, 2)), to: sqIdx(u.slice(2, 4)), promo: u[4] || null }; };
const posKey = p => toFen(p).split(' ').slice(0, 4).join(' ') + p.sub;

// Rejoue une partie : position actuelle, couleur de chaque coup, dernier coup, événements, répétitions.
const trapIdx = t => (!t ? null : t === '?' ? 'hid' : sqIdx(t));
export function vReplay(mode, startFen, moves, trap = null, booms = null) {
  let p = parseFen(startFen); if (trap) p.trap = { w: trapIdx(trap.w), b: trapIdx(trap.b) };
  const colors = [], events = [], keys = { [posKey(p)]: 1 }; let last = null, rep = false;
  for (let i = 0; i < (moves || []).length; i++) {
    const tk = parseToken(moves[i]);
    const m = legalMoves(p, mode).find(x => x.from === tk.from && x.to === tk.to && (x.promo || null) === (tk.promo || null));
    if (!m) break; // coup impossible (ne devrait pas arriver)
    colors.push(p.turn);
    const king = p.b[m.from].t === 'k';
    p = apply(p, m, mode, { boom: !!booms?.[i] });
    // Prise d'une pièce peut-être piégée : seul le téléphone du propriétaire peut le dire.
    p.unsure = mode === 'trap' && !!m.cap && !king && p.trap[p.turn] === 'hid';
    for (const e of p.events) events.push({ ...e, ply: i });
    last = [sqName(m.from), sqName(m.to)];
    const k = posKey(p); keys[k] = (keys[k] || 0) + 1; if (keys[k] >= 3) rep = true;
  }
  return { pos: p, colors, events, last, repetition: rep };
}

// Cases possibles pour un premove : tout ce que la pièce pourrait atteindre, y compris nos propres pièces (reprise).
export function premoveMoves(b, sq, mode) {
  const i0 = sqIdx(sq), x = b[i0]; if (!x) return [];
  const f = fileOf(i0), r = rankOf(i0), out = [];
  const add = (a, c, extra = {}) => { const i = at(a, c); if (i >= 0) out.push({ from: sq, to: sqName(i), ...extra }); };
  const step = (dirs, slide) => { for (const [a, c] of dirs) for (let k = 1; k <= (slide ? 7 : 1); k++) add(f + a * k, r + c * k); };
  if (x.t === 'n') step(KN, false);
  if (x.t === 'b' || x.t === 'q') step(DIAG, true);
  if (x.t === 'r' || x.t === 'q') step(ORTH, true);
  if (x.t === 'k') { step(KG, false); if (hasCastling(mode) && f === 4 && r === (x.c === 'w' ? 0 : 7)) { add(6, r); add(2, r); } }
  if (x.t === 'p') {
    const d = x.c === 'w' ? 1 : -1; const extra = r + d === (x.c === 'w' ? 7 : 0) ? { promotion: true } : {};
    for (const a of [0, -1, 1]) add(f + a, r + d, extra);
    if (r === (x.c === 'w' ? 1 : 6) || (mode === 'horde' && x.c === 'w' && r === 0)) add(f, r + 2 * d);
  }
  return out;
}

// Fin de partie pour la position (au trait : p.turn). Renvoie { winner, reason } ou null.
export function vResult(p, mode, repetition = false) {
  const c = p.turn, o = other(c);
  const count = col => p.b.filter(x => x && x.c === col).length;
  if (mode === 'antichess') {
    if (!count(c)) return { winner: c, reason: 'plus de pièces' };
    if (!legalMoves(p, mode).length) return { winner: c, reason: 'bloqué' };
    if (repetition) return { winner: 'draw', reason: 'répétition' };
    return null;
  }
  if (mode === 'horde' && !count('w')) return { winner: 'b', reason: 'horde détruite' };
  for (const col of ['w', 'b']) if (!(mode === 'horde' && col === 'w') && kingOf(p, col) < 0) return { winner: other(col), reason: mode === 'atomic' ? 'roi explosé' : 'roi capturé' };
  if (mode === 'racing') {
    const wk = kingOf(p, 'w') >= 56, bk = kingOf(p, 'b') >= 56;
    if (wk && bk) return { winner: 'draw', reason: 'arrivée ensemble' };
    if (bk) return { winner: 'b', reason: 'roi arrivé' };
    if (wk) {
      if (c === 'b' && legalMoves(p, mode).some(m => p.b[m.from].t === 'k' && m.to >= 56)) return null; // les noirs ont un dernier coup pour égaliser
      return { winner: 'w', reason: 'roi arrivé' };
    }
  }
  const ms = legalMoves(p, mode);
  if (!ms.length) {
    return inCheck(p, c, mode) ? { winner: o, reason: 'mat' } : { winner: 'draw', reason: 'pat' };
  }
  if (repetition) return { winner: 'draw', reason: 'répétition' };
  if (p.half >= 100 * (mode === 'marseillais' ? 2 : 1)) return { winner: 'draw', reason: 'règle des 50 coups' };
  const pieces = p.b.filter(Boolean);
  if (pieces.every(x => x.t === 'k')) return { winner: 'draw', reason: 'matériel insuffisant' };
  return null;
}
