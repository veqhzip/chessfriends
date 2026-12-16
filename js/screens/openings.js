import { state, avatar, frSan } from '../state.js';
import { OPENINGS, lineMoves } from '../chess/openings.js';
import { openingProgress, reviewList, stagesDone, stageCount, isMastered, toReview } from '../chess/progress.js';
import { OPENING_BY_ID } from '../chess/openings.js';

let root, tab = 'w', detail = null;
export function render(r, params, sub) { root = r; detail = sub === 'detail' ? OPENING_BY_ID[params[0]] : null; if (sub === 'detail' && !detail) { location.hash = '#/openings'; return; } detail ? drawDetail() : draw(); }
export function onData() { detail ? drawDetail() : draw(); }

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
  const o = detail; const p = openingProgress(o);
  const base = o.id === 'londres' ? '1.d4 d5 2.Ff4' : fmtLine(o.base);
  const vrow = v => {
    const n = stageCount(v.id), d = Math.min(stagesDone(v.id), n);
    const st = toReview(v.id) ? '<span class="warn">à revoir</span>' : isMastered(v.id) ? '<span style="color:var(--green);font-weight:800">✓ maîtrisée</span>' : `<span style="color:var(--muted);font-weight:700">étape ${d}/${n}</span>`;
    return `<button class="vrow" data-v="${v.id}"><div class="t"><b>${v.name}</b><code>${fmtFrom(v.line, lineMoves(o.base).length)}</code></div>${st}<span style="color:#94a3b8;font-size:18px">›</span></button>`;
  };
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/openings'">‹</button><div><h2>${o.name}</h2><small>Tu joues les ${o.color === 'w' ? 'Blancs' : 'Noirs'} · ${base}</small></div></div>
  <button class="rev" data-go="${o.id}"><div style="font-size:30px">🎲</div><div><b>Aléatoire</b><small>Toutes les variantes au hasard · ${p.done}/${p.total} maîtrisées</small></div></button>
  ${groupsOf(o).map(gr => gr.vs.length > 1 ? `<div class="vgroup"><div class="vgh"><span>${gr.name}</span><button class="pill" data-go="${o.id}/${gr.key}">🎲 Au hasard</button></div>${gr.vs.map(vrow).join('')}</div>` : `<div class="vgroup single">${vrow(gr.vs[0])}</div>`).join('')}`;
  root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => location.hash = `#/train/${b.dataset.go}`);
  root.querySelectorAll('[data-v]').forEach(b => b.onclick = () => location.hash = `#/train/${o.id}/${b.dataset.v}`);
}

const fmtLine = s => lineMoves(s).map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.` : '') + frSan(m)).join(' ');

function draw() {
  const rev = reviewList().length;
  root.innerHTML = `
  <div class="top"><h1>Ouvertures</h1>${avatar(state.profile, 44)}</div>
  <div class="tabs"><button class="${tab === 'w' ? 'on' : ''}" data-t="w">♙ Blancs</button><button class="${tab === 'b' ? 'on' : ''}" data-t="b">♟ Noirs</button></div>
  ${rev ? `<button class="rev" id="rev"><div style="font-size:30px">🔁</div><div><b>Révision du jour</b><small>${rev} variante${rev > 1 ? 's' : ''} ratée${rev > 1 ? 's' : ''} à rejouer (l'étape ratée)</small></div></button>`
    : `<div class="rev" style="background:var(--chip);box-shadow:none"><div style="font-size:30px">✅</div><div><b>Rien à réviser</b><small>Les variantes ratées apparaîtront ici.</small></div></div>`}
  ${OPENINGS.filter(o => o.color === tab).map(o => {
    const p = openingProgress(o);
    const base = o.id === 'londres' ? '1.d4 d5 2.Ff4' : fmtLine(o.base);
    return `<button class="op" data-o="${o.id}"><div class="h"><b>${o.name}</b>${p.review ? `<span class="warn">${p.review} à revoir</span>` : ''}</div>
      <code>${base}</code><div class="bar"><i style="width:${Math.round(100 * p.stepsDone / p.steps)}%"></i></div>
      <div class="meta"><span>${p.done}/${p.total} variantes maîtrisées · ${p.stepsDone}/${p.steps} étapes</span><span>›</span></div></button>`;
  }).join('')}`;
  root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
  root.querySelectorAll('[data-o]').forEach(b => b.onclick = () => location.hash = `#/opening/${b.dataset.o}`);
  root.querySelector('#rev')?.addEventListener('click', () => location.hash = '#/review');
}
