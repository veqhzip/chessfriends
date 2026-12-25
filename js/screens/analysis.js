import { backend } from '../backend/index.js';
import { state, esc, nameOf, TC_ICON, frSan, moveLabel, settings, toast } from '../state.js';
import { chessFromMoves, colorOf, opponentOf, resultFor } from '../chess/game.js';
import { analyzeGame, CLASSES, ANALYSIS_VERSION, winPct, evalText, uciToSan, accOf } from '../chess/analysis.js';
import { moveComment, brilliantSteps } from '../chess/explain.js';
import { Board } from '../ui/board.js';
import { moveSound } from '../ui/sounds.js';
import { openModal } from '../ui/modal.js';
import { reviewHtml } from '../ui/review.js';
import { startBotGame, lastLevel } from './bot.js';
import { BOT_LEVELS } from '../chess/engine.js';
import { shareGame } from '../ui/share.js';
import { theoryOf, myTheory, newLineFor, plyNum } from '../chess/theory.js';

let root, g, board, ply, unsub, progress = 0;

export function render(r, [id, startPly]) {
  root = r; g = null; ply = startPly != null ? +startPly + 1 : null; progress = 0;
  root.innerHTML = `<div style="padding:40px;text-align:center"><span class="spin"></span></div>`;
  unsub = backend.watch(`games/${id}`, doc => {
    if (!doc) return;
    const first = !g; g = doc;
    if (ply == null) ply = g.moves.length;
    if (first) layout();
    draw();
    if ((!g.analysis || g.analysis.v !== ANALYSIS_VERSION) && g.moves.length >= 2) start();
  });
  return () => { unsub && unsub(); board && board.destroy(); board = null; };
}

let started = false;
function start() {
  if (started) return; started = true;
  analyzeGame(g, p => { progress = p; drawProgress(); }).catch(e => { root.querySelector('#prog').innerHTML = 'Analyse impossible : ' + esc(e.message || e); }).finally(() => { started = false; });
}

function layout() {
  const opp = opponentOf(g); const r = resultFor(g);
  root.innerHTML = `
  <div class="back"><button onclick="history.length>1?history.back():location.hash='#/games'">‹</button><div><h2>Analyse · vs ${esc(nameOf(opp, g))}</h2>
    <small>${TC_ICON[g.tc.kind]} ${g.tc.label} · ${r === 'V' ? 'Victoire' : r === 'D' ? 'Défaite' : 'Nulle'} · ${Math.ceil(g.moves.length / 2)} coups</small></div><button class="hdr-btn" id="share" aria-label="Partager">📤</button></div>
  <div class="prec" id="prec"></div>
  <div class="board-wrap"><div class="evalbar" id="ev"><i></i></div><div id="board"></div></div>
  <div class="box" id="cm" style="margin-top:8px"></div>
  <div class="ctrl"><button data-n="first">⏮</button><button data-n="prev">◀</button><button data-n="next">▶</button><button data-n="last">⏭</button></div>
  <button class="btn ghost" id="vsbot" style="margin:0 16px 8px;width:calc(100% - 32px)">🤖 Jouer cette position contre l'ordi</button>
  <div class="mlist" id="ml"></div>
  <div class="box" id="theo" style="display:none"></div>
  <div class="box" id="sum"></div>
  <div class="box" id="bilan"><h4>Bilan de la partie</h4><div id="bil"></div></div>
  <div id="prog"></div>`;
  board = new Board(root.querySelector('#board'), { orientation: colorOf(g) || 'w' });
  root.querySelector('#board').classList.add('sm');
  root.querySelectorAll('[data-n]').forEach(b => b.onclick = () => nav(b.dataset.n));
  root.querySelector('#share').onclick = () => shareGame(g);
  root.querySelector('#vsbot').onclick = vsBot;
}

function nav(n) {
  const max = g.moves.length;
  const np = n === 'first' ? 0 : n === 'prev' ? Math.max(0, ply - 1) : n === 'next' ? Math.min(max, ply + 1) : max;
  if (np === ply + 1) moveSound(g.moves[ply]);
  ply = np; draw();
}

function drawProgress() {
  const el = root.querySelector('#prog'); if (!el) return;
  el.innerHTML = g.analysis && g.analysis.v === ANALYSIS_VERSION ? '' : `<div class="progress"><span class="spin"></span> Analyse de Stockfish en cours… ${Math.round(progress * 100)} %<div class="bar"><i style="width:${Math.round(progress * 100)}%"></i></div></div>`;
}

function draw() {
  if (!board) return;
  const a = g.analysis && g.analysis.v === ANALYSIS_VERSION ? g.analysis : null;
  const me = state.user.uid; const myCol = colorOf(g) || 'w';
  const c = chessFromMoves(g.moves.slice(0, ply), g.startFen);
  const hist = c.history({ verbose: true }); const last = hist[hist.length - 1];
  const i = ply - 1; // coup affiché
  const cls = a && i >= 0 ? a.classes[i] : null;
  const badges = cls && last ? { [last.to]: { text: CLASSES[cls].sym, color: CLASSES[cls].color } } : {};
  let arrow = null;
  if (a && i >= 0 && cls && !['best', 'brilliant', 'book'].includes(cls) && a.evals[i].best) { const b = a.evals[i].best; arrow = [b.slice(0, 2), b.slice(2, 4)]; }
  board.set({ fen: c.fen(), lastMove: last ? [last.from, last.to] : null, movable: null, badges, arrow });

  // Barre d'évaluation (du point de vue de l'échiquier).
  const ev = root.querySelector('#ev'); const show = settings().showEval && a;
  ev.style.visibility = show ? 'visible' : 'hidden';
  if (a) { const w = winPct(a.evals[ply]); const top = myCol === 'w' ? 100 - w : w; ev.querySelector('i').style.height = `${top}%`; ev.style.flexDirection = 'column'; ev.style.background = '#fff'; ev.querySelector('i').style.background = '#1b1b1b'; if (myCol === 'b') { ev.style.background = '#1b1b1b'; ev.querySelector('i').style.background = '#fff'; } }

  const opp = opponentOf(g);
  root.querySelector('#prec').innerHTML = a ? `<span>${esc(nameOf(g.white, g))} <b>${accOf(a).w ?? '—'} %</b></span><span>${esc(nameOf(g.black, g))} <b>${accOf(a).b ?? '—'} %</b></span>` : '';

  // Commentaire du coup.
  const cm = root.querySelector('#cm');
  if (i < 0) cm.innerHTML = `<div class="mv"><div class="ico" style="background:#64748b">♟</div><div><b>Position de départ</b><small>${a?.book ? 'Ouverture : ' + esc(a.book) : 'Avance coup par coup avec ▶.'}</small></div></div>`;
  else if (!a) cm.innerHTML = `<div class="mv"><div class="ico" style="background:#64748b">…</div><div><b>${moveLabel(i, g.moves[i])}</b><small>L'analyse arrive…</small></div></div>`;
  else {
    const K = CLASSES[cls]; const before = chessFromMoves(g.moves.slice(0, i), g.startFen);
    const bestSan = a.evals[i].best ? uciToSan(before.fen(), [a.evals[i].best], 1)[0] : null;
    const nextMate = a.evals[ply]?.mate != null && Math.sign(a.evals[ply].mate) === (i % 2 === 0 ? -1 : 1);
    const mover = i % 2 === 0 ? g.white : g.black;
    let txt = moveComment(cls, { bestSan, bookName: a.book, nextMate });
    const br = a.brill.find(b => b.ply === i);
    if (br) txt = brilliantSteps(br, esc(nameOf(mover === me ? opp : me, g)), esc(nameOf(mover, g)), mover === me).join('<br>');
    cm.innerHTML = `<div class="mv"><div class="ico" style="background:${K.color}">${K.sym}</div><div><b>${moveLabel(i, g.moves[i])} · ${K.label}</b>
      <small>${txt}</small><small style="margin-top:3px">Évaluation : <b style="display:inline;font-size:13px">${evalText(a.evals[ply], myCol)}</b></small></div></div>`;
  }

  // Liste des coups cliquable.
  const ml = root.querySelector('#ml');
  ml.innerHTML = g.moves.map((m, k) => {
    const K = a ? CLASSES[a.classes[k]] : null;
    const sym = K && ['brilliant', 'inaccuracy', 'mistake', 'blunder'].includes(a.classes[k]) ? `<i style="background:${K.color}">${K.sym}</i>` : '';
    return `<button data-p="${k + 1}" class="${k + 1 === ply ? 'cur' : ''}">${k % 2 === 0 ? (k / 2 + 1) + '.' : ''}${frSan(m)}${sym}</button>`;
  }).join('');
  ml.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { ply = +b.dataset.p; draw(); });
  ml.querySelector('.cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });

  // Récap des coups du joueur.
  const sum = root.querySelector('#sum');
  if (a) {
    const count = k => a.classes.filter((x, j) => x === k && (j % 2 === 0 ? 'w' : 'b') === myCol).length;
    const keys = ['brilliant', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
    sum.innerHTML = `<h4>Tes coups <small style="font-weight:600;color:var(--muted)">· touche une catégorie pour voir le coup</small></h4><div class="stats4">${keys.map(k => `<div class="st${count(k) ? ' go' : ''}" data-k="${k}"><div class="ico" style="background:${CLASSES[k].color}">${CLASSES[k].sym}</div><b>${count(k)}</b>${CLASSES[k].short}</div>`).join('')}</div>`;
    // Touche une catégorie : on saute à ton prochain coup de ce type (en boucle).
    sum.querySelectorAll('.st.go').forEach(el => el.onclick = () => {
      const k = el.dataset.k;
      const mine = a.classes.map((x, j) => (x === k && (j % 2 === 0 ? 'w' : 'b') === myCol ? j : -1)).filter(j => j >= 0);
      const nextJ = mine.find(j => j + 1 > ply) ?? mine[0];
      ply = nextJ + 1; draw();
      root.querySelector('.board-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    sum.style.display = '';
  } else sum.style.display = 'none';
  drawTheory();
  root.querySelector('#bilan').style.display = a ? '' : 'none';
  if (a) root.querySelector('#bil').innerHTML = reviewHtml(g);
  drawProgress();
}

// « Tu as quitté la théorie au coup X » + bouton pour réviser la ligne (ou apprendre la réponse au coup adverse).
function drawTheory() {
  const el = root.querySelector('#theo'); const myCol = colorOf(g) || 'w';
  const t = g.mode || g.startFen ? null : theoryOf(g.moves, myCol);
  if (!t) { el.style.display = 'none'; return; }
  // Nom précis seulement si la partie a suivi une seule ouverture assez longtemps.
  const mine = myTheory(g); const opens = new Set(t.tied.map(o => o.id));
  const name = opens.size > 1 && !mine ? 'Théorie des ouvertures' : t.tied.length > 1 ? t.o.name : (t.v.name.startsWith(t.o.name) ? t.v.name : `${t.o.name} · ${t.v.name}`);
  let txt, jump = null;
  if (t.k >= t.l.length) txt = `Vous avez suivi la théorie jusqu'au bout de la ligne que tu révises (${Math.ceil(t.l.length / 2)} coups). 👏`;
  else if (t.k >= g.moves.length) txt = 'La partie s\'est arrêtée en pleine théorie.';
  else {
    const col = t.k % 2 === 0 ? 'w' : 'b'; const who = col === myCol ? 'Tu as' : `${esc(nameOf(col === 'w' ? g.white : g.black, g))} a`;
    txt = `${who} quitté la théorie au coup <b>${plyNum(t.k)}${frSan(g.moves[t.k])}</b>. La théorie : <b>${plyNum(t.k)}${frSan(t.l[t.k])}</b>.`;
    jump = t.k + 1;
  }
  const a = g.analysis && g.analysis.v === ANALYSIS_VERSION ? g.analysis : null; let add = null;
  if (a && mine?.status === 'opp' && !g.bot) {
    const fen = chessFromMoves(g.moves.slice(0, t.k + 1)).fen(); const best = a.evals[t.k + 1]?.best;
    add = newLineFor(g, mine, best ? uciToSan(fen, [best], 1)[0] : null);
  }
  el.style.display = '';
  el.innerHTML = `<h4>📖 ${esc(name)}</h4><div style="font-size:13px;line-height:1.45">${txt}${add ? `<br>Ce coup n'est pas dans tes lignes. Stockfish répond <b>${plyNum(t.k + 1)}${frSan(add.line.split(' ').pop())}</b>.` : ''}</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${mine ? '<button class="pill" id="theo-rev">🔁 Réviser cette ligne</button>' : ''}${add ? '<button class="pill blue" id="theo-add">➕ Ajouter la réponse</button>' : ''}${jump ? '<button class="pill grey" id="theo-go">Voir ce coup</button>' : ''}</div>`;
  el.querySelector('#theo-go')?.addEventListener('click', () => { ply = jump; draw(); root.querySelector('.board-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  el.querySelector('#theo-rev')?.addEventListener('click', () => { location.hash = `#/train/${mine.o.id}/${mine.v.id}`; });
  el.querySelector('#theo-add')?.addEventListener('click', async () => {
    const list = [...((state.profile.customLines || {})[mine.o.id] || []), { id: 'c-' + Math.random().toString(36).slice(2, 9), name: add.name, line: add.line }];
    await backend.update(`users/${state.user.uid}`, { [`customLines.${mine.o.id}`]: list });
    toast('Ajoutée dans « Mes lignes » ✓'); location.hash = `#/opening/${mine.o.id}`;
  });
}

// Rejouer la position affichée contre Stockfish (tu gardes ta couleur).
function vsBot() {
  const fen = chessFromMoves(g.moves.slice(0, ply), g.startFen).fen();
  let lvl = Math.max(lastLevel(), 6);
  const body = () => `<div class="bigico">🤖</div><h2>Rejouer cette position</h2><p>Tu gardes les ${colorOf(g) === 'b' ? 'Noirs' : 'Blancs'}. Choisis la force de l'ordi :</p>
    <div class="lvls">${BOT_LEVELS.map(b => `<button class="lvl ${b.lvl === lvl ? 'on' : ''}" data-act="lvl" data-l="${b.lvl}"><b>${b.lvl}</b><small>${b.elo}</small></button>`).join('')}</div>
    <button class="btn" data-act="go" style="margin-top:12px">Jouer</button>`;
  const m = openModal(body(), { onClick: (a, b, close) => {
    if (a === 'lvl') { lvl = +b.dataset.l; m.el.querySelector('.sheet').innerHTML = body(); return; }
    if (a === 'go') { close(); startBotGame({ level: lvl, color: colorOf(g) || 'w', fen }); }
  } });
}
