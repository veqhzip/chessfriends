import { backend } from '../backend/index.js';
import { state, esc, avatar, nameOf, TIME_CONTROLS, TC_ICON, toast, profileOf } from '../state.js';
import { createGame, acceptGame, declineGame, colorOf, opponentOf, isMyTurn, duelStats, streakText, FUN_MODES, FUN_BY_ID } from '../chess/game.js';
import { openModal } from '../ui/modal.js';
import { myTours, standings } from '../chess/tour.js';
import { tourCard, bindTourCards } from './tour.js';
import { play } from '../ui/sounds.js';

let root = null; let lastInvites = null;

export function render(r, params, sub) {
  root = r; draw();
  if (sub === 'new') newGameDialog(params[0]);
}
export function onData() { draw(); }

function friends() { return (state.profile.friends || []).filter(id => id !== state.user.uid); }

function draw() {
  const me = state.profile;
  const live = state.games.filter(g => g.status === 'active' || g.status === 'invited')
    .sort((a, b) => (isMyTurn(b) - isMyTurn(a)) || ((b.lastMoveAt || b.createdAt) - (a.lastMoveAt || a.createdAt)));
  // Petit son quand une nouvelle invitation arrive.
  const invites = live.filter(g => g.status === 'invited' && g.createdBy !== state.user.uid).map(g => g.id).join();
  if (lastInvites !== null && invites && invites !== lastInvites) play('notify');
  lastInvites = invites;

  const tours = myTours().filter(t => !standings(t).over);
  root.innerHTML = `
  <div class="top"><div class="logo">Chess<span>Friends</span> <img src="icons/chessfriends-icon-192.png" style="width:30px;height:30px;border-radius:8px;vertical-align:-6px"></div>
    <a href="#/settings">${avatar(me, 44)}</a></div>
  <div class="hello">Salut <b>${esc(me.pseudo)}</b> ! Prêt pour un duel ?</div>
  <button class="big" id="new"><div class="ic">⚔️</div><div><b>Nouvelle partie</b><small>Choisis un pote et une cadence</small></div></button>
  <button class="big alt" id="bot"><div class="ic">🤖</div><div><b>Jouer contre l'ordi</b><small>Stockfish, 8 niveaux · pas besoin de pote</small></div></button>
  <div class="sec">Parties en cours</div>
  ${live.length ? live.map(gameCard).join('') : state.gamesLoaded === false ? '<div class="skel"></div>' : `<div class="empty">Aucune partie en cours. Lance un duel !</div>`}
  <div class="sec">Tournois</div>
  ${tours.map(tourCard).join('')}
  <div class="card" id="tours" style="cursor:pointer"><div class="pic" style="width:42px;height:42px;background:#f59e0b;font-size:21px">${tours.length ? '+' : '🏆'}</div>
    <div class="t"><b>${tours.length ? 'Tous les tournois' : 'Tournoi entre potes'}</b><small>${tours.length ? 'En créer un, revoir les anciens' : 'Mini-championnat à 3 ou plus'}</small></div></div>
  <div class="sec">Mes duels</div>
  ${friends().map(duelCard).join('')}
  <div class="card" id="add" style="cursor:pointer"><div class="pic" style="width:42px;height:42px;background:var(--green);font-size:24px">+</div>
    <div class="t"><b>Ajouter un pote</b><small>Ton code ami : <b style="display:inline;font-size:12px">${esc(me.friendCode)}</b></small></div></div>`;

  root.querySelector('#new').onclick = () => newGameDialog();
  root.querySelector('#bot').onclick = () => location.hash = '#/bot';
  root.querySelector('#tours').onclick = () => location.hash = '#/tours'; bindTourCards(root);
  root.querySelector('#add').onclick = addFriendDialog;
  root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => location.hash = `#/game/${b.dataset.open}`);
  root.querySelectorAll('[data-accept]').forEach(b => b.onclick = async e => {
    e.stopPropagation(); const g = state.games.find(x => x.id === b.dataset.accept);
    await acceptGame(g); location.hash = `#/game/${g.id}`;
  });
  root.querySelectorAll('[data-decline]').forEach(b => b.onclick = e => {
    e.stopPropagation(); declineGame(state.games.find(x => x.id === b.dataset.decline));
  });
  root.querySelectorAll('[data-duel]').forEach(b => b.onclick = () => location.hash = `#/duel/${b.dataset.duel}`);
}

function gameCard(g) {
  const opp = opponentOf(g); const p = profileOf(opp);
  const col = colorOf(g) === 'w' ? 'Blancs' : 'Noirs';
  let right;
  if (g.status === 'invited') {
    right = g.createdBy === state.user.uid ? `<span class="pill grey">En attente</span><button class="pill red" data-decline="${g.id}" style="margin-left:4px">✕</button>`
      : `<button class="pill blue" data-accept="${g.id}">Rejoindre</button><button class="pill grey" data-decline="${g.id}" style="margin-left:4px">✕</button>`;
  } else if (g.pause) right = `<span class="pill yellow"><span class="pzi"></span> Pause</span>`;
  else right = isMyTurn(g) ? `<span class="pill">À toi !</span>` : `<span class="pill grey">Son tour</span>`;
  const fm = g.tour ? '🏆 Tournoi · ' : g.mode ? `${FUN_BY_ID[g.mode].icon} ${FUN_BY_ID[g.mode].name} · ` : '';
  const sub = g.status === 'invited' && g.createdBy !== state.user.uid ? `${fm}${TC_ICON[g.tc.kind]} ${g.tc.label} · t'invite` : `${fm}${TC_ICON[g.tc.kind]} ${g.tc.label} · ${col}`;
  return `<div class="card" ${g.status === 'active' ? `data-open="${g.id}" style="cursor:pointer"` : ''}>${avatar(p || { pseudo: nameOf(opp, g) })}
    <div class="t"><b>${esc(nameOf(opp, g))}</b><small>${sub}</small></div><div style="display:flex">${right}</div></div>`;
}

function duelCard(uid) {
  const s = duelStats(uid); const p = profileOf(uid); const f = duelStats(uid, true);
  return `<div class="card" data-duel="${uid}" style="cursor:pointer">${avatar(p)}
    <div class="t"><b>${esc(p?.pseudo || '…')}</b><small>Série : ${streakText(s.streak)}</small>${f.total ? `<small>🎉 Fun : ${f.V}V ${f.N}N ${f.D}D</small>` : ''}</div>
    <div class="score"><span class="v">${s.V}V</span><span class="n">${s.N}N</span><span class="d">${s.D}D</span></div></div>`;
}

export function newGameDialog(preselect) {
  const fr = friends();
  if (!fr.length) { addFriendDialog(true); return; }
  let opp = preselect && fr.includes(preselect) ? preselect : fr[0];
  let tc = 'blitz5'; let mode = null; let fun = false; let inc = 0;
  const body = () => `<div class="bigico">⚔️</div><h2>Nouvelle partie</h2><p>Les couleurs sont tirées au sort.</p>
    <div style="text-align:left;font-weight:800;font-size:13px;margin:4px 0 6px;color:var(--muted)">CONTRE</div>
    ${fr.map(id => `<button class="opt ${id === opp ? 'on' : ''}" data-act="opp" data-id="${id}">${avatar(profileOf(id), 34)}<span>${esc(profileOf(id)?.pseudo || '…')}</span></button>`).join('')}
    <div style="text-align:left;font-weight:800;font-size:13px;margin:10px 0 6px;color:var(--muted)">CADENCE</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${TIME_CONTROLS.filter(t => !t.perMove).map(t => `<button class="opt ${t.id === tc ? 'on' : ''}" style="margin:0;justify-content:center" data-act="tc" data-id="${t.id}">${TC_ICON[t.kind]} ${t.label}</button>`).join('')}</div>
    <div style="text-align:left;font-weight:800;font-size:13px;margin:10px 0 6px;color:var(--muted)">PARTIE LONGUE <span style="font-weight:600">· chacun joue quand il peut</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">${TIME_CONTROLS.filter(t => t.perMove).map(t => `<button class="opt ${t.id === tc ? 'on' : ''}" style="margin:0;justify-content:center" data-act="tc" data-id="${t.id}">${TC_ICON[t.kind]} ${t.label}</button>`).join('')}</div>
    ${TIME_CONTROLS.find(t => t.id === tc)?.base && !TIME_CONTROLS.find(t => t.id === tc)?.perMove ? `<div style="text-align:left;font-weight:800;font-size:13px;margin:10px 0 6px;color:var(--muted)">AJOUT DE TEMPS À CHAQUE COUP</div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px">${[0, 1000, 2000, 5000, 10000].map(v => `<button class="opt ${v === inc ? 'on' : ''}" style="margin:0;justify-content:center;padding:9px 2px;font-size:13px" data-act="inc" data-v="${v}">${v ? '+' + v / 1000 + ' s' : 'Aucun'}</button>`).join('')}</div>` : ''}
    <div style="text-align:left;font-weight:800;font-size:13px;margin:10px 0 6px;color:var(--muted)">MODE</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button class="opt ${!fun ? 'on' : ''}" style="margin:0;justify-content:center" data-act="normal">♟️ Normal</button><button class="opt ${fun ? 'on' : ''}" style="margin:0;justify-content:center" data-act="fun">🎉 Fun</button></div>
    ${fun ? FUN_MODES.map(f => `<button class="opt ${mode === f.id ? 'on' : ''}" data-act="mode" data-id="${f.id}" style="margin-top:6px;align-items:flex-start;text-align:left"><span style="font-size:26px">${f.icon}</span><span><b>${f.name}</b><small style="display:block;font-weight:600;opacity:.75;font-size:12px;line-height:1.3">${f.desc}</small></span></button>`).join('') + '<div style="font-size:12px;color:var(--muted);margin-top:4px">Score Fun séparé du score normal.</div>' : ''}
    <button class="btn" data-act="go" style="margin-top:14px">Lancer l'invitation</button>`;
  const m = openModal(body(), {
    onClick: async (act, b, close) => {
      if (act === 'opp') opp = b.dataset.id;
      if (act === 'tc') tc = b.dataset.id;
      if (act === 'inc') inc = +b.dataset.v;
      if (act === 'normal') { fun = false; mode = null; }
      if (act === 'fun') { fun = true; mode = mode || FUN_MODES[0].id; }
      if (act === 'mode') mode = b.dataset.id;
      if (act === 'go') {
        const T = TIME_CONTROLS.find(t => t.id === tc);
        if (fun && mode === 'roulette' && (!T?.base || T.perMove)) { toast('⏱️ Blitz roulette : choisis une cadence avec pendule (pas illimité ni partie longue)'); return; }
        b.disabled = true;
        const id = await createGame(opp, tc, { mode: fun ? mode : null, inc });
        close(); toast(`Invitation envoyée à ${profileOf(opp)?.pseudo || 'ton pote'} !`);
        location.hash = `#/game/${id}`; return;
      }
      m.el.querySelector('.sheet').innerHTML = body();
    },
  });
}

export function addFriendDialog(noFriendsYet = false) {
  openModal(`<div class="bigico">🤝</div><h2>Ajouter un pote</h2>
    <p>${noFriendsYet ? 'Ajoute d\'abord un pote pour lancer une partie. ' : ''}Tape son code ami, ou envoie-lui le tien.</p>
    <div class="code" style="font-size:22px;margin:4px 0 10px">${esc(state.profile.friendCode)}</div>
    <button class="btn ghost" data-act="share">📤 Envoyer mon code</button>
    <input id="fc" maxlength="7" placeholder="ABC-123">
    <button class="btn" data-act="add">Ajouter</button>`, {
    onClick: async (act, b, close) => {
      if (act === 'share') {
        const text = `Rejoins-moi sur ChessFriends ! Mon code ami : ${state.profile.friendCode}\n${location.origin}${location.pathname}`;
        if (navigator.share) navigator.share({ text }).catch(() => {});
        else { navigator.clipboard?.writeText(text); toast('Code copié !'); }
      }
      if (act === 'add') {
        const input = document.getElementById('fc');
        let code = input.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length === 6) code = code.slice(0, 3) + '-' + code.slice(3);
        const found = await backend.get(`friendCodes/${code}`);
        if (!found || found.uid === state.user.uid) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); toast(found ? 'C\'est ton propre code 😄' : 'Code introuvable'); return; }
        await backend.update(`users/${state.user.uid}`, { friends: backend.arrayUnion(found.uid) });
        await backend.update(`users/${found.uid}`, { friends: backend.arrayUnion(state.user.uid) });
        const p = await backend.get(`users/${found.uid}`);
        if (p) state.profiles[found.uid] = p;
        close(); toast(`${p?.pseudo || 'Ton pote'} est ajouté !`);
      }
    },
  });
}
