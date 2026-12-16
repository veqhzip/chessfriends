import { moveLabel } from '../state.js';
import { Chess } from '../lib/chess.js';
import { OPENING_BY_ID, VARIANT_BY_ID, lineMoves, userPlies, stagesOf } from '../chess/openings.js';
import { prog, isMastered, toReview, failStage, stagesDone, record, branchRows, reviewList } from '../chess/progress.js';
import { Board } from '../ui/board.js';
import { play, moveSound } from '../ui/sounds.js';

let root, board, opening, variant, line, ply, errors, shown, timer, reviewQueue, lastVariant, msg, done;
let stages, stage, startPly, endPly, replaying, pool = null, poolName = null, fixed = false;

export function render(r, params, sub) {
  root = r; reviewQueue = sub === 'review' ? reviewList() : null;
  if (reviewQueue && !reviewQueue.length) { location.hash = '#/openings'; return; }
  const first = reviewQueue ? VARIANT_BY_ID[reviewQueue[0]] : null;
  opening = first ? first.opening : OPENING_BY_ID[params[0]];
  if (!opening) { location.hash = '#/openings'; return; }
  lastVariant = null; pool = null; poolName = null; fixed = !first && !!params[1] && !/^g\d+$/.test(params[1]);
  // « gN » = au hasard dans un groupe de variantes (ex. Avance 2.e5).
  if (!first && params[1] && /^g\d+$/.test(params[1])) {
    const groups = new Map(); for (const v of opening.variants) { const k = v.name.split(',')[0]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
    const gr = [...groups.entries()][+params[1].slice(1)];
    if (gr) { poolName = gr[0]; pool = gr[1]; }
    startVariant(null);
  } else if (first) startVariant(first.id, failStage(first.id) ?? 0);
  else startVariant(params[1]);
  return () => { clearTimeout(timer); board && board.destroy(); board = null; };
}

function pickVariant() {
  const all = pool || opening.variants;
  const vs = all.filter(v => v.id !== lastVariant || all.length === 1);
  const weight = v => (toReview(v.id) ? 4 : !prog(v.id) ? 3 : isMastered(v.id) ? 1 : 2);
  const total = vs.reduce((s, v) => s + weight(v), 0); let x = Math.random() * total;
  for (const v of vs) { x -= weight(v); if (x <= 0) return v; }
  return vs[0];
}

// Lance une variante à une étape donnée. Les coups des étapes déjà vues sont rejoués en accéléré.
function startVariant(id, stageIdx = 0) {
  clearTimeout(timer);
  variant = id ? opening.variants.find(v => v.id === id) : pickVariant();
  lastVariant = variant.id;
  line = lineMoves(variant.line); errors = 0; shown = false; done = false;
  stages = stagesOf(variant, opening.color); stage = Math.min(stageIdx, stages.length - 1);
  const up = userPlies(variant, opening.color); const st = stages[stage];
  startPly = stage === 0 ? 0 : up[st.from] - 1; // on rejoue jusqu'au coup du bot qui ouvre l'étape
  endPly = st.to >= up.length ? line.length : up[st.to - 1] + 1;
  ply = 0;
  if (stage === 0) msg = { title: 'C\'est parti !', text: opening.color === 'w' ? 'Tu joues les Blancs : trouve le premier coup.' : 'Tu joues les Noirs : le bot commence.' };
  layout();
  if (startPly > 0) fastReplay(); else step();
}

function fastReplay() {
  replaying = true;
  msg = { title: `Étape ${stage + 1}/${stages.length} 🚀`, text: 'Rappel rapide des coups que tu connais déjà…' };
  const per = Math.max(90, Math.min(220, 2600 / startPly));
  const tick = () => {
    if (!board) return;
    if (ply >= startPly) { replaying = false; msg = { title: `Étape ${stage + 1}/${stages.length}`, text: 'Nouveaux coups : à toi de jouer !' }; clearTimeout(timer); timer = setTimeout(step, 450); draw(); return; }
    ply++; draw(); timer = setTimeout(tick, per);
  };
  draw(); timer = setTimeout(tick, 500);
}

const colorAt = i => (i % 2 === 0 ? 'w' : 'b');
const userTurn = () => colorAt(ply) === opening.color;
const stageUserTotal = () => stages[stage].to - stages[stage].from;
const stageUserDone = () => Math.max(0, line.slice(0, ply).filter((_, i) => colorAt(i) === opening.color).length - stages[stage].from);

// Nom affiché : « variante au hasard » tant que le bot n'a pas joué le coup qui identifie la variante.
function subtitle() {
  const seen = line.slice(0, ply).join(' ');
  const matches = opening.variants.filter(v => (lineMoves(v.line).slice(0, ply).join(' ')) === seen);
  let name = null;
  const shared = new Set(matches.map(v => v.name.split(',')[0])).size === 1;
  if (matches.length === 1) name = variant.name;
  else if (matches.length > 1 && shared && (matches.length < opening.variants.length || stage > 0)) name = variant.name.split(',')[0];
  if (fixed) name = variant.name; // variante choisie à la main : on affiche son nom tout de suite
  const side = `Tu joues les ${opening.color === 'w' ? 'Blancs' : 'Noirs'}`;
  return name ? `${name} · étape ${stage + 1}/${stages.length}` : stage > 0 ? `${side} · étape ${stage + 1}/${stages.length}` : `${poolName ? poolName : side} · variante au hasard`;
}

function layout() {
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='${reviewQueue ? '#/openings' : '#/opening/' + opening.id}'">‹</button><div><h2>${reviewQueue ? '🔁 Révision · ' : ''}${opening.name}</h2>
    <small id="sub"></small></div></div>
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
  board.set({ fen: c.fen(), lastMove: last ? [last.from, last.to] : null, movable: !done && !replaying && userTurn() ? opening.color : null, highlights: extra.highlights || {}, arrow: extra.arrow || null });
  root.querySelector('#sub').textContent = subtitle();
  root.dataset.ply = ply;
  const tot = stageUserTotal(), dn = stageUserDone();
  root.querySelector('#pg').innerHTML = `<span>${done ? `Étape ${stage + 1}/${stages.length} terminée` : replaying ? `Étape ${stage + 1}/${stages.length} · rappel…` : `Étape ${stage + 1}/${stages.length} · coup ${Math.min(dn + 1, tot)} sur ${tot}`}</span><span>${errors ? `❌ ${errors} erreur${errors > 1 ? 's' : ''}` : `✓ ${dn} bon${dn > 1 ? 's' : ''} coup${dn > 1 ? 's' : ''}`}</span>`;
  root.querySelector('#coach').innerHTML = `<div class="bot">${done ? (errors || shown ? '📚' : '🏆') : replaying ? '⏩' : '🤖'}</div><div style="flex:1"><b>${msg.title}</b><small>${msg.text}</small>${msg.buttons || ''}</div>`;
  root.querySelector('#btns').style.display = done || replaying ? 'none' : '';
  root.querySelectorAll('#coach [data-a]').forEach(b => b.onclick = () => endAction(b.dataset.a));
  drawTree();
}

function drawTree() {
  const rows = branchRows(opening);
  root.querySelector('#tree').innerHTML = `<div style="font-weight:800;margin-bottom:2px">S'il joue… tu joues…</div>` + rows.map(r => {
    const cur = r.ids.includes(variant.id) && ply > r.ply; // le bot a déjà joué ce coup
    // Branche encore atteignable dans cette variante (même début, et le bot n'a pas déjà choisi un autre coup).
    const reachable = line.slice(0, r.ply).join(' ') === r.prefix && (ply <= r.ply || line[r.ply] === r.bot) && (!fixed || line[r.ply] === r.bot);
    const reveal = !reachable || ply > r.ply + 1; // on ne dévoile jamais une réponse encore à trouver (même plus loin dans la variante)
    const st = cur && !done ? '<span style="color:#3b82f6;font-weight:800">en cours</span>'
      : r.ids.some(toReview) ? '<span class="warn">à revoir</span>'
      : r.ids.every(isMastered) ? '<span style="color:var(--green);font-weight:800">✓</span>' : '<span style="color:var(--muted)">—</span>';
    const lbl = (n, san) => moveLabel(n, san).replace('. ', '.').replace('… ', '…');
    // Même coup du bot dans deux contextes (ex. 3.d4) : on affiche le coup d'avant pour les distinguer.
    const dup = rows.some(o => o !== r && o.ply === r.ply && o.bot === r.bot);
    const pre = dup && r.ply > 0 ? `<small style="opacity:.6;font-weight:600">${lbl(r.ply - 1, r.prefix.split(' ').pop())}</small> ` : '';
    return `<div class="vr"><span class="m">${pre}${lbl(r.ply, r.bot)}</span><span class="vn">→ ${reveal ? `<b>${lbl(r.ply + 1, r.answer)}</b>` : '<b>?</b>'} · ${r.name}</span>${st}</div>`;
  }).join('');
}

function step() {
  if (ply >= endPly) return finishStage();
  if (!userTurn()) {
    draw(); clearTimeout(timer);
    timer = setTimeout(() => {
      const san = line[ply]; ply++; moveSound(san);
      msg = { title: `Le bot joue ${moveLabel(ply - 1, san)}`, text: 'À toi de trouver la réponse.' };
      if (ply >= endPly) finishStage(); else draw();
    }, ply === 0 ? 700 : 650);
  } else draw();
}

function onMove(from, to, promo) {
  if (done || replaying || !userTurn()) return;
  const c = chessAt(ply);
  let mv; try { mv = c.move({ from, to, promotion: promo }); } catch { return; }
  const expected = line[ply];
  if (mv.san === expected) {
    moveSound(mv.san); ply++;
    msg = { title: `Bien joué ! ${moveLabel(ply - 1, mv.san)} ✓`, text: ply >= endPly ? '' : 'Le bot réfléchit…' };
    board.set({ fen: c.fen(), lastMove: [from, to], movable: null, highlights: { [to]: 'good' } });
    root.querySelector('#sub').textContent = subtitle();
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
  if (done || replaying || !userTurn()) return;
  const m = expectedMove();
  msg = { title: '💡 Indice', text: 'La pièce à jouer est entourée en vert.' };
  draw({ highlights: { [m.from]: 'hint' } });
}

function showMove() {
  if (done || replaying || !userTurn()) return;
  shown = true; const m = expectedMove();
  msg = { title: `Le bon coup : ${moveLabel(ply, m.san)}`, text: 'Joue-le pour continuer. Cette étape sera à revoir.' };
  draw({ arrow: [m.from, m.to], highlights: { [m.from]: 'hint' } });
}

async function finishStage() {
  done = true; const ok = !errors && !shown;
  await record(variant.id, stage, ok);
  if (reviewQueue) reviewQueue = reviewQueue.filter(id => id !== variant.id || !ok);
  const last = stage + 1 >= stages.length;
  const n = stages.length;
  const btn = (a, t, cls = '') => `<button class="pill ${cls}" data-a="${a}">${t}</button>`;
  let buttons = [];
  if (ok && !last) buttons.push(btn('deeper', `Continuer cette variante ▶ étape ${stage + 2}/${n}`));
  if (reviewQueue) buttons.push(reviewQueue.length ? btn('next', ok ? 'Variante suivante' : 'Recommencer', ok && !last ? 'grey' : '') : '<span class="pill">Révision terminée ✓</span>');
  else buttons.push(btn('next', pool ? `Suivante (${poolName})` : 'Variante au hasard', ok && !last ? 'grey' : ''));
  buttons.push(btn('again', ok ? 'Rejouer' : 'Rejouer l\'étape', 'grey'), btn('back', 'Retour', 'blue'));
  msg = {
    title: ok ? (last ? `Variante maîtrisée : ${variant.name} 🏆` : `Réussi ! Étape ${stage + 1}/${n} 🏆`) : `Étape ${stage + 1}/${n} : à revoir`,
    text: ok ? (last ? `Les ${n} étapes sont faites, zéro faute. Bravo !` : `Zéro faute ! Continue pour aller plus loin dans cette variante.`) : 'Cette étape reviendra dans ta révision du jour.',
    buttons: `<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">${buttons.join('')}</div>`,
  };
  play(ok ? 'victory' : 'notify');
  draw();
}

function endAction(a) {
  if (a === 'back') { location.hash = reviewQueue ? '#/openings' : `#/opening/${opening.id}`; return; }
  if (a === 'again') { startVariant(variant.id, stage); return; }
  if (a === 'deeper') { startVariant(variant.id, stage + 1); return; }
  fixed = false;
  if (reviewQueue) {
    if (!reviewQueue.length) { location.hash = '#/openings'; return; }
    const id = reviewQueue.find(x => x !== variant.id) || reviewQueue[0];
    const v = VARIANT_BY_ID[id]; opening = v.opening; startVariant(id, failStage(id) ?? 0);
  } else startVariant();
}

export { stagesDone };
