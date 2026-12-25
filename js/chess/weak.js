// Bilan des faiblesses : où partent les points (ouverture, milieu, finale, manque de temps).
import { Chess } from '../lib/chess.js';
import { finishedGames, colorOf, resultFor } from './game.js';
import { winFor, ANALYSIS_VERSION } from './analysis.js';
import { myTheory } from './theory.js';

export const MIN_GAMES = 3, MAX_GAMES = 30;
const V = { N: 3, B: 3, R: 5, Q: 9 };
const cache = new Map();

// Phase de la partie avant un coup : ouverture = 10 premiers coups ; finale = il reste peu de pièces.
export function phaseOf(ply, fen) {
  let m = 0; for (const ch of fen.split(' ')[0]) m += V[ch.toUpperCase()] || 0;
  if (m <= 26) return 'end';
  return ply < 20 ? 'open' : 'mid';
}
// Pendule basse : moins de 20 s, ou moins de 10 % du temps en partie rapide.
const lowTime = (g, left) => left != null && g.tc?.base && !g.tc.perMove && left < Math.max(20, g.tc.base / 10000);

// Coups du joueur avec le % de chances de gain perdu à chaque coup.
export function gameLosses(g, col = colorOf(g)) {
  const key = `${g.id}|${col}|${g.moves.length}`; if (cache.has(key)) return cache.get(key);
  const out = []; const c = g.startFen ? new Chess(g.startFen) : new Chess(); const a = g.analysis;
  for (let i = 0; i < g.moves.length; i++) {
    const fen = c.fen();
    if (c.turn() === col && a.evals[i] && a.evals[i + 1]) {
      const before = winFor(a.evals[i], col), after = winFor(a.evals[i + 1], col);
      out.push({ g, ply: i, fen, phase: phaseOf(i, fen), before, after, cls: a.classes[i], loss: a.classes[i] === 'book' ? 0 : Math.max(0, before - after), low: !!lowTime(g, g.clk?.[i]) });
    }
    c.move(g.moves[i]);
  }
  cache.set(key, out); return out;
}

export function report() {
  const all = finishedGames(); const games = all.filter(g => g.analysis?.v === ANALYSIS_VERSION && g.moves.length >= 10).slice(0, MAX_GAMES);
  if (games.length < MIN_GAMES) return { ready: false, n: games.length, waiting: all.filter(g => !g.analysis && g.moves.length >= 10).length };
  const ms = games.flatMap(g => gameLosses(g));
  const sum = xs => xs.reduce((s, m) => s + m.loss, 0); const total = sum(ms) || 1;
  const stat = xs => ({ moves: xs.length, lost: sum(xs), share: Math.round(100 * sum(xs) / total), avg: xs.length ? sum(xs) / xs.length : 0, bad: xs.filter(m => m.loss > 20).length, worst: [...xs].sort((a, b) => b.loss - a.loss)[0] || null });
  const phases = { open: stat(ms.filter(m => m.phase === 'open')), mid: stat(ms.filter(m => m.phase === 'mid')), end: stat(ms.filter(m => m.phase === 'end')) };
  // Point faible : la phase où un coup coûte le plus cher en moyenne (avec assez de coups pour être fiable).
  const cand = Object.entries(phases).filter(([, p]) => p.moves >= 12 && p.lost > 0).sort((a, b) => b[1].avg - a[1].avg);
  const weakest = cand[0]?.[0] || null;
  // Temps.
  const timed = games.filter(g => g.tc?.base && !g.tc.perMove); const withClk = timed.filter(g => g.clk?.some(x => x != null));
  const lowM = ms.filter(m => m.low), okM = ms.filter(m => !m.low && withClk.includes(m.g));
  const time = {
    flagged: timed.filter(g => resultFor(g) === 'D' && g.result.reason === 'temps écoulé').length, timed: timed.length, measured: withClk.length,
    low: stat(lowM), ok: stat(okM),
  };
  time.issue = time.flagged >= Math.max(2, timed.length * .2) || (lowM.length >= 10 && time.low.avg > Math.max(2, time.ok.avg * 1.5));
  // Avantages gâchés : position gagnante (80 % ou plus) mais partie non gagnée.
  const winning = games.filter(g => gameLosses(g).some(m => m.before >= 80)); const thrown = winning.filter(g => resultFor(g) !== 'V');
  // Ouverture la plus coûteuse parmi celles jouées au moins 2 fois.
  const ops = {};
  for (const g of games) { const t = myTheory(g); if (!t) continue; const o = ops[t.o.id] = ops[t.o.id] || { o: t.o, n: 0, lost: 0 }; o.n++; o.lost += sum(gameLosses(g).filter(m => m.phase === 'open')); }
  const worstOp = Object.values(ops).filter(o => o.n >= 2).sort((a, b) => b.lost / b.n - a.lost / a.n)[0] || null;
  return { ready: true, n: games.length, phases, weakest, time, winning: winning.length, thrown, worstOp };
}
