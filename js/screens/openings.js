import { state, avatar, frSan } from '../state.js';
import { OPENINGS, lineMoves } from '../chess/openings.js';
import { openingProgress, reviewList } from '../chess/progress.js';

let root, tab = 'w';
export function render(r) { root = r; draw(); }
export function onData() { draw(); }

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
  root.querySelectorAll('[data-o]').forEach(b => b.onclick = () => location.hash = `#/train/${b.dataset.o}`);
  root.querySelector('#rev')?.addEventListener('click', () => location.hash = '#/review');
}
