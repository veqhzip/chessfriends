import { state, avatar, frSan } from '../state.js';
import { OPENINGS, lineMoves } from '../chess/openings.js';
import { openingProgress, reviewList, stagesDone, stageCount, isMastered, toReview } from '../chess/progress.js';
import { OPENING_BY_ID, checkCustomLine } from '../chess/openings.js';
import { backend } from '../backend/index.js';
import { Chess } from '../lib/chess.js';
import { Board } from '../ui/board.js';
import { moveSound, play } from '../ui/sounds.js';
import { confirmBox } from '../ui/modal.js';
import { toast, esc, nameOf, fmtDate } from '../state.js';
import { gamesInTheory, openingRecord, plyNum } from '../chess/theory.js';
import { opponentOf } from '../chess/game.js';

let root, tab = 'w', detail = null, editing = null, edBoard = null;
export function render(r, params, sub) {
  root = r; editing = null;
  detail = sub === 'detail' || sub === 'new' ? OPENING_BY_ID[params[0]] : null;
  if ((sub === 'detail' || sub === 'new') && !detail) { location.hash = '#/openings'; return; }
  if (sub === 'new') { editor(); return () => { edBoard && edBoard.destroy(); edBoard = null; }; }
  detail ? drawDetail() : draw();
}
export function onData() { if (editing) return; detail ? drawDetail() : draw(); }

// ---------- Créer sa propre ligne ----------
function editor() {
  const o = detail; editing = { moves: [...lineMoves(o.base)], name: '' };
  const base = lineMoves(o.base).length;
  const n = ((detail.variants.filter(v => v.custom).length) || 0) + 1;
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/opening/${o.id}'">‹</button><div><h2>Ma ligne · ${o.name}</h2><small>Joue les coups des deux camps, puis enregistre</small></div></div>
  <div class="coach"><div class="bot">✏️</div><div style="flex:1"><b>Comment faire</b><small>Joue tes coups <b>et</b> ceux de l'adversaire, jusqu'à ton dernier coup. La ligne s'ajoute à « ${o.name} » et se révise comme les autres.</small></div></div>
  <div class="board-wrap"><div id="board"></div></div>
  <div class="mvbar"><div class="moves" id="moves" style="margin:0 0"></div></div>
  <div class="btns"><button id="undo">↶ Annuler le coup</button><button id="reset">⟲ Recommencer</button></div>
  <div class="box"><h4>Nom de la ligne</h4><input id="nm" class="inp" maxlength="40" placeholder="Ma ligne ${n}" value=""><div id="err" class="err"></div>
    <button class="btn" id="save" style="margin-top:10px">💾 Enregistrer la ligne</button></div>`;
  edBoard = new Board(root.querySelector('#board'), { orientation: o.color, onMove: (f, t, p) => {
    const c = edChess(); let mv; try { mv = c.move({ from: f, to: t, promotion: p }); } catch { return; }
    editing.moves.push(mv.san); moveSound(mv.san); edDraw();
  } });
  root.querySelector('#undo').onclick = () => { if (editing.moves.length > base) { editing.moves.pop(); edDraw(); } };
  root.querySelector('#reset').onclick = () => { editing.moves = editing.moves.slice(0, base); edDraw(); };
  root.querySelector('#save').onclick = async () => {
    const line = editing.moves.join(' ');
    const err = checkCustomLine(o, line);
    if (err) { root.querySelector('#err').textContent = err; play('error'); return; }
    const name = root.querySelector('#nm').value.trim() || `Ma ligne ${n}`;
    const list = [...((state.profile.customLines || {})[o.id] || []), { id: 'c-' + Math.random().toString(36).slice(2, 9), name, line }];
    await backend.update(`users/${state.user.uid}`, { [`customLines.${o.id}`]: list });
    toast('Ligne ajoutée ✓'); editing = null; location.hash = `#/opening/${o.id}`;
  };
  edDraw();
}
function edChess() { const c = new Chess(); for (const m of editing.moves) c.move(m); return c; }
function edDraw() {
  const c = edChess(); const h = c.history({ verbose: true }); const last = h[h.length - 1];
  edBoard.set({ fen: c.fen(), movable: c.turn(), lastMove: last ? [last.from, last.to] : null });
  const base = lineMoves(detail.base).length;
  root.querySelector('#moves').innerHTML = editing.moves.map((m, i) => (i % 2 === 0 ? `<span class="n">${i / 2 + 1}.</span>` : '') + `<span class="mvw ${i % 2 === 0 ? 'w' : 'b'}" style="${i < base ? 'opacity:.55' : ''}">${frSan(m)}</span>`).join('');
  root.querySelector('#moves').scrollLeft = 9999;
  const mine = (c.turn() === 'w' ? 'b' : 'w') === detail.color && editing.moves.length > base;
  root.querySelector('#err').textContent = '';
  root.querySelector('#save').disabled = !(mine && editing.moves.length >= base + 2);
}

// Coups d'une ligne à partir du coup n (ce qui distingue la variante), numérotés correctement.
const fmtFrom = (line, n) => { const ms = lineMoves(line); const out = ms.slice(n, n + 8).map((m, k) => { const i = n + k; return (i % 2 === 0 ? `${i / 2 + 1}.` : k === 0 ? `${(i + 1) / 2}…` : '') + frSan(m); }).join(' '); return out + (ms.length > n + 8 ? ' …' : ''); };

// Groupes de variantes : même nom avant la virgule (ex. « Avance 2.e5, 4.c3 » → « Avance 2.e5 »).
export function groupsOf(o) {
  const g = new Map();
  for (const v of o.variants) { const k = v.name.split(',')[0]; if (!g.has(k)) g.set(k, []); g.get(k).push(v); }
  return [...g.entries()].map(([name, vs], i) => ({ name, vs, key: 'g' + i }));
}

// Écran d'une ouverture : aléatoire, aléatoire dans un groupe, ou une variante précise.
function drawDetail() {
  const o = detail; const p = openingProgress(o); const record = openingRecord(o);
  const base = o.id === 'londres' ? '1.d4 d5 2.Ff4' : fmtLine(o.base);
  const vrow = v => {
    const n = stageCount(v.id), d = Math.min(stagesDone(v.id), n);
    const st = toReview(v.id) ? '<span class="warn">à revoir</span>' : isMastered(v.id) ? '<span style="color:var(--green);font-weight:800">✓ maîtrisée</span>' : `<span style="color:var(--muted);font-weight:700">étape ${d}/${n}</span>`;
    return `<button class="vrow" data-v="${v.id}"><div class="t"><b>${v.custom ? '⭐ ' : ''}${esc(v.name)}</b><code>${fmtFrom(v.line, lineMoves(o.base).length)}</code></div>${st}${v.custom ? `<span class="del" data-del="${v.id}">🗑</span>` : ''}<span style="color:#94a3b8;font-size:18px">›</span></button>`;
  };
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/openings'">‹</button><div><h2>${o.name}</h2><small>Tu joues les ${o.color === 'w' ? 'Blancs' : 'Noirs'} · ${base}</small></div></div>
  <button class="rev" data-go="${o.id}"><div style="font-size:30px">🎲</div><div><b>Aléatoire</b><small>Toutes les variantes au hasard · ${p.done}/${p.total} maîtrisées</small></div></button>
  ${record ? `<div class="box"><h4>Dans tes parties</h4><div style="font-size:13px;line-height:1.5"><b>${record.n}</b> partie${record.n > 1 ? 's' : ''} · <b>${record.V}V ${record.N}N ${record.D}D</b><br>Théorie suivie pendant <b>${record.avg} coup${record.avg > 1 ? "s" : ""}</b> en moyenne</div></div>` : ''}
  ${groupsOf(o).filter(gr => !gr.vs.every(v => v.custom)).map(gr => gr.vs.length > 1 ? `<div class="vgroup"><div class="vgh"><span>${gr.name}</span><button class="pill" data-go="${o.id}/${gr.key}">🎲 Au hasard</button></div>${gr.vs.map(vrow).join('')}</div>` : `<div class="vgroup single">${vrow(gr.vs[0])}</div>`).join('')}
  <div class="vgroup"><div class="vgh"><span>⭐ Mes lignes</span></div>
    ${o.variants.filter(v => v.custom).map(vrow).join('') || '<div style="font-size:12px;color:var(--muted);padding:2px 4px 8px">Tu joues une suite qui n\'est pas dans l\'appli ? Ajoute-la ici.</div>'}
    <button class="btn ghost" id="addline" style="margin:6px 0 4px">➕ Ajouter ma propre ligne</button></div>`;
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => location.hash = `#/train/${b.dataset.go}`);
  root.querySelectorAll('[data-v]').forEach(b => b.onclick = e => { if (e.target.closest('[data-del]')) return; location.hash = `#/train/${o.id}/${b.dataset.v}`; });
  root.querySelector('#addline').onclick = () => location.hash = `#/opening/${o.id}/new`;
  root.querySelectorAll('[data-del]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    const v = o.variants.find(x => x.id === b.dataset.del);
    if (!(await confirmBox('Supprimer cette ligne ?', esc(v?.name || ''), 'Supprimer', 'Annuler', true))) return;
    const list = ((state.profile.customLines || {})[o.id] || []).filter(x => x.id !== b.dataset.del);
    await backend.update(`users/${state.user.uid}`, { [`customLines.${o.id}`]: list }); toast('Ligne supprimée');
  });
}

const fmtLine = s => lineMoves(s).map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.` : '') + frSan(m)).join(' ');

// « Vu dans tes parties » : mes dernières parties où la théorie a été quittée, avec un bouton pour réviser.
function fromGames() {
  const seen = new Set();
  const xs = gamesInTheory(t => t.o.color === tab && (t.status === 'me' || t.status === 'opp'))
    .filter(({ t }) => { const k = t.o.id + t.k + t.played; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  if (!xs.length) return '';
  return `<div class="vgroup"><div class="vgh"><span>🔎 Vu dans tes parties</span></div>${xs.map(({ g, t }) => {
    const n = esc(nameOf(opponentOf(g), g)); const pl = plyNum(t.k);
    return `<div class="vrow"><div class="t" data-see="${g.id}/${t.k}" style="cursor:pointer"><b>${esc(t.o.name)} · vs ${n}</b><span style="color:var(--muted);line-height:1.35">${t.status === 'me' ? `Tu as joué <b class="il">${pl}${frSan(t.played)}</b>, la théorie dit <b class="il">${frSan(t.book)}</b>` : `${n} est sorti de tes lignes avec <b class="il">${pl}${frSan(t.played)}</b>`} · ${fmtDate(g.finishedAt)}</span></div><button class="pill" data-rv="${t.o.id}/${t.v.id}">Réviser</button></div>`;
  }).join('')}</div>`;
}

function draw() {
  const rev = reviewList().length;
  root.innerHTML = `
  <div class="top"><h1>Ouvertures</h1>${avatar(state.profile, 44)}</div>
  <div class="tabs"><button class="${tab === 'w' ? 'on' : ''}" data-t="w">♙ Blancs</button><button class="${tab === 'b' ? 'on' : ''}" data-t="b">♟ Noirs</button></div>
  ${rev ? `<button class="rev" id="rev"><div style="font-size:30px">🔁</div><div><b>Révision du jour</b><small>${rev} variante${rev > 1 ? 's' : ''} ratée${rev > 1 ? 's' : ''} à rejouer (l'étape ratée)</small></div></button>`
    : `<div class="rev" style="background:var(--chip);box-shadow:none"><div style="font-size:30px">✅</div><div><b>Rien à réviser</b><small>Les variantes ratées apparaîtront ici.</small></div></div>`}
  ${fromGames()}
  ${OPENINGS.filter(o => o.color === tab).map(o => {
    const p = openingProgress(o);
    const base = o.id === 'londres' ? '1.d4 d5 2.Ff4' : fmtLine(o.base);
    return `<button class="op" data-o="${o.id}"><div class="h"><b>${o.name}</b>${p.review ? `<span class="warn">${p.review} à revoir</span>` : ''}</div>
      <code>${base}</code><div class="bar"><i style="width:${Math.round(100 * p.stepsDone / p.steps)}%"></i></div>
      <div class="meta"><span>${p.done}/${p.total} variantes maîtrisées · ${p.stepsDone}/${p.steps} étapes</span><span>›</span></div></button>`;
  }).join('')}`;
  root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
  root.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => location.hash = `#/train/${b.dataset.rv}`);
  root.querySelectorAll('[data-see]').forEach(b => b.onclick = () => location.hash = `#/analysis/${b.dataset.see}`);
  root.querySelectorAll('[data-o]').forEach(b => b.onclick = () => location.hash = `#/opening/${b.dataset.o}`);
  root.querySelector('#rev')?.addEventListener('click', () => location.hash = '#/review');
}
