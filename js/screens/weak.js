// Écran « Mes points faibles ».
import { esc, nameOf, fmtDate, moveLabel } from '../state.js';
import { opponentOf, colorOf } from '../chess/game.js';
import { report, MIN_GAMES } from '../chess/weak.js';
import { myPuzzles } from './puzzles.js';
import { startBotGame, lastLevel } from './bot.js';

let root, timer, last = '';
export function render(r) { root = r; last = ''; root.innerHTML = head() + '<div class="skel"></div><div class="skel"></div>'; timer = setTimeout(draw, 60); return () => clearTimeout(timer); }
export function onData() { clearTimeout(timer); timer = setTimeout(draw, 400); }

const head = (sub = '') => `<div class="back"><button onclick="location.hash='#/stats'">‹</button><div><h2>🎯 Mes points faibles</h2><small>${sub || 'Où tu perds tes points'}</small></div></div>`;
const NAMES = { open: ['Ouverture', '📖', '10 premiers coups'], mid: ['Milieu de partie', '⚔️', 'le gros de la bataille'], end: ['Finale', '👑', 'quand il reste peu de pièces'] };
const f1 = x => x.toFixed(1).replace('.', ',');

function advice(r) {
  const out = []; const w = r.weakest;
  if (r.time.issue) {
    out.push({ ic: '⏱️', t: 'Tu manques de temps', d: r.time.flagged ? `Tu as perdu ${r.time.flagged} partie${r.time.flagged > 1 ? 's' : ''} sur ${r.time.timed} à la pendule. Joue tes 10 premiers coups vite (c'est de la théorie) et prends une cadence avec un ajout de 2 à 5 s par coup.`
      : `Pendule basse, tu perds ${f1(r.time.low.avg)} % de chances par coup au lieu de ${f1(r.time.ok.avg)} %. Garde du temps pour la fin, ou joue avec un ajout de 2 à 5 s par coup.` });
  }
  if (w === 'open') out.push({ ic: '📖', t: 'Travaille tes ouvertures', d: r.worstOp ? `C'est la <b>${esc(r.worstOp.o.name)}</b> qui te coûte le plus. Révise-la deux ou trois fois cette semaine.` : 'Sors tes pièces, roque avant le 10e coup, et révise tes lignes.', b: r.worstOp ? ['Réviser', `#/opening/${r.worstOp.o.id}`] : ['Mes ouvertures', '#/openings'] });
  if (w === 'mid') out.push({ ic: '⚔️', t: 'Vérifie avant de lâcher la pièce', d: 'Avant chaque coup, regarde les échecs, les prises et les menaces de ton adversaire. Tes propres erreurs sont le meilleur entraînement.', b: myPuzzles().length ? ['Faire mes exercices', '#/puzzles'] : null });
  if (w === 'end') out.push({ ic: '👑', t: 'Entraîne tes finales', d: 'En finale, sors ton roi et pousse tes pions passés. Rejoue contre l\'ordi la finale où tu as perdu le plus.', b: r.phases.end.worst ? ['Rejouer cette finale', 'bot'] : null });
  if (r.winning >= 3 && r.thrown.length / r.winning >= .34) out.push({ ic: '🎁', t: 'Conclus tes parties gagnées', d: `Tu as eu une position gagnante dans ${r.winning} parties et tu n'en as pas gagné ${r.thrown.length}. Quand tu as l'avantage, échange les pièces et évite les complications.`, b: ['Voir la dernière', `#/analysis/${r.thrown[0].id}`] });
  return out;
}

function draw() {
  const r = report();
  let html;
  if (!r.ready) html = head() + `<div class="empty">Il me faut au moins ${MIN_GAMES} parties analysées contre des potes (5 coups ou plus).<br><b>${r.n}/${MIN_GAMES}</b> pour l'instant${r.waiting ? ` · ${r.waiting} en cours d'analyse` : ''}.</div>`;
  else {
    const max = Math.max(...Object.values(r.phases).map(p => p.avg), .1);
    const bar = k => { const p = r.phases[k], [n, ic, d] = NAMES[k]; const weak = k === r.weakest;
      return `<div class="wk${weak ? ' on' : ''}"><div class="wt"><b>${ic} ${n}</b>${weak ? '<span class="warn">point faible</span>' : ''}<span class="wp">${p.moves ? p.share + ' %' : '—'}</span></div>
        <div class="bar"><i style="width:${Math.round(100 * p.avg / max)}%;background:${weak ? '#ff8a3d' : 'var(--green)'}"></i></div>
        <small>${p.moves ? `${f1(p.avg)} % de chances perdues par coup · ${p.bad} gaffe${p.bad > 1 ? 's' : ''}` : `aucun coup joué ici`} <span style="opacity:.7">(${d})</span></small></div>`; };
    const w = r.weakest && r.phases[r.weakest].worst; const T = r.time;
    const adv = advice(r);
    html = head(`Tes ${r.n} dernières parties analysées`) + `
    <div class="box"><h4>Part des points perdus par phase</h4>${['open', 'mid', 'end'].map(bar).join('')}</div>
    <div class="box"><h4>⏱️ Temps</h4><div style="font-size:14px;line-height:1.45">${!T.timed ? 'Aucune partie avec pendule.' : `${T.flagged ? `<b>${T.flagged}</b> défaite${T.flagged > 1 ? 's' : ''} au temps sur ${T.timed} partie${T.timed > 1 ? 's' : ''} avec pendule.` : `Aucune défaite au temps sur ${T.timed} partie${T.timed > 1 ? 's' : ''}. 👍`}${T.low.moves >= 10 ? ` Pendule basse : <b>${f1(T.low.avg)} %</b> perdus par coup (sinon ${f1(T.ok.avg)} %).` : T.measured ? '' : ' <span style="color:var(--muted)">Le détail coup par coup arrive avec tes prochaines parties.</span>'}`}</div></div>
    ${adv.length ? `<div class="box"><h4>Mon conseil</h4>${adv.map((a, i) => `<div class="adv"><div style="font-size:26px">${a.ic}</div><div><b>${a.t}</b><small>${a.d}</small>${a.b ? `<button class="pill" data-adv="${i}" style="margin-top:8px">${a.b[0]}</button>` : ''}</div></div>`).join('')}</div>` : ''}
    ${w && w.loss > 10 ? `<button class="card" id="worst" style="width:calc(100% - 32px);text-align:left"><div class="ico" style="width:38px;height:38px;background:#e5484d">??</div><div class="t"><b>Ton coup le plus cher : ${moveLabel(w.ply, w.g.moves[w.ply])}</b><small>vs ${esc(nameOf(opponentOf(w.g), w.g))} · ${fmtDate(w.g.finishedAt)} · de ${Math.round(w.before)} % à ${Math.round(w.after)} % de chances de gain</small></div><span style="color:#94a3b8;font-size:20px">›</span></button>` : ''}`;
    if (html !== last) {
      last = html; root.innerHTML = html;
      root.querySelectorAll('[data-adv]').forEach(b => b.onclick = () => { const to = adv[+b.dataset.adv].b[1]; if (to !== 'bot') { location.hash = to; return; } const x = r.phases.end.worst; startBotGame({ level: Math.max(lastLevel(), 4), color: colorOf(x.g), fen: x.fen }); });
      root.querySelector('#worst')?.addEventListener('click', () => location.hash = `#/analysis/${w.g.id}/${w.ply}`);
    }
    return;
  }
  if (html !== last) { last = html; root.innerHTML = html; }
}
