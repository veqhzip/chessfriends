// Jouer contre l'ordinateur (Stockfish) : choix du niveau et de la couleur, partie sauvegardée sur le téléphone.
import { backend } from '../backend/index.js';
import { state, esc, avatar, frSan, toast, settings } from '../state.js';
import { Chess } from '../lib/chess.js';
import { BOT_LEVELS, botMove, evaluate } from '../chess/engine.js';
import { Board } from '../ui/board.js';
import { play, moveSound } from '../ui/sounds.js';
import { openModal, confirmBox } from '../ui/modal.js';

const KEY = 'cf_bot_game';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };
export const lastLevel = () => { try { return +localStorage.getItem('cf_bot_lvl') || 4; } catch { return 4; } };

let root, board, game, viewPly = null, thinking = false, hintArrow = null, alive = false;

// Démarre une partie contre l'ordi (depuis l'écran de choix ou depuis une position de l'analyse).
export function startBotGame({ level, color, fen = null }) {
  const col = color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
  save({ fen0: fen || new Chess().fen(), moves: [], color: col, level, status: 'active', result: null, startedAt: Date.now(), fromPosition: !!fen });
  try { localStorage.setItem('cf_bot_lvl', level); } catch {}
  location.hash = '#/bot/play';
}

export function render(r, params, sub) {
  root = r; alive = true; viewPly = null; hintArrow = null;
  if (sub === 'play' && load()) playScreen(); else setupScreen();
  return () => { alive = false; board && board.destroy(); board = null; };
}

// ---------- Écran de choix ----------
function setupScreen() {
  let level = lastLevel(), color = 'random';
  const cur = load();
  const draw = () => {
    const L = BOT_LEVELS[level - 1];
    root.innerHTML = `
    <div class="back"><button onclick="location.hash='#/'">‹</button><div><h2>Jouer contre l'ordi</h2><small>Stockfish, du débutant au champion</small></div></div>
    ${cur && cur.status === 'active' ? `<button class="rev" id="resume" style="margin-top:6px"><div style="font-size:30px">▶️</div><div><b>Reprendre ta partie</b><small>Niveau ${cur.level} · ${Math.ceil(cur.moves.length / 2)} coups joués</small></div></button>` : ''}
    <div class="box"><h4>Niveau</h4>
      <div class="lvls">${BOT_LEVELS.map(b => `<button class="lvl ${b.lvl === level ? 'on' : ''}" data-l="${b.lvl}"><b>${b.lvl}</b><small>${b.elo}</small></button>`).join('')}</div>
      <div class="lvl-name">🤖 ${L.name} <span>· Elo ${L.elo}</span></div></div>
    <div class="box"><h4>Tu joues</h4>
      <div class="cols">${[['w', '♔ Blancs'], ['random', '🎲 Au hasard'], ['b', '♚ Noirs']].map(([k, t]) => `<button class="opt ${k === color ? 'on' : ''}" data-c="${k}">${t}</button>`).join('')}</div></div>
    <button class="btn" id="go" style="margin:6px 16px 16px;width:calc(100% - 32px)">Lancer la partie</button>`;
    root.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { level = +b.dataset.l; draw(); });
    root.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = b.dataset.c; draw(); });
    root.querySelector('#go').onclick = async () => {
      if (cur && cur.status === 'active' && cur.moves.length && !(await confirmBox('Nouvelle partie ?', 'Ta partie en cours contre l\'ordi sera abandonnée.', 'Nouvelle partie', 'Annuler'))) return;
      startBotGame({ level, color });
    };
    root.querySelector('#resume')?.addEventListener('click', () => location.hash = '#/bot/play');
  };
  draw();
}

// ---------- Partie ----------
function chessAt(n) { const c = new Chess(game.fen0); for (const m of game.moves.slice(0, n)) c.move(m); return c; }
const myTurn = c => c.turn() === game.color;

function playScreen() {
  game = load();
  const L = BOT_LEVELS[game.level - 1];
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/bot'">‹</button><div><h2>vs 🤖 ${L.name}</h2><small>Niveau ${game.level} · Elo ${L.elo}${game.fromPosition ? ' · depuis une position' : ''}</small></div></div>
  <div class="pl"><div class="pic" style="width:40px;height:40px;background:#334155;font-size:20px">🤖</div><div class="t"><b>Stockfish</b><small id="bot-st"></small></div></div>
  <div class="board-wrap" id="bw"><div id="board"></div></div>
  <div class="pl">${avatar(state.profile, 40)}<div class="t"><b>${esc(state.profile.pseudo)}</b><small id="me-st"></small></div></div>
  <div id="banner"></div>
  <div class="mvbar"><button id="mv-prev">‹</button><div class="moves" id="moves"></div><button id="mv-next">›</button></div>
  <div class="acts" id="acts">
    <button id="b-hint"><i>💡</i>Indice</button>
    <button id="b-undo"><i>↶</i>Reprendre</button>
    <button id="b-new"><i>🔁</i>Nouvelle</button>
    <button class="red" id="b-resign"><i>⚑</i>Abandon</button>
  </div>`;
  board = new Board(root.querySelector('#board'), { orientation: game.color, onMove });
  root.querySelector('#mv-prev').onclick = () => browse(-1);
  root.querySelector('#mv-next').onclick = () => browse(1);
  root.querySelector('#b-hint').onclick = hint;
  root.querySelector('#b-undo').onclick = takeBack;
  root.querySelector('#b-new').onclick = () => location.hash = '#/bot';
  root.querySelector('#b-resign').onclick = async () => { if (await confirmBox('Abandonner ?', '', 'Abandonner', 'Continuer', true)) finish({ winner: game.color === 'w' ? 'b' : 'w', reason: 'abandon' }); };
  draw();
  if (game.status === 'active' && !myTurn(chessAt(game.moves.length))) botTurn();
  if (game.status === 'finished') showEnd();
}

function draw() {
  if (!board) return;
  const n = game.moves.length; const reviewing = viewPly != null;
  const c = chessAt(reviewing ? viewPly : n);
  const h = c.history({ verbose: true }); const last = h[h.length - 1];
  const canMove = !reviewing && game.status === 'active' && !thinking && myTurn(c);
  board.set({ fen: c.fen(), lastMove: last ? [last.from, last.to] : null, movable: canMove ? game.color : null, arrow: reviewing ? null : hintArrow, highlights: {} });
  root.querySelector('#bw').classList.toggle('review', reviewing);
  // Pièces prises et avantage matériel (+3 = un cavalier de plus…).
  const botCol = game.color === 'w' ? 'b' : 'w';
  const mine = material(c, game.color), theirs = material(c, botCol);
  const row = (col, m, o) => `${col === 'w' ? 'Blancs' : 'Noirs'} ${m.html}${m.val - o.val > 0 ? ` <b style="display:inline;font-size:12px">+${m.val - o.val}</b>` : ''}`;
  root.querySelector('#me-st').innerHTML = row(game.color, mine, theirs);
  root.querySelector('#bot-st').innerHTML = row(botCol, theirs, mine);
  const start = new Chess(game.fen0); const off = start.turn() === 'b' ? 1 : 0; const base = +game.fen0.split(' ')[5] || 1;
  let ml = '';
  game.moves.forEach((m, i) => { const j = i + off; if (j % 2 === 0) ml += `<span class="n">${base + j / 2}.</span>`; else if (i === 0) ml += `<span class="n">${base}…</span>`; ml += `<span class="mvw ${j % 2 === 0 ? 'w' : 'b'}${i === (reviewing ? viewPly : n) - 1 ? ' cur' : ''}" data-v="${i + 1}">${frSan(m)}</span>`; });
  const mEl = root.querySelector('#moves'); mEl.innerHTML = ml || '<span style="opacity:.6">À toi de commencer</span>';
  mEl.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { const v = +x.dataset.v; viewPly = v >= n ? null : v; draw(); });
  const cur = mEl.querySelector('.cur'); if (cur && reviewing) cur.scrollIntoView({ block: 'nearest', inline: 'center' }); else mEl.scrollLeft = mEl.scrollWidth;
  root.querySelector('#mv-prev').disabled = !n || (reviewing ? viewPly : n) === 0;
  root.querySelector('#mv-next').disabled = !reviewing;
  root.querySelector('#banner').innerHTML = game.status !== 'active' ? '' : thinking ? '<div class="turn wait">🤖 L\'ordi réfléchit…</div>' : myTurn(chessAt(n)) ? '<div class="turn">À toi de jouer !</div>' : '';
  const active = game.status === 'active';
  root.querySelector('#b-hint').disabled = !active || thinking || !myTurn(chessAt(n));
  root.querySelector('#b-undo').disabled = !active || thinking || !game.moves.some((_, i) => true) || game.moves.length < (myTurn(chessAt(n)) ? 2 : 1);
  root.querySelector('#b-resign').disabled = !active;
}

// Ce que le camp `col` a pris : on compare avec les pièces adverses de la position de départ.
function material(c, col) {
  const opp = col === 'w' ? 'b' : 'w'; const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const count = (pos) => { const n = { p: 0, n: 0, b: 0, r: 0, q: 0 }; for (const row of pos.board()) for (const s of row) if (s && s.color === opp && s.type !== 'k') n[s.type]++; return n; };
  const st = count(new Chess(game.fen0)), now = count(c); const set = settings().pieces;
  let html = '', val = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) { const k = Math.max(0, st[t] - now[t]); val += k * V[t]; for (let i = 0; i < k; i++) html += `<img src="pieces/${set}/${opp}${t.toUpperCase()}.svg" style="width:16px;height:16px;margin-right:-5px;vertical-align:-3px">`; }
  return { html, val };
}

function browse(d) {
  const n = game.moves.length; const cur = viewPly == null ? n : viewPly;
  const next = Math.max(0, Math.min(n, cur + d)); if (next === cur) return;
  if (d > 0) moveSound(game.moves[next - 1]);
  viewPly = next >= n ? null : next; draw();
}

function onMove(from, to, promo) {
  if (game.status !== 'active' || thinking) return;
  const c = chessAt(game.moves.length);
  let mv; try { mv = c.move({ from, to, promotion: promo }); } catch { return; }
  hintArrow = null; viewPly = null;
  game.moves.push(mv.san); save(game); moveSound(mv.san);
  if (!checkEnd(c)) botTurn(); else draw();
}

async function botTurn() {
  thinking = true; draw();
  const c = chessAt(game.moves.length); const t0 = Date.now();
  const uci = await botMove(c.fen(), game.level, c.moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || '')));
  await new Promise(r => setTimeout(r, Math.max(0, 450 - (Date.now() - t0))));
  if (!alive || !uci) { thinking = false; return; }
  const mv = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
  game.moves.push(mv.san); save(game); moveSound(mv.san);
  thinking = false; viewPly = null;
  if (!checkEnd(c)) draw(); else draw();
}

function checkEnd(c) {
  let r = null;
  if (c.isCheckmate()) r = { winner: c.turn() === 'w' ? 'b' : 'w', reason: 'mat' };
  else if (c.isStalemate()) r = { winner: 'draw', reason: 'pat' };
  else if (c.isInsufficientMaterial()) r = { winner: 'draw', reason: 'matériel insuffisant' };
  else if (c.isThreefoldRepetition()) r = { winner: 'draw', reason: 'répétition' };
  else if (c.isDraw()) r = { winner: 'draw', reason: 'règle des 50 coups' };
  if (r) finish(r);
  return !!r;
}

async function hint() {
  const c = chessAt(game.moves.length); if (!myTurn(c)) return;
  const btn = root.querySelector('#b-hint'); btn.disabled = true;
  const e = await evaluate(c.fen(), 12);
  if (!alive) return;
  if (e.best) { hintArrow = [e.best.slice(0, 2), e.best.slice(2, 4)]; toast('💡 La flèche montre le meilleur coup'); }
  draw();
}

function takeBack() {
  const c = chessAt(game.moves.length);
  game.moves.splice(-(myTurn(c) ? 2 : 1)); hintArrow = null; viewPly = null;
  save(game); draw();
}

async function finish(result) {
  game.status = 'finished'; game.result = result; save(game); draw();
  const r = result.winner === 'draw' ? 'N' : result.winner === game.color ? 'V' : 'D';
  play(r === 'V' ? 'victory' : r === 'D' ? 'defeat' : 'draw');
  // On garde la partie dans « Parties jouées » pour pouvoir l'analyser (elle ne compte pas dans les scores entre potes).
  if (game.moves.length >= 2 && !game.savedId) {
    const L = BOT_LEVELS[game.level - 1]; const me = state.user.uid; const t = backend.now();
    const doc = {
      players: [me, 'bot'], white: game.color === 'w' ? me : 'bot', black: game.color === 'w' ? 'bot' : me, createdBy: me, bot: true, botLevel: game.level,
      names: { [me]: state.profile.pseudo, bot: `Stockfish niv. ${game.level}` }, emojis: { [me]: state.profile.emoji || '😎' },
      status: 'finished', tc: { id: 'bot', label: `Niveau ${game.level} (${L.name})`, kind: 'free', base: null },
      moves: game.fen0 === new Chess().fen() ? game.moves : game.moves, fen: chessAt(game.moves.length).fen(), clocks: { w: null, b: null }, result,
      createdAt: game.startedAt || t, startedAt: game.startedAt || t, finishedAt: t, lastMoveAt: t, analysis: null, startFen: game.fen0 === new Chess().fen() ? null : game.fen0,
    };
    try { game.savedId = await backend.add('games', doc); save(game); } catch (e) { console.warn(e); }
  }
  showEnd();
}

function showEnd() {
  const r = game.result.winner === 'draw' ? 'N' : game.result.winner === game.color ? 'V' : 'D';
  const reason = { mat: 'par échec et mat', abandon: 'par abandon', pat: 'par pat', 'matériel insuffisant': 'matériel insuffisant', 'répétition': 'par répétition', 'règle des 50 coups': 'règle des 50 coups' }[game.result.reason] || '';
  openModal(`<div style="font-size:64px;line-height:1.1">${r === 'V' ? '🏆' : r === 'D' ? '🤖' : '🤝'}</div><h2>${r === 'V' ? 'Victoire !' : r === 'D' ? 'Défaite' : 'Partie nulle'}</h2><p>${reason} · niveau ${game.level}</p>
    ${game.savedId && !game.startFenCustom ? '<button class="btn green" data-act="analyse">🔍 Analyser la partie</button>' : ''}
    <button class="btn" data-act="again">🔁 Rejouer</button>
    ${r === 'V' && game.level < 8 ? `<button class="btn ghost" data-act="up">⬆️ Niveau ${game.level + 1}</button>` : ''}
    <button class="btn ghost" data-act="home">Retour</button>`, {
    onClick: (a, b, close) => {
      close();
      if (a === 'analyse') location.hash = `#/analysis/${game.savedId}`;
      if (a === 'again') startBotGame({ level: game.level, color: game.color });
      if (a === 'up') startBotGame({ level: game.level + 1, color: game.color });
      if (a === 'home') location.hash = '#/';
    },
  });
}
