// Exercices tirés de tes propres parties : les positions où tu as fait une erreur ou une gaffe.
import { backend } from '../backend/index.js';
import { state, esc, nameOf, frSan, moveLabel, toast } from '../state.js';
import { Chess } from '../lib/chess.js';
import { chessFromMoves, colorOf, opponentOf } from '../chess/game.js';
import { ANALYSIS_VERSION, CLASSES, winFor } from '../chess/analysis.js';
import { evaluate } from '../chess/engine.js';
import { Board } from '../ui/board.js';
import { play, moveSound } from '../ui/sounds.js';

let root, board, list, cur, stateP, tries;
const MISSED = { short: 'Gain raté', sym: '💰', color: '#8b5cf6' };

// Toutes les erreurs et gaffes de tes parties analysées (contre tes potes et contre l'ordi).
export function myPuzzles() {
  const out = [];
  for (const g of state.games) {
    const a = g.analysis; if (g.status !== 'finished' || g.mode || !a || a.v !== ANALYSIS_VERSION) continue;
    const col = colorOf(g); if (!col) continue;
    a.classes.forEach((cls, i) => {
      if ((i % 2 === 0 ? 'w' : 'b') !== col || !a.evals[i]?.best || !a.evals[i + 1]) return;
      // Seulement les moments qui comptent : une grosse erreur, ou un gros gain raté.
      const before = winFor(a.evals[i], col), after = winFor(a.evals[i + 1], col), loss = before - after;
      const bigError = loss >= 20 && before >= 15;      // on perdait beaucoup (pas déjà perdu)
      const missedWin = before >= 75 && loss >= 15 && after < 85; // on pouvait gagner gros et on l'a laissé passer
      if (!bigError && !missedWin) return;
      cls = missedWin && !bigError ? 'missed' : cls;
      out.push({ key: `${g.id}_${i}`, g, i, cls, best: a.evals[i].best, played: g.moves[i], fen: chessFromMoves(g.moves.slice(0, i), g.startFen).fen(), evalBefore: a.evals[i] });
    });
  }
  return out.sort((x, y) => (y.g.finishedAt || 0) - (x.g.finishedAt || 0));
}
const status = k => state.profile.puzzles?.[k] || null;
export const puzzlesToDo = () => myPuzzles().filter(p => status(p.key) !== 'ok').length;

export function render(r, params, sub) {
  root = r;
  if (sub === 'solve') solveScreen(); else listScreen();
  return () => { board && board.destroy(); board = null; };
}
export function onData() { if (!board) listScreen(); }

function listScreen() {
  list = myPuzzles();
  const ok = list.filter(p => status(p.key) === 'ok').length;
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/stats'">‹</button><div><h2>🧩 Exercices</h2><small>Tirés de tes erreurs dans tes parties</small></div></div>
  ${list.length ? `
  <div class="box"><div class="big3"><div><b>${list.length}</b><span>Positions</span></div><div><b style="color:var(--green)">${ok}</b><span>Réussies</span></div><div><b style="color:var(--yellow)">${list.length - ok}</b><span>À faire</span></div></div>
    <div class="stk"><i style="width:${100 * ok / list.length}%;background:var(--green)"></i></div></div>
  <button class="btn" id="go" style="margin:4px 16px 12px;width:calc(100% - 32px)" ${list.length - ok ? '' : 'disabled'}>${list.length - ok ? '▶ Commencer' : 'Tout est réussi 🎉'}</button>
  ${list.map((p, k) => { const K = CLASSES[p.cls] || MISSED; const st = status(p.key);
    return `<button class="card" data-k="${k}" style="width:calc(100% - 32px);text-align:left"><div class="ico" style="width:36px;height:36px;background:${K.color};font-size:14px">${K.sym}</div>
      <div class="t"><b>${moveLabel(p.i, p.played)} · ${K.short}</b><small>vs ${esc(nameOf(opponentOf(p.g), p.g))}</small></div>${st === 'ok' ? '<span style="color:var(--green);font-weight:900">✓</span>' : st === 'fail' ? '<span class="warn">à revoir</span>' : ''}</button>`; }).join('')}`
  : `<div class="empty" style="margin-top:30px">Aucune erreur trouvée pour l'instant.<br>Joue des parties : chaque erreur ou gaffe deviendra un exercice ici.</div>`}`;
  root.querySelector('#go')?.addEventListener('click', () => { cur = list.findIndex(p => status(p.key) !== 'ok'); location.hash = '#/puzzles/solve'; });
  root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { cur = +b.dataset.k; location.hash = '#/puzzles/solve'; });
}

function solveScreen() {
  list = myPuzzles();
  if (cur == null || !list[cur]) cur = list.findIndex(p => status(p.key) !== 'ok');
  if (cur < 0 || !list[cur]) { location.hash = '#/puzzles'; return; }
  const p = list[cur]; const col = colorOf(p.g); tries = 0; stateP = 'play';
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/puzzles'">‹</button><div><h2>🧩 Exercice ${cur + 1}/${list.length}</h2><small>Partie vs ${esc(nameOf(opponentOf(p.g), p.g))}</small></div></div>
  <div class="coach" id="coach"></div>
  <div class="board-wrap"><div id="board"></div></div>
  <div class="btns" id="btns"><button id="hint">💡 Indice</button><button id="show">👁 Solution</button></div>
  <div class="btns" id="after" style="display:none"><button id="next">Exercice suivant ›</button></div>`;
  board = new Board(root.querySelector('#board'), { orientation: col, onMove });
  root.querySelector('#hint').onclick = () => { if (stateP !== 'play') return; msg('💡 Indice', 'La pièce à jouer est entourée en vert.'); board.set({ highlights: { [p.best.slice(0, 2)]: 'hint' } }); };
  root.querySelector('#show').onclick = () => reveal(false);
  root.querySelector('#next').onclick = () => { cur = list.findIndex((x, k) => k > cur && status(x.key) !== 'ok'); if (cur < 0) cur = list.findIndex(x => status(x.key) !== 'ok'); if (cur < 0) location.hash = '#/puzzles'; else solveScreen(); };
  const c = new Chess(p.fen);
  board.set({ fen: p.fen, movable: col, lastMove: null, highlights: {}, arrow: null });
  msg(`À toi : trouve mieux que ${frSan(p.played)}`, `Dans cette position, tu avais joué <b>${moveLabel(p.i, p.played)}</b> (${(CLASSES[p.cls] || MISSED).short.toLowerCase()}). Les ${c.turn() === 'w' ? 'Blancs' : 'Noirs'} jouent.`);
}

function msg(t, s) { root.querySelector('#coach').innerHTML = `<div class="bot">🧩</div><div style="flex:1"><b>${t}</b><small>${s}</small></div>`; }

async function onMove(from, to, promo) {
  if (stateP !== 'play') return;
  const p = list[cur]; const col = colorOf(p.g);
  const c = new Chess(p.fen); let mv; try { mv = c.move({ from, to, promotion: promo }); } catch { return; }
  moveSound(mv.san);
  // On affiche tout de suite le coup joué sur l'échiquier.
  board.set({ fen: c.fen(), movable: null, lastMove: [from, to], highlights: {}, arrow: null });
  const uci = from + to + (mv.promotion || '');
  let good = uci === p.best || uci.slice(0, 4) === p.best.slice(0, 4);
  if (!good) {
    // Un autre coup peut être aussi bon : on vérifie avec Stockfish.
    stateP = 'check'; msg('…', 'Stockfish vérifie ton coup…');
    const e = await evaluate(c.fen(), 12);
    good = winFor(e, col) >= winFor(p.evalBefore, col) - 3;
    stateP = 'play';
  }
  if (good) return success(mv.san, c, uci);
  tries++; play('error');
  board.set({ fen: c.fen(), movable: null, lastMove: [from, to], highlights: { [to]: 'bad' } });
  msg('Pas ça…', tries >= 2 ? 'Regarde la solution ou réessaie.' : 'Ce coup ne fait pas mieux. Réessaie !');
  setTimeout(() => { if (board && stateP === 'play') board.set({ fen: p.fen, movable: col, lastMove: null, highlights: {} }); }, 900);
}

async function success(san, after, uci) {
  const p = list[cur]; stateP = 'done';
  await record(p.key, tries === 0 ? 'ok' : 'ok');
  play('victory');
  const c = new Chess(p.fen); const b = c.move({ from: p.best.slice(0, 2), to: p.best.slice(2, 4), promotion: p.best[4] || 'q' });
  board.set({ movable: null, highlights: { [uci.slice(2, 4)]: 'good' } });
  // Si c'était le coup de Stockfish, on montre aussi la réponse adverse attendue.
  const reply = uci.slice(0, 4) === p.best.slice(0, 4) ? p.evalBefore.pv?.[1] : null;
  if (reply) setTimeout(() => {
    if (!board || stateP !== 'done') return;
    try { const r = after.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] || 'q' }); moveSound(r.san); board.set({ fen: after.fen(), lastMove: [r.from, r.to], highlights: {} }); } catch {}
  }, 900);
  msg('Bravo ! 🎉', `${frSan(san)} ${b.san === san ? 'était le meilleur coup' : `est aussi bon que le meilleur coup (${frSan(b.san)})`}. Dans la partie, tu avais joué ${frSan(p.played)}.`);
  root.querySelector('#btns').style.display = 'none'; root.querySelector('#after').style.display = '';
}

async function reveal() {
  const p = list[cur]; if (stateP === 'done') return; stateP = 'done';
  await record(p.key, 'fail');
  const c = new Chess(p.fen); const b = c.move({ from: p.best.slice(0, 2), to: p.best.slice(2, 4), promotion: p.best[4] || 'q' });
  board.set({ fen: p.fen, movable: null, arrow: [b.from, b.to], highlights: { [b.from]: 'hint' } });
  msg(`La solution : ${frSan(b.san)}`, 'Cet exercice restera dans ta liste « à revoir ».');
  root.querySelector('#btns').style.display = 'none'; root.querySelector('#after').style.display = '';
}

async function record(key, v) {
  state.profile.puzzles = { ...(state.profile.puzzles || {}), [key]: v };
  try { await backend.update(`users/${state.user.uid}`, { [`puzzles.${key}`]: v }); } catch (e) { console.warn(e); toast('Progression non enregistrée'); }
}
