import { backend } from '../backend/index.js';
import { state, esc, avatar, nameOf, profileOf, fmtClock, settings, TC_ICON, frSan, toast } from '../state.js';
import {
  gamePath, chessFromMoves, makeMove, prepareMove, replayGame, revealMoves, castleMoves, needsPick, pickHidden, pickField, isVariant, vState, moveColors, prepareVariantMove, unmask, settleHidden, endUnsure, moveText, FUN_BY_ID, checksGiven, HILL, colorOf, opponentOf, turnOf, remaining, safeClaimTimeout, resign,
  offerDraw, answerDraw, requestUndo, answerUndo, pauseGame, setReady, rematch, acceptGame, declineGame, resultFor,
} from '../chess/game.js';
import { Board } from '../ui/board.js';
import { Chess } from '../lib/chess.js';
import { play, buzz, moveSound } from '../ui/sounds.js';
import { openModal, confirmBox } from '../ui/modal.js';
import { reviewHtml } from '../ui/review.js';
import { shareGame } from '../ui/share.js';
import { analyzeGame, ANALYSIS_VERSION } from '../chess/analysis.js';
import { toFen as vToFen, legalMoves as vLegalMoves, sqName, inCheck as vInCheck } from '../chess/variants.js';

const REACTS = ['😂', '😱', '🔥', '👏', '🤔', 'GG'];
let lastReact = 0, reactWait = 0, lastRoulette = null;
let told = new Set();
let viewPly = null, endEl = null, endProg = 0;
let root, g, board, unsub, tick, gameId, lastLen = -1, lastStatus = null, endShown = false, cd = null, myColor, premove = null;

export function render(r, [id]) {
  told = new Set(); root = r; gameId = id; g = null; lastRoulette = null; viewPly = null; lastReact = 0; endEl = null; endProg = 0; lastLen = -1; lastStatus = null; endShown = false; premove = null;
  root.innerHTML = `<div style="padding:40px;text-align:center"><span class="spin"></span></div>`;
  unsub = backend.watch(gamePath(id), doc => { if (!doc) { root.innerHTML = '<div class="empty" style="margin-top:40px">Partie introuvable.</div>'; return; } onGame(doc); });
  tick = setInterval(onTick, 100);
  document.addEventListener('visibilitychange', onVisible);
  return () => { document.removeEventListener('visibilitychange', onVisible); unsub && unsub(); clearInterval(tick); board && board.destroy(); board = null; state.pauseDiscreet = false; cd && cd.remove(); cd = null; document.querySelector('.modal.endm')?.remove(); };
}
export function onData() { if (g) drawStatic(); }

function onGame(doc) {
  const first = !g;
  g = unmask(doc); myColor = colorOf(g) || 'w';
  state.pauseDiscreet = !!g.pause;
  if (first) layout();
  // Son et vibration quand l'adversaire joue.
  if (lastLen >= 0 && g.moves.length !== lastLen) viewPly = null; // nouveau coup : retour au direct
  if (lastLen >= 0 && g.moves.length > lastLen) {
    moveSound(moveText(g.moves[g.moves.length - 1]));
    if (turnOf(g) === myColor) buzz(40);
    if (pickField(g) === null && g.mode) funToasts();
  }
  // Blitz roulette : bonus / malus de temps du dernier coup.
  if (g.mode === 'roulette' && g.roulette && g.roulette.ply === g.moves.length - 1 && lastRoulette !== g.roulette.ply) {
    lastRoulette = g.roulette.ply; const r = g.roulette; const mine = r.color === myColor;
    if (lastLen >= 0) toast(`🎲 ${mine ? 'Ton temps' : 'Son temps'} : ${r.d > 0 ? '+' : '−'}${Math.abs(r.d)} s`);
  }
  if (lastStatus && lastStatus !== 'finished' && g.status === 'finished') { const r = resultFor(g); play(r === 'V' ? 'victory' : r === 'D' ? 'defeat' : 'draw'); buzz([60, 60, 60]); }
  // Réactions : bulle à côté du joueur qui a réagi.
  if (g.react && g.react.at > lastReact) {
    const fresh = lastReact > 0 || backend.now() - g.react.at < 5000; lastReact = g.react.at;
    if (fresh) showReact(g.react);
  }
  if (pickField(g)) { funToasts(first); settleHidden(g).catch(e => console.warn(e)); }
  lastLen = g.moves.length; lastStatus = g.status;
  if (g.status !== 'active') premove = null;
  drawStatic();
  tryPremove();
}

function layout() {
  root.innerHTML = `
    <div class="back"><button onclick="location.hash='#/'">‹</button><div style="flex:1"><h2 id="title"></h2><small id="sub"></small></div></div>
    <div class="pl" id="opp"></div>
    <div class="board-wrap" id="bw"><div id="board"></div></div>
    <div class="pl" id="me"></div>
    <div id="banners"></div>
    <div class="mvbar"><button id="mv-prev" aria-label="Coup précédent">‹</button><div class="moves" id="moves"></div><button id="mv-next" aria-label="Coup suivant">›</button></div>
    <div class="acts" id="acts">
      <button class="pz" id="b-pause"><i><span class="pzi"></span></i>Pause</button>
      <button id="b-undo"><i>↶</i>Annuler</button>
      <button id="b-draw"><i>½</i>Nulle</button>
      <button class="red" id="b-resign"><i>⚑</i>Abandon</button>
    </div>
    <div class="reacts" id="reacts">${REACTS.map(e => `<button data-r="${e}">${e}</button>`).join('')}</div>`;
  board = new Board(root.querySelector('#board'), { orientation: g.mode === 'racing' ? 'w' : myColor, // course de rois : les deux rois montent, même sens pour tous
    onMove, onPremove: pm => { premove = pm; drawStatic(); }, onTap });
  root.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    if (Date.now() < reactWait || !g) return; reactWait = Date.now() + 1500;
    backend.update(gamePath(g.id), { react: { by: state.user.uid, e: b.dataset.r, at: backend.now() } });
  });
  root.querySelector('#mv-prev').onclick = () => browse(-1);
  root.querySelector('#mv-next').onclick = () => browse(1);
  root.querySelector('#b-pause').onclick = () => { pauseGame(g); };
  root.querySelector('#b-undo').onclick = async () => { await requestUndo(g); toast('Demande envoyée'); };
  root.querySelector('#b-draw').onclick = async () => { if (await confirmBox('Proposer la nulle ?', `${esc(nameOf(opponentOf(g), g))} pourra accepter ou refuser.`, 'Proposer')) { await offerDraw(g); toast('Nulle proposée'); } };
  root.querySelector('#b-resign').onclick = async () => { if (await confirmBox('Abandonner ?', 'La partie sera comptée comme une défaite.', 'Abandonner', 'Continuer', true)) resign(g); };
}

async function onMove(from, to, promo) {
  if (!canPlay()) return;
  const variant = isVariant(g.mode);
  const pm = variant ? prepareVariantMove(g, from, to, promo) : prepareMove(g, from, to, promo); if (!pm) return;
  const view = variant ? { fen: vToFen(pm.pos), vpos: pm.pos } : { fen: pm.c.fen(), vpos: null }; const mv = { san: pm.san };
  if (settings().confirmMove) {
    // Aperçu du coup avant confirmation.
    board.set({ ...view, lastMove: [from, to], movable: null, extraMoves: null });
    const ok = await confirmBox(`Jouer ${frSan(mv.san)}${pm.reveal || pm.king ? ' 👑' : ''} ?`, pm.reveal ? 'Ta dame cachée sera révélée.' : pm.king ? 'Ta dame cachée capture le roi !' : '', 'Jouer', 'Annuler');
    if (!ok) { drawStatic(); return; }
  }
  moveSound(mv.san);
  // Affichage immédiat, puis envoi.
  board.set({ ...view, lastMove: [from, to], movable: null, extraMoves: null });
  lastLen = g.moves.length + 1;
  const res = await sendMove(() => makeMove(g, from, to, promo));
  if (!res) drawStatic();
}

function showReact(r) {
  const row = root.querySelector(r.by === state.user.uid ? '#me' : '#opp'); if (!row) return;
  // Bulle posée au-dessus de l'écran (la ligne du joueur est redessinée à chaque mise à jour).
  const rc = row.getBoundingClientRect();
  const b = document.createElement('div'); b.className = 'rbubble' + (r.e.length > 2 ? ' txt' : ''); b.textContent = r.e;
  b.style.left = (rc.left + 60) + 'px'; b.style.top = (rc.top - 26) + 'px';
  document.body.appendChild(b); if (r.by !== state.user.uid) buzz(20);
  setTimeout(() => b.remove(), 2600);
}

// Cases visibles en brouillard de guerre : nos pièces, toutes les cases qu'elles contrôlent
// (diagonales des pions, cases autour du roi, même si on ne peut pas y aller), et toutes les cases où elles peuvent aller.
function visibleSquares(c, col) {
  const vis = new Set();
  for (const row of c.board()) for (const p of row) if (p && p.color === col) vis.add(p.square);
  // Cases contrôlées (indépendant des clouages, de l'échec ou des cases attaquées par l'adversaire).
  for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) { const sq = f + r; try { if (c.attackers(sq, col).length) vis.add(sq); } catch {} }
  // Avances des pions (une ou deux cases si libres).
  const dir = col === 'w' ? 1 : -1, start = col === 'w' ? 2 : 7;
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== col || p.type !== 'p') continue;
    const f = p.square[0], r = +p.square[1];
    const one = f + (r + dir); if (r + dir < 1 || r + dir > 8) continue;
    vis.add(one);
    if (r === start && !c.get(one)) vis.add(f + (r + 2 * dir));
  }
  // Coups légaux (roque, prise en passant…) : on voit la case d'arrivée et le pion pris en passant.
  const fen = c.fen().split(' '); const mine = fen[1] === col;
  if (!mine) { fen[1] = col; fen[3] = '-'; }
  let ms = []; try { ms = new Chess(fen.join(' ')).moves({ verbose: true }); } catch {}
  for (const m of ms) { vis.add(m.to); if (m.flags.includes('e')) vis.add(m.to[0] + m.from[1]); }
  return [...vis];
}

// Revoir les coups précédents pendant la partie (null = position en direct).
function browse(d) {
  if (!g || g.pause) return;
  const n = g.moves.length; const cur = viewPly == null ? n : viewPly;
  const next = Math.max(0, Math.min(n, cur + d));
  if (next === cur) return;
  if (d > 0) moveSound(moveText(g.moves[next - 1]));
  viewPly = next >= n ? null : next;
  drawStatic();
}

// Choix secret : pion dame cachée, ou pièce piégée.
async function onTap(sq) {
  const f = pickField(g);
  if (!needsPick(g) || !f || g[f]?.[myColor]) return;
  if (f === 'trap') {
    const p = vState(g).pos.b[(sq.charCodeAt(0) - 97) + (+sq[1] - 1) * 8];
    if (!p || p.c !== myColor || p.t === 'k') { toast('Touche une de tes pièces (pas le roi)'); return; }
    const NAMES = { p: 'Le pion', n: 'Le cavalier', b: 'Le fou', r: 'La tour', q: 'La dame' };
    if (await confirmBox(`${NAMES[p.t]} ${sq} sera ta pièce piégée ?`, 'Si ton adversaire la prend, sa pièce explose aussi (sauf si c\'est son roi). Ton choix ne pourra plus changer.', 'Valider', 'Changer')) await pickHidden(g, sq);
    return;
  }
  const p = chessFromMoves(g.moves, g.startFen).get(sq);
  if (!p || p.type !== 'p' || p.color !== myColor) { toast('Touche un de tes pions'); return; }
  if (await confirmBox(`Le pion ${sq} sera ta dame cachée ?`, 'Il joue comme un pion. À tout moment, tu pourras le jouer comme une dame : il sera alors révélé. Ton choix ne pourra plus changer.', 'Valider', 'Changer')) await pickHidden(g, sq);
}

// Envoi d'un coup : si le serveur ne confirme pas vite (réseau faible), on prévient le joueur.
async function sendMove(fn) {
  const t = setTimeout(() => showSending(true), 2000);
  try {
    for (let i = 0; i < 6; i++) {
      try { return await fn(); }
      catch (e) { console.warn(e); showSending(true); await backend.reconnect?.(); await new Promise(r => setTimeout(r, 1500)); }
    }
    toast('⚠️ Coup non envoyé, vérifie ta connexion'); return null;
  } finally { clearTimeout(t); showSending(false); }
}
function showSending(on) {
  let el = document.getElementById('sending');
  if (on && !el) { el = document.createElement('div'); el.id = 'sending'; el.className = 'turn wait'; el.textContent = '📡 Envoi du coup… connexion lente, garde l\'appli ouverte'; root.querySelector('#banners')?.before(el); }
  if (!on && el) el.remove();
}

// Joue le premove dès que c'est notre tour (s'il est encore légal).
async function tryPremove() {
  if (!premove || !canPlay()) return;
  const pm = premove; premove = null;
  if (isVariant(g.mode)) {
    const v = prepareVariantMove(g, pm.from, pm.to, pm.promo || 'q'); if (!v) { drawStatic(); return; }
    moveSound(v.san);
    board.set({ fen: vToFen(v.pos), vpos: v.pos, lastMove: [pm.from, pm.to], movable: null, premovable: null, premove: null, extraMoves: null });
    lastLen = g.moves.length + 1;
    if (!(await sendMove(() => makeMove(g, pm.from, pm.to, pm.promo || 'q')))) drawStatic();
    return;
  }
  const c = chessFromMoves(g.moves, g.startFen);
  let mv; try { mv = c.move({ from: pm.from, to: pm.to, promotion: pm.promo || 'q' }); } catch { drawStatic(); return; }
  moveSound(mv.san);
  board.set({ fen: c.fen(), lastMove: [pm.from, pm.to], movable: null, premove: null });
  lastLen = g.moves.length + 1;
  if (!(await sendMove(() => makeMove(g, pm.from, pm.to, pm.promo || 'q')))) drawStatic();
}

// Annonces du mode Dame cachée pour le dernier coup.
// Chaque annonce n'est faite qu'une fois ; elle peut arriver un instant après le coup (secret confirmé par l'autre téléphone).
function funToasts(silent = false) {
  if (silent) told = new Set();
  const ply = g.moves.length - 1;
  const fresh = (e, late = false) => { const k = `${e.ply}${e.type}`; if (told.has(k)) return false; told.add(k); return !silent && (late || e.ply >= ply - 1); };
  for (const k of [...told]) if (parseInt(k) > ply) told.delete(k); // coup annulé
  if (isVariant(g.mode)) {
    for (const e of vState(g).events) {
      if (!fresh(e)) continue;
      const mine = e.color === myColor;
      if (e.type === 'trap') toast(mine ? '💣 Boum ! C\'était sa pièce piégée : ta pièce a explosé' : '💣 Boum ! Ta pièce piégée a fait exploser sa pièce');
      if (e.type === 'trap-safe') toast(mine ? '💣 C\'était sa pièce piégée, mais ton roi est immunisé' : '💣 Sa pièce piégée a été prise par le roi : pas d\'explosion');
      if (e.type === 'boom') buzz([30, 30, 60]);
    }
    return;
  }
  const ev = replayGame(g.moves, g.hq, g.startFen).events.filter(e => e.type !== 'captured' || e.color === myColor);
  const oc = myColor === 'w' ? 'b' : 'w'; if (g.hqHit?.[oc] != null) ev.push({ type: 'captured', color: oc, ply: g.hqHit[oc] });
  for (const e of ev) {
    if (!fresh(e)) continue;
    const mine = e.color === myColor;
    if (e.type === 'reveal' && !mine) toast(`👑 Dame cachée révélée : c'était le pion ${e.sq} !`);
    if (e.type === 'captured') toast(mine ? '😱 Ta dame cachée a été prise !' : '😈 C\'était sa dame cachée !');
  }
}

function canPlay() {
  return g && g.status === 'active' && !g.pause && !needsPick(g) && turnOf(g) === myColor && colorOf(g) && !(g.resumeAt && backend.now() < g.resumeAt);
}

function captured(color) {
  // Pièces de la couleur `color` qui ont été prises.
  if (isVariant(g.mode)) {
    const cnt = b => { const o = { p: 0, n: 0, b: 0, r: 0, q: 0 }; for (const x of b) if (x && x.c === color && x.t !== 'k') o[x.t]++; return o; };
    const st = cnt(vState(g, []).pos.b), now = cnt(vState(g).pos.b);
    const set = settings().pieces; let html = ''; let val = 0; const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    for (const t of ['q', 'r', 'b', 'n', 'p']) { const n = Math.max(0, st[t] - now[t]); val += n * V[t]; for (let i = 0; i < Math.min(n, 12); i++) html += `<img src="pieces/${set}/${color}${t.toUpperCase()}.svg" style="width:16px;height:16px;margin-right:-5px;vertical-align:-3px">`; if (n > 12) html += `<small style="display:inline;margin-left:6px">×${n}</small>`; }
    return { html, val };
  }
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  if (g.mode) { const rv = replayGame(g.moves, g.hq, g.startFen).events.filter(e => e.type === 'reveal' && e.color === color).length; start.p -= rv; start.q += rv; }
  const c = chessFromMoves(g.moves, g.startFen); const count = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const row of c.board()) for (const sq of row) if (sq && sq.color === color && sq.type !== 'k') count[sq.type]++;
  const set = settings().pieces; let html = ''; let val = 0;
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  for (const t of ['q', 'r', 'b', 'n', 'p']) { const n = Math.max(0, start[t] - count[t]); val += n * V[t]; for (let i = 0; i < n; i++) html += `<img src="pieces/${set}/${color}${t.toUpperCase()}.svg" style="width:16px;height:16px;margin-right:-5px;vertical-align:-3px">`; }
  return { html, val };
}

function playerRow(uid, color, isMe) {
  const p = isMe ? state.profile : profileOf(uid);
  const capt = captured(color === 'w' ? 'b' : 'w'); const theirs = captured(color);
  const adv = capt.val - theirs.val;
  const colName = color === 'w' ? 'Blancs' : 'Noirs';
  const chk = g.mode === 'three-check' ? ` <span class="chk">${'➕'.repeat(Math.min(3, checksGiven(g.moves)[color]))}${'·'.repeat(3 - Math.min(3, checksGiven(g.moves)[color]))}</span>` : '';
  return `${avatar(p || { pseudo: nameOf(uid, g) }, 40)}<div class="t"><b>${esc(nameOf(uid, g))}${chk}</b><small>${colName} ${capt.html || ''} ${adv > 0 ? `<b style="display:inline;font-size:12px">+${adv}</b>` : ''}</small></div><div class="clock" data-clock="${color}"></div>`;
}

function drawStatic() {
  if (!g || !board) return;
  const opp = opponentOf(g);
  root.querySelector('#title').textContent = `vs ${nameOf(opp, g)}`;
  root.querySelector('#sub').textContent = `${g.mode ? FUN_BY_ID[g.mode].icon + ' ' + FUN_BY_ID[g.mode].name + ' · ' : ''}${TC_ICON[g.tc.kind]} ${g.tc.label}${g.tour ? ` · 🏆 ${g.tour.name}` : ''}`;
  root.querySelector('#opp').innerHTML = playerRow(opp, myColor === 'w' ? 'b' : 'w', false);
  root.querySelector('#me').innerHTML = playerRow(state.user.uid, myColor, true);
  if (viewPly != null && (viewPly >= g.moves.length || g.pause)) viewPly = null;
  const reviewing = viewPly != null;
  const variant = isVariant(g.mode);
  if (variant) return drawVariant(reviewing);
  const rep = replayGame(reviewing ? g.moves.slice(0, viewPly) : g.moves, g.hq, g.startFen); const c = rep.c;
  root.querySelector('#bw').classList.toggle('blur', !!g.pause);
  root.querySelector('#bw').classList.toggle('review', reviewing);
  const picking = needsPick(g) && colorOf(g) && !g.hq?.[myColor];
  const canPre = settings().premove && g.status === 'active' && !g.pause && !needsPick(g) && colorOf(g) && turnOf(g) !== myColor;
  if (!canPre && !canPlay()) premove = null;
  const myHq = g.mode === 'hidden-queen' ? (needsPick(g) ? g.hq?.[myColor] : rep.hq[myColor]) : null;
  const badges = {}; if (myHq && myHq !== '?') badges[myHq] = { text: '👑', color: '#f5b301' };
  let extra = canPlay() && myHq && !reviewing ? revealMoves(c, myHq, myColor) : null;
  // Échecs 960 : le roque se joue en posant le roi sur sa tour (ou sur sa case d'arrivée).
  if (g.mode === 'chess960' && canPlay() && !reviewing) extra = castleMoves(c, myColor, rep.rights, rep.homes).flatMap(x => [{ from: x.kingFrom, to: x.rookFrom }, { from: x.kingFrom, to: x.kingTo }]);
  // Brouillard de guerre : on ne voit que les cases que nos pièces atteignent (tout est révélé à la fin).
  const fog = g.mode === 'fog' && g.status === 'active' && colorOf(g) ? visibleSquares(c, myColor) : null;
  const hl = g.mode === 'koth' ? Object.fromEntries(HILL.map(q => [q, 'hill'])) : {};
  const lastVis = rep.last && (!fog || fog.includes(rep.last[1])) ? rep.last : null;
  if (reviewing) board.set({ vpos: null, vmoves: null, fog, highlights: hl, fen: c.fen(), lastMove: lastVis, movable: null, premovable: null, premove: null, badges, extraMoves: null, pickMode: false });
  else board.set({ vpos: null, vmoves: null, fog, highlights: hl, fen: c.fen(), lastMove: lastVis, movable: canPlay() ? myColor : null, premovable: canPre ? myColor : null, premove: canPre ? premove : null, badges, extraMoves: extra, pickMode: picking });
  drawRest(reviewing);
}

// Variantes (moteur maison) : même écran, autre moteur de règles.
function drawVariant(reviewing) {
  const all = vState(g); const rep = reviewing ? vState(g, g.moves.slice(0, viewPly)) : all; const p = rep.pos;
  root.querySelector('#bw').classList.toggle('blur', !!g.pause);
  root.querySelector('#bw').classList.toggle('review', reviewing);
  const f = pickField(g);
  const picking = needsPick(g) && colorOf(g) && !g[f]?.[myColor];
  const canPre = settings().premove && g.status === 'active' && !g.pause && !needsPick(g) && colorOf(g) && turnOf(g) !== myColor && !reviewing;
  if (!canPre && !canPlay() && !reviewing) premove = null;
  const badges = {};
  if (g.mode === 'trap') { const t = needsPick(g) ? (g.trap?.[myColor] === '?' ? null : g.trap?.[myColor]) : (typeof p.trap[myColor] === 'number' ? sqName(p.trap[myColor]) : null); if (t) badges[t] = { text: '💣', color: '#ef4444' }; }
  const play = canPlay() && !reviewing;
  const kingSq = p.b.findIndex(x => x && x.t === 'k' && x.c === p.turn);
  const vpos = { b: p.b, turn: p.turn, checkSq: kingSq >= 0 && vInCheck(p, p.turn, g.mode) ? sqName(kingSq) : null };
  const vmoves = play ? vLegalMoves(p, g.mode).map(m => ({ from: sqName(m.from), to: sqName(m.to), promotion: !!m.promo })) : null;
  board.set({ fog: null, highlights: {}, fen: vToFen(p), vpos, vmoves, vmode: g.mode, vpromoKing: g.mode === 'antichess', lastMove: rep.last, movable: play ? myColor : null, premovable: canPre ? myColor : null, premove: canPre ? premove : null, badges, extraMoves: null, pickMode: picking });
  drawRest(reviewing);
}

function drawRest(reviewing) {
  const opp = opponentOf(g);

  // Liste des coups.
  // Coups blancs sur fond blanc, coups noirs sur fond noir ; le coup affiché est entouré.
  const shown = reviewing ? viewPly : g.moves.length;
  let ml = '';
  const cols = moveColors(g); let num = 0;
  g.moves.forEach((m, i) => { const col = cols[i] || (i % 2 === 0 ? 'w' : 'b'); if (col === 'w' && (i === 0 || cols[i - 1] !== 'w')) ml += `<span class="n">${++num}.</span>`; else if (i === 0) ml += `<span class="n">1…</span>`; const hidden = g.mode === 'fog' && g.status === 'active' && col !== myColor; const t = hidden ? '?' : frSan(moveText(m)) + (m.includes(':') ? '👑' : ''); ml += `<span class="mvw ${col}${i === shown - 1 ? ' cur' : ''}" data-v="${i + 1}">${t}</span>`; });
  const mEl = root.querySelector('#moves'); mEl.innerHTML = ml || '<span style="opacity:.6">Les blancs commencent</span>';
  mEl.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { if (g.pause) return; const v = +x.dataset.v; viewPly = v >= g.moves.length ? null : v; drawStatic(); });
  const curEl = mEl.querySelector('.cur'); if (curEl && reviewing) curEl.scrollIntoView({ block: 'nearest', inline: 'center' }); else mEl.scrollLeft = mEl.scrollWidth;
  root.querySelector('#mv-prev').disabled = !g.moves.length || shown === 0 || !!g.pause;
  root.querySelector('#mv-next').disabled = !reviewing || !!g.pause;
  mEl.classList.toggle('blur', !!g.pause);
  if (g.pause) mEl.style.filter = 'blur(6px)'; else mEl.style.filter = '';

  // Bandeaux : tour, invitations, propositions.
  const me = state.user.uid; let b = '';
  if (g.status === 'invited') {
    b = g.createdBy === me ? `<div class="banner"><div class="t">⏳ En attente que ${esc(nameOf(opp, g))} rejoigne la partie…</div><button class="no" id="cancel">Annuler</button></div>`
      : `<div class="banner"><div class="t">${esc(nameOf(opp, g))} t'invite à jouer</div><button id="acc">Rejoindre</button><button class="no" id="dec">Refuser</button></div>`;
  } else if (g.status === 'declined') b = `<div class="banner"><div class="t">Invitation annulée ou refusée.</div></div>`;
  else if (needsPick(g) && g.mode === 'trap') {
    b = g.trap?.[myColor] ? `<div class="turn wait">💣 En attente que ${esc(nameOf(opp, g))} choisisse sa pièce piégée…</div>`
      : `<div class="banner"><div class="t">💣 Touche la pièce qui sera <b>piégée</b> (pas le roi). ${esc(nameOf(opp, g))} ne saura pas laquelle.</div></div>`;
  } else if (needsPick(g)) {
    b = g.hq?.[myColor] ? `<div class="turn wait">👑 En attente que ${esc(nameOf(opp, g))} choisisse sa dame cachée…</div>`
      : `<div class="banner"><div class="t">👑 Touche le pion qui sera ta <b>dame cachée</b>. ${esc(nameOf(opp, g))} ne saura pas lequel.</div></div>`;
  } else if (g.status === 'active') {
    const second = g.mode === 'marseillais' && g.moves.length && moveColors(g).slice(-1)[0] === turnOf(g);
    if (!g.pause) b += canPlay() || (turnOf(g) === myColor) ? `<div class="turn">${second ? '⚡ À toi : ton 2e coup !' : 'À toi de jouer !'}</div>` : endUnsure(g) ? `<div class="turn wait">⏳ Fin de partie ? Le téléphone de ${esc(nameOf(opp, g))} vérifie son secret…</div>` : `<div class="turn wait">Au tour de ${esc(nameOf(opp, g))}${second ? ' (2e coup)' : ''}…</div>`;
    if (g.drawOffer && g.drawOffer !== me) b += `<div class="banner"><div class="t">½ ${esc(nameOf(opp, g))} propose la nulle</div><button data-ans="draw-y">Accepter</button><button class="no" data-ans="draw-n">Refuser</button></div>`;
    if (g.drawOffer === me) b += `<div class="banner"><div class="t">½ Nulle proposée, en attente…</div></div>`;
    if (g.undoReq && g.undoReq !== me) b += `<div class="banner"><div class="t">↶ ${esc(nameOf(opp, g))} demande d'annuler son coup</div><button data-ans="undo-y">Accepter</button><button class="no" data-ans="undo-n">Refuser</button></div>`;
    if (g.undoReq === me) b += `<div class="banner"><div class="t">↶ Demande d'annulation envoyée…</div></div>`;
  }
  root.querySelector('#banners').innerHTML = b;
  root.querySelector('#cancel')?.addEventListener('click', () => { declineGame(g); location.hash = '#/'; });
  root.querySelector('#acc')?.addEventListener('click', () => acceptGame(g));
  root.querySelector('#dec')?.addEventListener('click', () => { declineGame(g); location.hash = '#/'; });
  root.querySelectorAll('[data-ans]').forEach(x => x.onclick = () => {
    const a = x.dataset.ans;
    if (a.startsWith('draw')) answerDraw(g, a.endsWith('y')); else answerUndo(g, a.endsWith('y'));
  });

  // Boutons.
  const active = g.status === 'active';
  const myMoves = moveColors(g).filter(c => c === myColor).length;
  root.querySelector('#b-pause').disabled = !active || !!g.pause;
  root.querySelector('#b-pause').style.display = g.tc?.perMove ? 'none' : ''; // pas de pause en partie longue
  root.querySelector('#b-undo').disabled = !active || !!g.pause || !myMoves || !!g.undoReq;
  root.querySelector('#b-draw').disabled = !active || !!g.pause || !!g.drawOffer || g.moves.length < 2;
  root.querySelector('#b-resign').disabled = !active || !!g.pause;
  root.querySelector('#acts').style.display = g.status === 'active' ? '' : 'none';
  root.querySelector('#reacts').style.display = g.status === 'active' || g.status === 'finished' ? '' : 'none';

  drawPause();
  if (g.status === 'finished' && !endShown) { endShown = true; showEnd(); }
  updateReview();
  onTick();
}

let pauseBox = null;
function drawPause() {
  if (!g.pause) { pauseBox && pauseBox.remove(); pauseBox = null; return; }
  const me = state.user.uid; const opp = opponentOf(g);
  const who = g.pause.by === me ? 'Tu as mis en pause' : `${esc(nameOf(g.pause.by, g))} a mis en pause`;
  const row = uid => `<div class="rd">${avatar(uid === me ? state.profile : profileOf(uid), 30)}${esc(nameOf(uid, g))}<span style="background:${g.pause.ready?.[uid] ? 'var(--green)' : 'var(--grey)'}">${g.pause.ready?.[uid] ? 'Prêt ✓' : 'En pause'}</span></div>`;
  const html = `<div class="bigico"><span class="pzi" style="font-size:40px"></span></div><h2>Partie en pause</h2><p>${who} · pendules arrêtées<br>Mode discret activé</p>
    ${row(me)}${row(opp)}
    ${g.pause.ready?.[me] ? `<button class="btn ghost" disabled>En attente de ${esc(nameOf(opp, g))}…</button>` : `<button class="btn green" data-act="ready">Je suis prêt</button>`}`;
  if (!pauseBox) {
    const m = openModal(html, { dismiss: false, onClick: a => { if (a === 'ready') setReady(g); } });
    pauseBox = m.el; pauseBox.style.background = 'rgba(5,8,15,.25)';
  } else pauseBox.querySelector('.sheet').innerHTML = html;
}

// Temps écoulé : on vérifie d'abord sur le serveur que le coup adverse n'est pas simplement en retard.
let claimWait = 0, lastResync = 0;
async function checkTimeout(color) {
  claimWait = Date.now() + 2500;
  const r = await safeClaimTimeout(g, color);
  if (r && r !== true && g && r.id === g.id && ((r.moves || []).length !== g.moves.length || r.status !== g.status)) onGame(r);
}

// Filet de sécurité : on relit la partie directement sur le serveur (toutes les 2 s quand on attend
// l'adversaire ou la fin d'une pause). Si le temps réel a décroché, on récupère le coup et on relance la connexion.
const sig = d => JSON.stringify([(d.moves || []).length, d.status, d.pause || null, d.resumeAt || null, d.hq || null, d.trap || null, d.booms || null, d.hqHit || null, d.drawOffer || null, d.undoReq || null]);
let resyncing = false;
async function resync(force = false) {
  if (!g || g.status === 'finished' || g.status === 'declined' || resyncing) return;
  if (document.visibilityState === 'hidden') return;
  const waiting = g.status !== 'active' || g.pause || turnOf(g) !== myColor || (g.resumeAt && backend.now() < g.resumeAt + 1000);
  if (!force && Date.now() - lastResync < (waiting ? 2000 : 6000)) return;
  lastResync = Date.now(); resyncing = true;
  try {
    const fresh = unmask(await backend.refresh(gamePath(gameId)));
    if (!fresh || !g || fresh.id !== g.id || (fresh.moves || []).length < g.moves.length) return;
    if (sig(fresh) !== sig(g)) { onGame(fresh); backend.reconnect?.(); }
  } finally { resyncing = false; }
}
const onVisible = () => { if (document.visibilityState === 'visible') resync(true); };

function onTick() {
  resync();
  if (!g || !root.querySelector('#me')) return;
  const t = backend.now();
  for (const color of ['w', 'b']) {
    const el = root.querySelector(`[data-clock="${color}"]`); if (!el) continue;
    const ms = remaining(g, color, t);
    el.textContent = g.tc.base ? fmtClock(ms) : '∞';
    const running = g.status === 'active' && !g.pause && !needsPick(g) && turnOf(g) === color;
    el.className = 'clock' + (g.pause ? ' off' : running ? (g.tc.base && ms < 20000 ? ' low' : ' on') : '');
    if (running && g.tc.base && ms <= 0 && !(g.resumeAt && t < g.resumeAt) && Date.now() > claimWait) checkTimeout(color);
  }
  // Compte à rebours de 10 s à la reprise.
  if (g.resumeAt && t < g.resumeAt && g.status === 'active') {
    const n = Math.ceil((g.resumeAt - t) / 1000);
    if (!cd) { cd = document.createElement('div'); cd.className = 'countdown'; document.body.appendChild(cd); }
    if (cd.textContent !== String(n)) { cd.textContent = n; }
  } else if (cd) { cd.remove(); cd = null; if (g.status === 'active') drawStatic(); }
}

function updateReview() {
  const se = endEl?.querySelector('#secr'); const f = g && pickField(g);
  if (se && f) {
    const oc = myColor === 'w' ? 'b' : 'w'; const show = v => (!v ? '—' : v === '?' ? '…' : v);
    se.innerHTML = `<p style="margin-top:-4px">${f === 'trap' ? `💣 Sa pièce piégée était en ${show(g.trap?.[oc])} au départ` : `👑 Sa dame cachée était le pion ${show(g.hq?.[oc])}`} · la tienne : ${show(g[f]?.[myColor])}</p>`;
  }
  const el = endEl?.querySelector('#rvbox'); if (!el || !g) return;
  el.innerHTML = reviewHtml(g, endProg);
}

function showEnd() {
  const r = resultFor(g); const opp = opponentOf(g);
  const title = r === 'V' ? 'Victoire !' : r === 'D' ? 'Défaite' : 'Partie nulle';
  const reason = { '3 échecs': 'par 3 échecs ➕', 'roi au centre': 'roi au centre ⛰️', 'roi capturé': 'roi capturé par la dame cachée 👑', mat: 'par échec et mat', abandon: 'par abandon', 'temps écoulé': 'au temps', pat: 'par pat', 'matériel insuffisant': 'matériel insuffisant', 'répétition': 'par répétition', 'règle des 50 coups': 'règle des 50 coups', 'nulle acceptée': 'nulle acceptée' }[g.result.reason] || g.result.reason;
  const winnerUid = r === 'V' ? state.user.uid : r === 'D' ? opp : null;
  const emoji = winnerUid ? (g.emojis?.[winnerUid] || (winnerUid === state.user.uid ? state.profile.emoji : profileOf(winnerUid)?.emoji) || '😎') : '🤝';
  const oppRematch = g.rematchId && state.games.find(x => x.id === g.rematchId && x.createdBy !== state.user.uid);
  const m = openModal(`<div style="font-size:64px;line-height:1.1">${emoji}</div><h2>${title}</h2><p>${reason}${r === 'D' ? ` · ${esc(nameOf(opp, g))} te nargue` : ''}</p><div id="secr"></div>
    ${g.tour ? `<button class="btn" data-act="tour">🏆 Voir le tournoi</button>` : ''}<button class="btn${g.tour ? ' ghost' : ''}" data-act="rematch">${oppRematch ? '🔁 Rejoindre la revanche' : '🔁 Revanche'}</button>
    ${g.mode || g.moves.length < 2 ? '' : '<div id="rvbox"></div><button class="btn green" data-act="analyse">🔍 Voir l\'analyse coup par coup</button>'}
    <button class="btn ghost" data-act="share">📤 Partager la partie</button>
    <button class="btn ghost" data-act="home">Retour au menu</button>`, {
    onClick: async (a, b, close) => {
      if (a === 'share') { shareGame(g); return; }
      close();
      if (a === 'rematch') {
        const fresh = await backend.get(gamePath(g.id));
        if (fresh.rematchId) {
          const rg = await backend.get(gamePath(fresh.rematchId));
          if (rg && rg.status === 'invited' && rg.createdBy !== state.user.uid) await acceptGame(rg);
          location.hash = `#/game/${fresh.rematchId}`;
        } else { const id = await rematch(fresh); toast('Revanche proposée !'); location.hash = `#/game/${id}`; }
      }
      if (a === 'analyse') location.hash = `#/analysis/${g.id}`;
      if (a === 'tour') location.hash = `#/tour/${g.tour.id}`;
      if (a === 'home') location.hash = '#/';
    },
  });
  m.el.classList.add('endm'); endEl = m.el; updateReview();
  if (!g.mode && g.moves.length >= 2) {
    updateReview();
    if (!g.analysis || g.analysis.v !== ANALYSIS_VERSION) analyzeGame(g, p => { endProg = p; updateReview(); }).catch(e => console.warn(e));
  }
}
