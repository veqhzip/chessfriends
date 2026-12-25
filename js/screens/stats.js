import { state, esc, avatar, profileOf, nameOf, TC_ICON, TC_NAME, fmtDate, frSan, moveLabel } from '../state.js';
import { duelStats, finishedGames, opponentOf, colorOf, streakText, chessFromMoves } from '../chess/game.js';
import { brilliantSteps } from '../chess/explain.js';
import { accOf } from '../chess/analysis.js';
import { eloOf } from '../chess/elo.js';
import { puzzlesToDo, myPuzzles } from './puzzles.js';
import { Board } from '../ui/board.js';
import { moveSound } from '../ui/sounds.js';
import { Chess } from '../lib/chess.js';

let root, mode, params, board, timer;
const COL = { V: 'var(--green)', N: 'var(--grey)', D: 'var(--red)' };

export function render(r, p, sub) {
  root = r; mode = sub || 'stats'; params = p; draw();
  return () => { board && board.destroy(); board = null; clearTimeout(timer); };
}
export function onData() { if (mode !== 'brilliant') draw(); }

function draw() {
  if (mode === 'duel') return drawDuel(params[0]);
  if (mode === 'brilliants') return drawBrilliants();
  if (mode === 'brilliant') return drawBrilliant(params[0], +params[1]);
  drawStats();
}

const stk = (v, n, d) => { const t = v + n + d || 1; return `<div class="stk"><i style="width:${100 * v / t}%;background:var(--green)"></i><i style="width:${100 * n / t}%;background:var(--grey)"></i><i style="width:${100 * d / t}%;background:var(--red)"></i></div>`; };

export function myBrilliants() {
  const out = [];
  for (const g of finishedGames()) {
    const a = g.analysis; if (!a) continue;
    for (const b of a.brill || []) if (b.color === colorOf(g)) out.push({ g, b });
  }
  return out;
}

function favOpening() {
  const cnt = {};
  for (const g of finishedGames()) { const n = g.analysis?.book?.split(' · ')[0]; if (n) cnt[n] = (cnt[n] || 0) + 1; }
  const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0].replace(/^(Partie|Défense|Système de) /, '').replace(/^de /, '') : '—';
}

function drawStats() {
  const s = duelStats(null);
  const accs = finishedGames().map(g => (g.analysis ? accOf(g.analysis)[colorOf(g)] : null)).filter(x => x != null);
  const accAvg = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null;
  const opps = [...new Set([...(state.profile.friends || []), ...finishedGames().map(g => opponentOf(g))])];
  const br = myBrilliants();
  // Classement du groupe (toi + tes potes), par Elo.
  const group = [state.profile, ...(state.profile.friends || []).map(u => profileOf(u)).filter(Boolean)].filter((p, i, a) => a.findIndex(x => x.uid === p.uid) === i);
  group.sort((a, b) => eloOf(b) - eloOf(a));
  const medal = i => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  const nbPuz = myPuzzles().length, todo = puzzlesToDo();
  root.innerHTML = `
  <div class="top"><h1>Mes stats</h1>${avatar(state.profile, 44)}</div>
  <div class="box"><h4>🏆 Classement du groupe</h4>
    ${group.map((p, i) => `<div class="rank${p.uid === state.user.uid ? ' me' : ''}"><span class="m">${medal(i)}</span>${avatar(p, 30)}<span class="nm">${esc(p.pseudo || '…')}</span><b>${eloOf(p)}</b></div>`).join('')}
    <div class="leg" style="margin-top:6px"><span>Elo · tout le monde démarre à 1200</span><span>Parties entre potes</span></div></div>
  <button class="big alt" id="puz" style="margin-top:0;margin-bottom:12px;position:relative"><div class="ic">🧩</div><div style="flex:1"><b>Exercices</b><small>${nbPuz ? (todo ? `${todo} à faire · tirés de tes grosses erreurs` : 'Tout est fait 🎉') : 'Tes grosses erreurs deviendront des exercices'}</small></div>${todo ? `<span class="nbadge big-b">${todo}</span>` : ''}</button>
  <button class="card" id="weak" style="width:calc(100% - 32px);text-align:left;margin-bottom:12px"><div style="font-size:30px">🎯</div><div class="t"><b>Mes points faibles</b><small>Où tu perds tes points, et quoi travailler</small></div><span style="color:#94a3b8;font-size:20px">›</span></button>
  <div class="box"><h4>Toutes tes parties · ${s.total}</h4>
    <div class="big3"><div><b style="color:var(--green)">${s.V}</b><span>Victoires</span></div><div><b style="color:var(--grey)">${s.N}</b><span>Nulles</span></div><div><b style="color:var(--red)">${s.D}</b><span>Défaites</span></div></div>
    ${stk(s.V, s.N, s.D)}<div class="leg"><span>${s.total ? Math.round(100 * s.V / s.total) : 0} % de victoires</span><span>Précision moy. <b>${accAvg != null ? accAvg + ' %' : '—'}</b></span></div></div>
  <div class="box"><h4>Par pote</h4>
    ${opps.length ? opps.map(u => { const d = duelStats(u); const pct = d.total ? Math.round(100 * d.V / d.total) : 0; return `<button class="du" data-duel="${u}">${avatar(profileOf(u), 34)}<div class="t">${esc(profileOf(u)?.pseudo || nameOf(u, d.games[0]))}<small>${d.total} partie${d.total > 1 ? 's' : ''} · ${d.V}V ${d.N}N ${d.D}D</small></div><span class="pct" style="color:${pct >= 50 ? 'var(--green)' : 'var(--red)'}">${d.total ? pct + ' %' : '—'}</span><span style="color:#94a3b8">›</span></button>`; }).join('') : '<div style="font-size:13px;color:var(--muted)">Ajoute un pote depuis l\'écran Jouer.</div>'}
  </div>
  <div class="box"><h4>Tes records</h4><div class="rec">
    <div><b>${s.best}</b>Meilleure série</div>
    <button id="br" style="cursor:pointer;color:var(--muted)"><b style="color:#1bb5ad">!! ${br.length}</b>Coups brillants ›</button>
    <div><b style="font-size:${favOpening().length > 10 ? 13 : 17}px">${esc(favOpening())}</b>Ouverture fétiche</div></div></div>`;
  root.querySelectorAll('[data-duel]').forEach(b => b.onclick = () => location.hash = `#/duel/${b.dataset.duel}`);
  root.querySelector('#br').onclick = () => location.hash = '#/brilliants';
  root.querySelector('#weak').onclick = () => location.hash = '#/weak';
  root.querySelector('#puz').onclick = () => location.hash = '#/puzzles';
}

function drawDuel(uid) {
  const d = duelStats(uid); const p = profileOf(uid);
  const name = p?.pseudo || nameOf(uid, d.games[0]);
  const since = d.games.length ? fmtDate(d.games[d.games.length - 1].finishedAt) : null;
  const row = (label, o) => `<tr><td>${label}</td><td>${o.V}</td><td>${o.N}</td><td>${o.D}</td></tr>`;
  root.innerHTML = `
  <div class="back"><button onclick="history.length>1?history.back():location.hash='#/stats'">‹</button><div><h2>${esc(state.profile.pseudo)} vs ${esc(name)}</h2><small>${d.total} partie${d.total > 1 ? 's' : ''}${since ? ' depuis ' + (since.startsWith('auj') ? "aujourd'hui" : since === 'hier' ? 'hier' : 'le ' + since) : ''}</small></div></div>
  <div class="vs">${avatar(state.profile, 52)}<div class="sc">${d.V} – ${d.D}<small>+ ${d.N} nulle${d.N > 1 ? 's' : ''}</small></div>${avatar(p, 52)}</div>
  <div class="box">${stk(d.V, d.N, d.D)}<div class="leg"><span>Série en cours : <b>${streakText(d.streak)}</b></span><span>Meilleure : <b>${d.best}</b></span></div></div>
  <div class="box"><h4>${Math.min(10, d.total)} dernières parties</h4>${d.last.length ? `<div class="dots">${d.last.map(r => `<span style="background:${COL[r]}">${r}</span>`).join('')}</div><div class="leg" style="margin-top:5px"><span>← la plus récente</span></div>` : '<div style="font-size:13px;color:var(--muted)">Aucune partie pour l\'instant.</div>'}</div>
  <div class="box"><h4>Par couleur et par cadence</h4><table class="tb">
    <tr class="hd"><td></td><td style="color:var(--green)">V</td><td>N</td><td style="color:var(--red)">D</td></tr>
    ${row('♙ Avec les Blancs', d.byColor.w)}${row('♟ Avec les Noirs', d.byColor.b)}
    ${['blitz', 'rapid', 'free', 'corr'].filter(k => d.byTc[k]).map(k => row(`${TC_ICON[k]} ${TC_NAME[k]}`, d.byTc[k])).join('')}
  </table></div>
  ${(() => { const f = duelStats(uid, true); return f.total ? `<div class="box"><h4>🎉 Modes Fun</h4>${stk(f.V, f.N, f.D)}<div class="leg"><span><b>${f.V}V ${f.N}N ${f.D}D</b> en ${f.total} partie${f.total > 1 ? 's' : ''}</span><span>Série : <b>${streakText(f.streak)}</b></span></div></div>` : ''; })()}
  <button class="btn" onclick="location.hash='#/new/${uid}'">⚔️ Défier ${esc(name)}</button>`;
}

function drawBrilliants() {
  const list = myBrilliants();
  root.innerHTML = `
  <div class="back"><button onclick="history.length>1?history.back():location.hash='#/stats'">‹</button><div><h2>Mes coups brillants</h2></div></div>
  <div class="hero"><b>!! ${list.length}</b><span>coup${list.length > 1 ? 's' : ''} brillant${list.length > 1 ? 's' : ''} depuis le début.<br>${list.length ? 'Touche-en un pour le revoir.' : 'Sacrifie une pièce au bon moment pour en décrocher un !'}</span></div>
  ${list.map(({ g, b }) => {
    const what = { q: 'de la Dame', r: 'de la Tour', b: 'du Fou', n: 'du Cavalier' }[b.piece] || '';
    const mate = b.afterCapture?.mate != null;
    return `<div class="card" data-b="${g.id}/${b.ply}" style="cursor:pointer"><div class="ico" style="width:38px;height:38px;background:#1bb5ad;font-size:15px">!!</div>
      <div class="t"><b class="mono">${moveLabel(b.ply, b.san)}</b><small>Sacrifice ${what}${mate ? ' · mène au mat' : ''}</small><small>vs ${esc(nameOf(opponentOf(g), g))} · ${TC_ICON[g.tc.kind]} ${g.tc.label.split(' ')[0]} · ${fmtDate(g.finishedAt)}</small></div><span style="color:#94a3b8;font-size:20px">›</span></div>`;
  }).join('')}`;
  root.querySelectorAll('[data-b]').forEach(c => c.onclick = () => location.hash = `#/brilliant/${c.dataset.b}`);
}

function drawBrilliant(gid, ply) {
  const g = state.games.find(x => x.id === gid);
  const b = g?.analysis?.brill?.find(x => x.ply === ply);
  if (!g || !b) { root.innerHTML = '<div class="empty" style="margin-top:40px">Coup introuvable.</div>'; return; }
  const opp = opponentOf(g);
  const steps = brilliantSteps(b, esc(nameOf(opp, g)), esc(state.profile.pseudo), true);
  root.innerHTML = `
  <div class="back"><button onclick="history.length>1?history.back():location.hash='#/brilliants'">‹</button><div><h2>${moveLabel(ply, b.san)} !!</h2><small>vs ${esc(nameOf(opp, g))} · ${TC_ICON[g.tc.kind]} ${g.tc.label} · ${fmtDate(g.finishedAt)}</small></div></div>
  <div class="board-wrap"><div id="board"></div></div>
  <div class="steps"><div class="who"><div class="bot" style="width:32px;height:32px;font-size:17px">🎓</div><b style="font-size:15px">Le coach t'explique</b></div>
    ${steps.map((s, i) => `<button class="st2 ${i === 0 ? 'cur' : ''}" data-s="${i}"><span class="n2">${i + 1}</span><span>${s}</span></button>`).join('')}</div>
  <button class="btn" id="replay">▶ Rejouer la combinaison</button>
  <button class="btn ghost" onclick="location.hash='#/analysis/${gid}/${ply}'">🔍 Voir dans l'analyse</button>`;
  board = new Board(root.querySelector('#board'), { orientation: colorOf(g) });
  root.querySelector('#board').classList.add('sm');
  const base = chessFromMoves(g.moves.slice(0, ply + 1));
  const show = (c, last, extra = {}) => board.set({ fen: c.fen(), lastMove: last ? [last.from, last.to] : null, movable: null, ...extra });
  const hist = base.history({ verbose: true }); const lm = hist[hist.length - 1];
  show(base, lm, { badges: { [lm.to]: { text: '!!', color: '#1bb5ad' } } });
  const setCur = i => root.querySelectorAll('.st2').forEach(x => x.classList.toggle('cur', +x.dataset.s === i));
  root.querySelectorAll('[data-s]').forEach(x => x.onclick = () => {
    clearTimeout(timer); const i = +x.dataset.s; setCur(i);
    if (i === 0) show(base, lm, { badges: { [lm.to]: { text: '!!', color: '#1bb5ad' } } });
    else if (i === 1) playLine([b.captureSan, ...b.punish]);
    else if (b.reply && !b.replyIsCapture) playLine([b.reply]);
  });
  root.querySelector('#replay').onclick = () => { setCur(1); playLine([b.captureSan, ...b.punish]); };

  function playLine(sans) {
    clearTimeout(timer);
    const c = new Chess(base.fen()); show(c, lm);
    let k = 0;
    const next = () => {
      if (k >= sans.length) return;
      let mv; try { mv = c.move(sans[k]); } catch { return; }
      k++; moveSound(mv.san); show(c, mv); timer = setTimeout(next, 900);
    };
    timer = setTimeout(next, 700);
  }
}
