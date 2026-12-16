import { state, esc, avatar, nameOf, profileOf, TC_ICON, fmtDate } from '../state.js';
import { finishedGames, opponentOf, resultFor, colorOf } from '../chess/game.js';
import { accOf } from '../chess/analysis.js';

let root, filter = 'all';

export function render(r) { root = r; draw(); }
export function onData() { draw(); }

function draw() {
  const all = finishedGames();
  const opps = [...new Set(all.map(g => opponentOf(g)))];
  const kinds = [...new Set(all.map(g => g.tc.kind))];
  const list = all.filter(g => filter === 'all' || opponentOf(g) === filter || g.tc.kind === filter);
  const R = { V: ['Victoire', 'var(--green)'], N: ['Nulle', 'var(--grey)'], D: ['Défaite', 'var(--red)'] };
  root.innerHTML = `
  <div class="top"><h1>Parties jouées</h1>${avatar(state.profile, 44)}</div>
  <div class="chips"><button class="chip ${filter === 'all' ? 'on' : ''}" data-f="all">Toutes</button>
    ${opps.map(u => `<button class="chip ${filter === u ? 'on' : ''}" data-f="${u}">${esc(profileOf(u)?.pseudo || nameOf(u, all.find(g => g.players.includes(u))))}</button>`).join('')}
    ${kinds.map(k => `<button class="chip ${filter === k ? 'on' : ''}" data-f="${k}">${TC_ICON[k]} ${{ blitz: 'Blitz', rapid: 'Rapide', free: 'Sans limite' }[k]}</button>`).join('')}</div>
  ${list.length ? list.map(g => {
    const opp = opponentOf(g); const r = resultFor(g); const acc = (g.analysis ? accOf(g.analysis)[colorOf(g)] : null);
    return `<div class="card" data-g="${g.id}" style="cursor:pointer">${avatar(profileOf(opp) || { pseudo: nameOf(opp, g) })}
      <div class="t"><b>vs ${esc(nameOf(opp, g))}</b><small>${TC_ICON[g.tc.kind]} ${g.tc.kind === 'free' ? 'Libre' : g.tc.label.split(' ')[0]} · ${fmtDate(g.finishedAt)}</small></div>
      <div style="text-align:right;font-size:12px;color:var(--muted);line-height:1.4"><span class="pill" style="background:${R[r][1]};padding:4px 9px">${R[r][0]}</span><br>Précision <b style="font-size:16px;color:var(--ink)">${acc != null ? acc + ' %' : '—'}</b></div></div>`;
  }).join('') : `<div class="empty">Pas encore de partie terminée.</div>`}`;
  root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
  root.querySelectorAll('[data-g]').forEach(b => b.onclick = () => location.hash = `#/analysis/${b.dataset.g}`);
}
