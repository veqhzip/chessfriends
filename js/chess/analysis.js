// Analyse d'une partie avec Stockfish : évaluation, précision, classement des coups, coups brillants.
import { Chess } from '../lib/chess.js';
import { evaluate, newGame } from './engine.js';
import { OPENINGS, lineMoves } from './openings.js';
import { backend } from '../backend/index.js';
import { state } from '../state.js';

export const ANALYSIS_VERSION = 2;
export const DEPTH = 14;

export const CLASSES = {
  brilliant: { label: 'Coup brillant', short: 'Brillant', sym: '!!', color: '#1bb5ad' },
  best: { label: 'Meilleur coup', short: 'Meilleur', sym: '★', color: '#7bb03a' },
  excellent: { label: 'Excellent', short: 'Excellent', sym: '!', color: '#96bc4b' },
  good: { label: 'Bon coup', short: 'Bon', sym: '✓', color: '#8aa6a0' },
  book: { label: 'Théorie', short: 'Théorie', sym: '📖', color: '#a88865' },
  inaccuracy: { label: 'Imprécision', short: 'Imprécision', sym: '?!', color: '#f0b429' },
  mistake: { label: 'Erreur', short: 'Erreur', sym: '?', color: '#ff8a3d' },
  blunder: { label: 'Gaffe', short: 'Gaffe', sym: '??', color: '#e5484d' },
};
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function winPct(e) { // % de gain pour les Blancs
  if (!e) return 50;
  if (e.mate != null) return e.mate > 0 ? 100 : e.mate < 0 ? 0 : (e.matedSide === 'w' ? 0 : 100);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * e.cp)) - 1);
}
export const winFor = (e, color) => (color === 'w' ? winPct(e) : 100 - winPct(e));
// Précision façon Lichess : moyenne pondérée par la tension de la partie + moyenne harmonique (pénalise les gros ratés).
export function lichessAcc(evals, n) {
  const W = evals.map(e => winPct(e)); if (n < 1) return { w: null, b: null };
  const ws = Math.max(2, Math.min(8, Math.floor(n / 10)));
  const std = xs => { const m = xs.reduce((s, x) => s + x, 0) / xs.length; return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length); };
  const weights = []; for (let i = 0; i < n; i++) { const st = Math.max(0, Math.min(i - ws + 2, W.length - ws)); weights.push(Math.max(0.5, Math.min(12, std(W.slice(st, st + ws))))); }
  const out = {};
  for (const col of ['w', 'b']) {
    const accs = [], wts = [];
    for (let i = 0; i < n; i++) {
      if ((i % 2 === 0 ? 'w' : 'b') !== col || W[i + 1] == null) continue;
      const before = col === 'w' ? W[i] : 100 - W[i], after = col === 'w' ? W[i + 1] : 100 - W[i + 1];
      accs.push(moveAccuracy(Math.max(0, before - after))); wts.push(weights[i]);
    }
    if (!accs.length) { out[col] = null; continue; }
    const wm = accs.reduce((s, x, k) => s + x * wts[k], 0) / wts.reduce((s, x) => s + x, 0);
    const hm = accs.length / accs.reduce((s, x) => s + 1 / Math.max(x, 10), 0);
    out[col] = Math.round((wm + hm) / 2);
  }
  return out;
}
// Précision d'une analyse (recalculée façon Lichess pour les anciennes analyses).
export function accOf(a) { if (!a) return { w: null, b: null }; if (a.accMethod === 'lichess') return a.acc; return lichessAcc(a.evals || [], (a.classes || []).length); }

export const moveAccuracy = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

export function evalText(e, color = 'w') {
  if (!e) return '0.0';
  const s = color === 'w' ? 1 : -1;
  if (e.mate != null) { const m = e.mate * s; return m > 0 ? `M${m}` : m < 0 ? `-M${-m}` : '#'; }
  const v = (e.cp * s) / 100; return (v > 0 ? '+' : '') + v.toFixed(1);
}

// Nom d'ouverture le plus long qui correspond au début de la partie.
export function bookInfo(moves) {
  let bookLen = 0, name = null;
  for (const o of OPENINGS) for (const v of o.variants) {
    const line = lineMoves(v.line); let k = 0;
    while (k < line.length && k < moves.length && line[k] === moves[k]) k++;
    if (k > bookLen) { bookLen = k; name = k >= lineMoves(o.base).length ? `${o.name}${k >= line.length - 2 ? ' · ' + v.name : ''}` : null; }
  }
  const COMMON = ['e4', 'd4', 'c4', 'Nf3'], REPLY = ['e5', 'c5', 'e6', 'c6', 'd5', 'Nf6', 'd6', 'g6'];
  if (bookLen === 0 && COMMON.includes(moves[0])) bookLen = REPLY.includes(moves[1]) ? 2 : 1;
  return { bookLen, name };
}

function sacrifice(fenAfter, capturedByMove) {
  const c = new Chess(fenAfter); let best = null;
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured || VAL[m.captured] < 3) continue;
    const c2 = new Chess(fenAfter); c2.move(m);
    const recap = c2.moves({ verbose: true }).some(x => x.to === m.to);
    const gain = VAL[m.captured] - (recap ? VAL[m.piece] : 0) - capturedByMove;
    if (gain >= 2 && (!best || gain > best.gain)) best = { gain, captureSan: m.san, captureUci: m.from + m.to + (m.promotion || ''), piece: m.captured, square: m.to };
  }
  return best;
}

export function uciToSan(fen, ucis, max = 6) {
  const c = new Chess(fen); const out = [];
  for (const u of (ucis || []).slice(0, max)) {
    try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }).san); } catch { break; }
  }
  return out;
}

async function evalPos(fen, depth) {
  const c = new Chess(fen);
  if (c.isCheckmate()) return { cp: null, mate: 0, matedSide: c.turn(), best: null, pv: [] };
  if (c.isDraw() || c.isStalemate()) return { cp: 0, mate: null, best: null, pv: [] };
  const r = await evaluate(fen, depth);
  return { cp: r.cp, mate: r.mate, best: r.best, pv: (r.pv || []).slice(0, 8) };
}

export async function analyzeMoves(moves, onProgress = () => {}, startFen = null) {
  const c = startFen ? new Chess(startFen) : new Chess(); const fens = [c.fen()]; const verbose = [];
  for (const m of moves) { verbose.push(c.move(m)); fens.push(c.fen()); }
  await newGame();
  const evals = [];
  for (let i = 0; i < fens.length; i++) { evals.push(await evalPos(fens[i], DEPTH)); onProgress((i + 1) / (fens.length + 2)); }
  const { bookLen, name } = startFen ? { bookLen: 0, name: null } : bookInfo(moves);
  const classes = []; const accSum = { w: 0, b: 0 }, accN = { w: 0, b: 0 }; const brill = [];
  for (let i = 0; i < moves.length; i++) {
    const mv = verbose[i]; const col = mv.color;
    const before = winFor(evals[i], col), after = winFor(evals[i + 1], col);
    const loss = Math.max(0, before - after);
    const played = mv.from + mv.to + (mv.promotion || '');
    let cls;
    if (i < bookLen) cls = 'book';
    else if (played === evals[i].best || loss < 0.4) cls = 'best';
    else if (loss <= 2) cls = 'excellent';
    else if (loss <= 5) cls = 'good';
    else if (loss <= 10) cls = 'inaccuracy';
    else if (loss <= 20) cls = 'mistake';
    else cls = 'blunder';
    if (i >= bookLen && (played === evals[i].best || loss <= 1.5) && before < 97 && after >= 40) {
      const sac = sacrifice(fens[i + 1], mv.captured ? VAL[mv.captured] : 0);
      if (sac) {
        cls = 'brilliant';
        brill.push({ ply: i, san: mv.san, color: col, ...sac });
      }
    }
    classes.push(cls);
    accSum[col] += cls === 'book' ? 100 : moveAccuracy(loss); accN[col]++;
  }
  // Explications des coups brillants : que se passe-t-il si l'adversaire prend ?
  for (const b of brill) {
    const c2 = new Chess(fens[b.ply + 1]); c2.move(b.captureSan);
    const e = await evalPos(c2.fen(), DEPTH + 2);
    b.afterCapture = { cp: e.cp, mate: e.mate, matedSide: e.matedSide };
    b.punish = uciToSan(c2.fen(), e.pv, 5);
    const reply = evals[b.ply + 1].pv?.[0];
    b.reply = reply ? uciToSan(fens[b.ply + 1], [reply], 1)[0] || null : null;
    b.replyIsCapture = reply === b.captureUci;
    b.afterReply = { cp: evals[b.ply + 1].cp, mate: evals[b.ply + 1].mate };
  }
  onProgress(1);
  const acc = lichessAcc(evals, moves.length);
  return { v: ANALYSIS_VERSION, depth: DEPTH, evals: evals.map(e => ({ cp: e.cp, mate: e.mate, matedSide: e.matedSide || null, best: e.best, pv: e.pv.slice(0, 4) })), classes, acc, accMethod: 'lichess', brill, book: name };
}

const running = new Map();
export function analyzeGame(g, onProgress) {
  if (running.has(g.id)) { running.get(g.id).listeners.push(onProgress); return running.get(g.id).p; }
  const entry = { listeners: [onProgress] };
  entry.p = analyzeMoves(g.moves, x => entry.listeners.forEach(l => l && l(x)), g.startFen || null)
    .then(async a => { await backend.update(`games/${g.id}`, { analysis: a }); return a; })
    .finally(() => running.delete(g.id));
  running.set(g.id, entry);
  return entry.p;
}

// Analyse en arrière-plan des parties terminées (pour les stats et les coups brillants).
let bgBusy = false;
let bgRetry = null;
export function maybeAnalyzeInBackground() {
  if (bgBusy || !state.user) return;
  // Pas d'analyse de fond pendant qu'on joue (téléphone 100 % dédié à la partie) : on réessaie plus tard.
  if (/^#\/(game\/|bot\/play|puzzles\/solve|train\/)/.test(location.hash) || document.visibilityState === 'hidden') {
    if (!bgRetry) bgRetry = setTimeout(() => { bgRetry = null; maybeAnalyzeInBackground(); }, 15000);
    return;
  }
  const todo = state.games.filter(g => g.status === 'finished' && !g.mode && !g.bot && g.moves.length >= 2 && (!g.analysis || g.analysis.v !== ANALYSIS_VERSION) && !running.has(g.id))
    .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0));
  if (!todo.length) return;
  bgBusy = true;
  setTimeout(() => analyzeGame(todo[0]).catch(e => console.warn('Analyse impossible', e)).finally(() => { bgBusy = false; setTimeout(maybeAnalyzeInBackground, 500); }), 2500);
}
