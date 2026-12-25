// Écrans des tournois : liste + création, et détail (classement, calendrier).
import { state, esc, avatar, profileOf, toast, TIME_CONTROLS, TC_ICON, fmtDate } from '../state.js';
import { myTours, tourById, pairings, resultOf, standings, tourName, myTodo, createTour, endTour, deleteTour, playPairing, myTourGame } from '../chess/tour.js';
import { openModal, confirmBox } from '../ui/modal.js';

let root, id = null, ended = null;
export function render(r, params, sub) { root = r; id = sub === 'one' ? params[0] : null; ended = null; draw(); }
export function onData() { draw(); }

const pts = v => String(v).replace('.5', '½').replace(/^0½/, '½');
const tcLabel = t => { const c = TIME_CONTROLS.find(x => x.id === t.tc) || TIME_CONTROLS[1]; return `${TC_ICON[c.kind]} ${c.label}${t.inc && !c.perMove && c.base ? ` + ${t.inc / 1000} s` : ''}`; };

export function tourCard(t) {
  const s = standings(t); const todo = myTodo(t).length;
  const right = s.over ? '<span class="pill grey">Terminé</span>' : todo ? `<span class="pill">${todo} à jouer</span>` : '<span class="pill grey">En cours</span>';
  const sub = s.over && s.champions.length ? `🏆 ${s.champions.map(u => esc(tourName(t, u))).join(' et ')}` : `${t.players.length} joueurs · ${s.done}/${s.total} parties`;
  return `<div class="card" data-tour="${t.id}" style="cursor:pointer"><div class="pic" style="width:42px;height:42px;background:#f59e0b;font-size:21px">🏆</div>
    <div class="t"><b>${esc(t.name)}</b><small>${sub}</small></div>${right}</div>`;
}
export function bindTourCards(el) { el.querySelectorAll('[data-tour]').forEach(b => b.onclick = () => location.hash = `#/tour/${b.dataset.tour}`); }

function draw() { if (id) drawOne(); else drawList(); }

function drawList() {
  const all = myTours(); const live = all.filter(t => !standings(t).over), past = all.filter(t => standings(t).over);
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/'">‹</button><div><h2>🏆 Tournois</h2><small>Tout le monde affronte tout le monde</small></div></div>
  <button class="btn" id="mk" style="margin:10px 16px 14px">➕ Créer un tournoi</button>
  ${live.length ? `<div class="sec">En cours</div>${live.map(tourCard).join('')}` : ''}
  ${past.length ? `<div class="sec">Terminés</div>${past.map(tourCard).join('')}` : ''}
  ${all.length ? '' : '<div class="empty">Aucun tournoi. Il faut être au moins 3.</div>'}`;
  root.querySelector('#mk').onclick = dialog; bindTourCards(root);
}

function dialog() {
  const fr = (state.profile.friends || []).filter(u => u !== state.user.uid);
  if (fr.length < 2) {
    openModal(`<div class="bigico">🏆</div><h2>Il faut être 3</h2><p>Un tournoi se joue à 3 joueurs minimum, et tu as ${fr.length ? 'un seul pote' : 'encore aucun pote'} dans l'appli. Ajoute-en ${fr.length ? 'un autre' : 'deux'} avec leur code ami.</p><button class="btn" data-act="ok">OK</button>`, { onClick: (a, b, close) => close() });
    return;
  }
  const sel = new Set(fr.length <= 3 ? fr : []); let tc = 'blitz5', inc = 0, legs = 1, name = `Tournoi du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  const H = x => `<div style="text-align:left;font-weight:800;font-size:13px;margin:12px 0 6px;color:var(--muted)">${x}</div>`;
  const body = () => {
    const n = sel.size + 1, games = n * (n - 1) / 2 * legs; const T = TIME_CONTROLS.find(t => t.id === tc);
    return `<div class="bigico">🏆</div><h2>Nouveau tournoi</h2>
    <input class="inp" id="tn" maxlength="30" value="${esc(name)}" style="text-transform:none;letter-spacing:0;font-size:16px" placeholder="Nom du tournoi">
    ${H('JOUEURS')}${fr.map(u => `<button class="opt ${sel.has(u) ? 'on' : ''}" data-act="p" data-id="${u}">${avatar(profileOf(u), 34)}<span style="flex:1">${esc(profileOf(u)?.pseudo || '…')}</span>${sel.has(u) ? '✓' : ''}</button>`).join('')}
    ${H('CADENCE')}<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${TIME_CONTROLS.map(t => `<button class="opt ${t.id === tc ? 'on' : ''}" style="margin:0;justify-content:center;font-size:14px;padding:10px 6px" data-act="tc" data-id="${t.id}">${TC_ICON[t.kind]} ${t.label}</button>`).join('')}</div>
    ${T.base && !T.perMove ? `${H('AJOUT DE TEMPS À CHAQUE COUP')}<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px">${[0, 1000, 2000, 5000, 10000].map(v => `<button class="opt ${v === inc ? 'on' : ''}" style="margin:0;justify-content:center;padding:9px 2px;font-size:13px" data-act="inc" data-v="${v}">${v ? '+' + v / 1000 + ' s' : 'Aucun'}</button>`).join('')}</div>` : ''}
    ${H('MATCHS')}<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button class="opt ${legs === 1 ? 'on' : ''}" style="margin:0;justify-content:center" data-act="legs" data-v="1">Aller simple</button><button class="opt ${legs === 2 ? 'on' : ''}" style="margin:0;justify-content:center" data-act="legs" data-v="2">Aller-retour</button></div>
    <button class="btn" data-act="go" style="margin-top:14px" ${n < 3 ? 'disabled' : ''}>${n < 3 ? 'Choisis au moins 2 potes' : `Créer · ${n} joueurs, ${games} parties`}</button>`;
  };
  const m = openModal(body(), { onClick: async (a, b, close) => {
    name = m.el.querySelector('#tn').value;
    if (a === 'p') { if (sel.has(b.dataset.id)) sel.delete(b.dataset.id); else if (sel.size < 9) sel.add(b.dataset.id); }
    if (a === 'tc') tc = b.dataset.id;
    if (a === 'inc') inc = +b.dataset.v;
    if (a === 'legs') legs = +b.dataset.v;
    if (a === 'go') {
      b.disabled = true;
      const tid = await createTour({ name: name.trim() || 'Tournoi', players: [...sel], tc, inc: TIME_CONTROLS.find(t => t.id === tc).base ? inc : 0, legs });
      close(); toast('Tournoi créé : tes potes le voient dans leur menu'); location.hash = `#/tour/${tid}`; return;
    }
    const sh = m.el.querySelector('.sheet'); const y = sh.scrollTop; sh.innerHTML = body(); sh.scrollTop = y;
  } });
}

function drawOne() {
  const t = tourById(id);
  if (!t) { root.innerHTML = `<div class="back"><button onclick="location.hash='#/tours'">‹</button><div><h2>Tournoi</h2></div></div>${state.gamesLoaded === false ? '<div class="skel"></div>' : '<div class="empty">Ce tournoi n\'existe plus.</div>'}`; return; }
  const me = state.user.uid; const s = standings(t); const ps = pairings(t);
  const nm = u => esc(tourName(t, u)); const medal = r => ['🥇', '🥈', '🥉'][r - 1] || `${r}.`;
  const rounds = [...new Set(ps.map(p => p.round))].sort((a, b) => a - b);
  const line = p => {
    const r = resultOf(t, p), mine = p.a === me || p.b === me, g = mine ? myTourGame(t, p) : null; const w = p.whiteUid, b = w === p.a ? p.b : p.a;
    let right;
    if (r) right = `<b class="tsc">${r === 'draw' ? '½ – ½' : r === w ? '1 – 0' : '0 – 1'}</b>`;
    else if (s.over) right = '<small>non jouée</small>';
    else if (!mine) right = '<small>à venir</small>';
    else if (g?.status === 'active') right = `<button class="pill blue" data-play="${p.key}">Reprendre</button>`;
    else if (g?.status === 'invited') right = g.createdBy === me ? `<button class="pill grey" data-play="${p.key}">Invitation envoyée</button>` : `<button class="pill" data-play="${p.key}">Rejoindre</button>`;
    else right = `<button class="pill" data-play="${p.key}">Jouer</button>`;
    const c = u => (r === u ? 'font-weight:900' : r && r !== 'draw' ? 'opacity:.55' : '');
    return `<div class="tm${mine ? ' me' : ''}"><span class="tn"><span style="${c(w)}">♙ ${nm(w)}</span><span style="${c(b)}">♟ ${nm(b)}</span></span>${right}</div>`;
  };
  root.innerHTML = `
  <div class="back"><button onclick="location.hash='#/tours'">‹</button><div><h2>${esc(t.name)}</h2><small>${tcLabel(t)} · ${t.legs === 2 ? 'aller-retour' : 'aller simple'} · créé ${t.by === me ? 'par toi' : 'par ' + nm(t.by)} (${fmtDate(t.createdAt)})</small></div></div>
  ${s.champions.length ? `<div class="champ"><div style="font-size:44px;line-height:1">🏆</div><div>${s.champions.map(u => avatar(profileOf(u) || { pseudo: tourName(t, u) }, 46)).join('')}</div><b>${s.champions.map(nm).join(' et ')}</b><small>${s.champions.length > 1 ? 'Vainqueurs à égalité' : s.champions[0] === me ? 'Tu remportes le tournoi !' : 'remporte le tournoi'}</small></div>` : ''}
  <div class="box"><h4>Classement · ${s.done}/${s.total} parties</h4>
    <div class="trk hd"><span></span><span></span><span></span><span>J</span><span>V</span><span>N</span><span>D</span><b>Pts</b></div>
    ${s.rows.map(x => `<div class="trk${x.uid === me ? ' me' : ''}"><span class="m">${s.done ? medal(x.rank) : '–'}</span>${avatar(profileOf(x.uid) || { pseudo: tourName(t, x.uid) }, 28)}<span class="nm">${nm(x.uid)}</span><span>${x.played}</span><span>${x.V}</span><span>${x.N}</span><span>${x.D}</span><b>${pts(x.pts)}</b></div>`).join('')}
    <div class="leg" style="margin-top:6px"><span>Victoire 1 · nulle ½</span><span>Égalité : résultats entre eux</span></div></div>
  ${rounds.map(r => `<div class="box"><h4>Journée ${r}</h4>${ps.filter(p => p.round === r).map(line).join('')}</div>`).join('')}
  ${t.by === me ? `${s.over ? '' : '<button class="btn ghost" id="end">🏁 Terminer maintenant</button>'}<button class="btn ghost" id="rm" style="color:var(--red)">Supprimer le tournoi</button>` : ''}`;
  root.querySelectorAll('[data-play]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { const gid = await playPairing(t, ps.find(p => p.key === b.dataset.play)); location.hash = `#/game/${gid}`; }
    catch (e) { console.error(e); b.disabled = false; toast('Impossible de lancer la partie, réessaie'); }
  });
  root.querySelector('#end')?.addEventListener('click', async () => { if (await confirmBox('Terminer le tournoi ?', 'Le classement actuel devient définitif. Les parties non jouées ne comptent pas.', 'Terminer')) endTour(t); });
  root.querySelector('#rm')?.addEventListener('click', async () => { if (await confirmBox('Supprimer le tournoi ?', 'Il disparaît pour tout le monde. Les parties jouées restent dans vos stats.', 'Supprimer', 'Annuler', true)) { await deleteTour(t); location.hash = '#/tours'; } });
}
