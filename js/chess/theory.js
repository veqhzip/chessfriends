// Compare une partie aux ouvertures révisées dans l'appli : jusqu'où la théorie a été suivie, et qui l'a quittée.
import { OPENINGS, lineMoves, checkCustomLine } from './openings.js';
import { state, frSan } from '../state.js';
import { finishedGames, colorOf, opponentOf, resultFor } from './game.js';

export function theoryOf(moves, prefer = null) {
  let best = null;
  for (const o of OPENINGS) for (const v of o.variants) {
    const l = lineMoves(v.line); let k = 0;
    while (k < l.length && k < moves.length && l[k] === moves[k]) k++;
    if (!best || k > best.k || (k === best.k && prefer && o.color === prefer && best.o.color !== prefer)) best = { k, o, v, l, tied: best && k === best.k ? [...best.tied, o] : [o] };
    else if (k === best.k) best.tied.push(o);
  }
  return best && best.k >= 2 ? best : null;
}
export const plyNum = i => (i % 2 === 0 ? `${i / 2 + 1}.` : `${(i + 1) / 2}…`);

// Mes parties qui sont entrées dans une ouverture que je révise (avec ma couleur).
const cache = new Map();
export function myTheory(g) {
  const col = colorOf(g); if (!col || g.mode || g.startFen) return null;
  const key = `${g.id}|${g.moves.length}|${OPENINGS.reduce((s, o) => s + o.variants.length, 0)}`;
  if (cache.has(key)) return cache.get(key);
  const t = theoryOf(g.moves, col); let r = null;
  if (t && t.o.color === col && t.k >= lineMoves(t.o.base).length) {
    const status = t.k >= t.l.length ? 'full' : t.k >= g.moves.length ? 'short' : (t.k % 2 === 0 ? 'w' : 'b') === col ? 'me' : 'opp';
    r = { ...t, status, played: g.moves[t.k] || null, book: t.l[t.k] || null };
  }
  cache.set(key, r); return r;
}
export function gamesInTheory(filter = () => true) {
  return finishedGames().map(g => ({ g, t: myTheory(g) })).filter(x => x.t && filter(x.t));
}
// Résumé d'une ouverture dans mes parties.
export function openingRecord(o) {
  const xs = gamesInTheory(t => t.o.id === o.id); if (!xs.length) return null;
  const s = { n: xs.length, V: 0, N: 0, D: 0, avg: 0 };
  for (const { g, t } of xs) { s[resultFor(g)]++; s.avg += Math.ceil(t.k / 2); }
  s.avg = Math.round(s.avg / xs.length); return s;
}
export const oppOf = g => opponentOf(g);

// L'adversaire a joué un coup absent de mes lignes : on propose d'ajouter la meilleure réponse (Stockfish).
export function newLineFor(g, t, bestSan) {
  if (!t || t.status !== 'opp' || !bestSan) return null;
  const line = [...g.moves.slice(0, t.k + 1), bestSan].join(' ');
  if (checkCustomLine(t.o, line)) return null;
  const oppName = state.profiles[opponentOf(g)]?.pseudo;
  return { line, name: `Contre ${plyNum(t.k)}${frSan(t.played)}${oppName ? ` (${oppName})` : ''}`.slice(0, 40) };
}
