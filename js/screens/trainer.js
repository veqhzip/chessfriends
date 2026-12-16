import { frSan, moveLabel } from '../state.js';
import { Chess } from '../lib/chess.js';
import { OPENING_BY_ID, VARIANT_BY_ID, lineMoves } from '../chess/openings.js';
import { prog, isMastered, toReview, record, branchRows, reviewList } from '../chess/progress.js';
import { Board } from '../ui/board.js';
import { play, moveSound } from '../ui/sounds.js';

let root, board, opening, variant, line, ply, errors, shown, timer, reviewQueue, lastVariant, msg, done;

export function render(r, params, sub) {
  root = r; reviewQueue = sub === 'review' ? reviewList() : null;
  if (reviewQueue && !reviewQueue.length) { location.hash = '#/openings'; return; }
  const first = reviewQueue ? VARIANT_BY_ID[reviewQueue[0]] : null;
  opening = first ? first.opening : OPENING_BY_ID[params[0]];
  if (!opening) { location.hash = '#/openings'; return; }
  lastVariant = null;
  startVariant(first ? first.id : params[1]);
  return () => { clearTimeout(timer); board && board.destroy(); board = null; };
}

function pickVariant() {
  const vs = opening.variants.filter(v => v.id !== lastVariant || opening.variants.length === 1);
  const weight = v => (toReview(v.id) ? 4 : !prog(v.id) ? 3 : isMastered(v.id) ? 1 : 2);
  const total = vs.reduce((s, v) => s + weight(v), 0); let x = Math.random() * total;
  for (const v of vs) { x -= weight(v); if (x <= 0) return v; }
  return vs[0];
}

function startVariant(id) {
  clearTimeout(timer);
  variant = id ? opening.variants.find(v => v.id === id) : pickVariant();
  lastVariant = variant.id;
  line = lineMoves(variant.line); ply = 0; errors = 0; shown = false; done = false;
  msg = { title: 'C\'est parti !', text: opening.color === 'w' ? 'Tu joues les Blancs : trouve le premier coup.' : 'Tu joues les Noirs : le bot commence.' };
  layout(); step();
}

const userTurn = () => (ply % 2 === 0 ? 'w' : 'b') === opening.color;
const userMovesTotal = () => line.filter((_, i) => (i % 2 === 0 ? 'w' : 'b') === opening.color).length;
const userMovesDone = () => line.slice(0, ply).filter((_, i) => (i % 2 === 0 ? 'w' : 'b') === opening.color).length;

function layout() {
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/openings'">‹</button><div><h2>${reviewQueue ? '🔁 Révision · ' : ''}${opening.name}</h2>
    <small>Tu joues les ${opening.color === 'w' ? 'Blancs' : 'Noirs'} · variante au hasard</small></div></div>
  <div class="prec" id="pg"></div>
  <div class="board-wrap"><div id="board"></div></div>
  <div class="coach" id="coach"></div>
  <div class="btns" id="btns"><button id="hint">💡 Indice</button><button id="show">👁 Voir le coup</button></div>
  <div class="var" id="tree"></div>`;
  board = new Board(root.querySelector('#board'), { orientation: opening.color, onMove });
  root.querySelector('#board').classList.add('sm');
  root.querySelector('#hint').onclick = hint;
  root.querySelector('#show').onclick = showMove;
}

function chessAt(n) { const c = new Chess(); for (const m of line.slice(0, n)) c.move(m); return c; }

function draw(extra = {}) {
  const c = chessAt(ply); const h = c.history({ verbose: true }); const last = h[h.length - 1];
  board.set({ fen: c.fen(), lastMove: last ? [last.from, last.to] : null, movable: !done && userTurn() ? opening.color : null, highlights: extra.highlights || {}, arrow: extra.arrow || null });
  root.querySelector('#pg').innerHTML = `<span>${done ? 'Variante terminée' : `Coup ${Math.min(userMovesDone() + 1, userMovesTotal())} sur ${userMovesTotal()}`}</span><span>${errors ? `❌ ${errors} erreur${errors > 1 ? 's' : ''}` : `✓ ${userMovesDone()} bon${userMovesDone() > 1 ? 's' : ''} coup${userMovesDone() > 1 ? 's' : ''}`}</span>`;
  root.querySelector('#coach').innerHTML = `<div class="bot">${done ? (errors || shown ? '📚' : '🏆') : '🤖'}</div><div style="flex:1"><b>${msg.title}</b><small>${msg.text}</small>${msg.buttons || ''}</div>`;
  root.querySelector('#btns').style.display = done ? 'none' : '';
  root.querySelectorAll('#coach [data-a]').forEach(b => b.onclick = () => endAction(b.dataset.a));
  drawTree();
}

function drawTree() {
  const rows = branchRows(opening);
  root.querySelector('#tree').innerHTML = `<div style="font-weight:800;margin-bottom:2px">S'il joue… tu joues…</div>` + rows.map(r => {
    const cur = r.ids.includes(variant.id) && ply > r.ply; // le bot a déjà joué ce coup
    const reachable = line.slice(0, r.ply).join(' ') === r.prefix;
    const reveal = done || !reachable || ply > r.ply + 1; // on ne dévoile jamais une réponse encore à trouver
    const st = cur && !done ? '<span style="color:#3b82f6;font-weight:800">en cours</span>'
      : r.ids.some(toReview) ? '<span class="warn">à revoir</span>'
      : r.ids.every(isMastered) ? '<span style="color:var(--green);font-weight:800">✓</span>' : '<span style="color:var(--muted)">—</span>';
    const lbl = (n, san) => moveLabel(n, san).replace('. ', '.').replace('… ', '…');
    return `<div class="vr"><span class="m">${lbl(r.ply, r.bot)}</span><span class="vn">→ ${reveal ? `<b>${lbl(r.ply + 1, r.answer)}</b>` : '<b>?</b>'} · ${r.name}</span>${st}</div>`;
  }).join('');
}

function step() {
  if (ply >= line.length) return finishVariant();
  if (!userTurn()) {
    draw(); clearTimeout(timer);
    timer = setTimeout(() => {
      const san = line[ply]; ply++; moveSound(san);
      const rows = branchRows(opening).filter(r => r.ids.includes(variant.id));
      const known = rows.length && ply > rows[rows.length - 1].ply;
      const partial = rows.find(r => r.ply === ply - 1);
      msg = { title: `Le bot joue ${moveLabel(ply - 1, san)}`, text: known ? `${variant.name} · à toi de trouver la réponse.` : partial ? `${partial.name} · à toi de trouver la réponse.` : 'À toi de trouver la réponse.' };
      if (ply >= line.length) finishVariant(); else draw();
    }, ply === 0 ? 700 : 650);
  } else draw();
}

function onMove(from, to, promo) {
  if (done || !userTurn()) return;
  const c = chessAt(ply);
  let mv; try { mv = c.move({ from, to, promotion: promo }); } catch { return; }
  const expected = line[ply];
  if (mv.san === expected) {
    moveSound(mv.san); ply++;
    msg = { title: `Bien joué ! ${moveLabel(ply - 1, mv.san)} ✓`, text: ply >= line.length ? '' : 'Le bot réfléchit…' };
    board.set({ fen: c.fen(), lastMove: [from, to], movable: null, highlights: { [to]: 'good' } });
    clearTimeout(timer); timer = setTimeout(step, 500);
  } else {
    play('error'); errors++;
    msg = { title: 'Pas tout à fait…', text: errors >= 3 ? 'Regarde la flèche : voici le bon coup.' : 'Ce n\'est pas le coup de la théorie. Réessaie !' };
    board.set({ fen: c.fen(), lastMove: [from, to], movable: null, highlights: { [to]: 'bad' } });
    root.querySelector('#board').classList.add('shake');
    clearTimeout(timer);
    timer = setTimeout(() => { root.querySelector('#board')?.classList.remove('shake'); if (errors >= 3) showMove(); else draw(); }, 650);
  }
}

function expectedMove() { const c = chessAt(ply); return c.move(line[ply]); }

function hint() {
  if (done || !userTurn()) return;
  const m = expectedMove();
  msg = { title: '💡 Indice', text: 'La pièce à jouer est entourée en vert.' };
  draw({ highlights: { [m.from]: 'hint' } });
}

function showMove() {
  if (done || !userTurn()) return;
  shown = true; const m = expectedMove();
  msg = { title: `Le bon coup : ${moveLabel(ply, m.san)}`, text: 'Joue-le pour continuer. Cette variante sera à revoir.' };
  draw({ arrow: [m.from, m.to], highlights: { [m.from]: 'hint' } });
}

async function finishVariant() {
  done = true; const ok = !errors && !shown;
  await record(variant.id, ok);
  if (reviewQueue) reviewQueue = reviewQueue.filter(id => id !== variant.id || !ok);
  const next = reviewQueue ? (reviewQueue.length ? (ok ? 'Variante suivante' : 'Recommencer') : null) : 'Variante suivante';
  msg = {
    title: ok ? `Variante maîtrisée : ${variant.name} 🏆` : `${variant.name} : à revoir`,
    text: ok ? 'Zéro faute, bravo !' : 'Elle reviendra dans ta révision du jour.',
    buttons: `<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">${next ? `<button class="pill" data-a="next">${next}</button>` : '<span class="pill">Révision terminée ✓</span>'}<button class="pill grey" data-a="again">Rejouer</button><button class="pill blue" data-a="back">Retour</button></div>`,
  };
  play(ok ? 'victory' : 'notify');
  draw();
}

function endAction(a) {
  if (a === 'back') { location.hash = '#/openings'; return; }
  if (a === 'again') { startVariant(variant.id); return; }
  if (reviewQueue) {
    if (!reviewQueue.length) { location.hash = '#/openings'; return; }
    const id = reviewQueue.find(x => x !== variant.id) || reviewQueue[0];
    const v = VARIANT_BY_ID[id]; opening = v.opening; startVariant(id);
  } else startVariant();
}
