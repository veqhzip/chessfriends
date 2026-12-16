// Bilan de partie façon chess.com : précision et types de coups pour les deux joueurs.
import { state, esc, avatar, nameOf, profileOf } from '../state.js';
import { colorOf, opponentOf } from '../chess/game.js';
import { CLASSES, ANALYSIS_VERSION, accOf } from '../chess/analysis.js';

const KEYS = ['brilliant', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];

export function reviewHtml(g, progress = 0) {
  const a = g.analysis && g.analysis.v === ANALYSIS_VERSION ? g.analysis : null;
  if (!a) return `<div class="rv-wait"><span class="spin"></span> Bilan de la partie… ${Math.round(progress * 100)} %<div class="bar"><i style="width:${Math.round(progress * 100)}%"></i></div></div>`;
  const me = state.user.uid; const opp = opponentOf(g);
  const myCol = colorOf(g) || 'w'; const opCol = myCol === 'w' ? 'b' : 'w';
  const count = (k, col) => a.classes.filter((x, j) => x === k && (j % 2 === 0 ? 'w' : 'b') === col).length;
  const head = (uid, p) => `<div class="rv-p">${avatar(p || { pseudo: nameOf(uid, g) }, 34)}<b>${esc(nameOf(uid, g))}</b></div>`;
  const accBox = col => `<span class="rv-acc ${col}">${accOf(a)[col] ?? '—'}</span>`;
  return `<div class="rv">
    <div class="rv-row rv-top">${head(me, state.profile)}<span></span>${head(opp, profileOf(opp))}</div>
    <div class="rv-row"><div>${accBox(myCol)}</div><span class="rv-lbl">Précision</span><div>${accBox(opCol)}</div></div>
    ${KEYS.map(k => { const K = CLASSES[k]; const m = count(k, myCol), o = count(k, opCol);
      return `<div class="rv-row"><b style="color:${m ? K.color : 'var(--muted)'}">${m}</b><span class="rv-lbl"><i style="background:${K.color}">${K.sym}</i>${K.short}</span><b style="color:${o ? K.color : 'var(--muted)'}">${o}</b></div>`; }).join('')}
  </div>`;
}
