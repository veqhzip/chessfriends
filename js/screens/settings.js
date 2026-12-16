import { backend } from '../backend/index.js';
import { APP_VERSION, state, settings, saveSetting, THEMES, PIECE_SETS, EMOJIS, AVATAR_COLORS, esc, avatar, toast } from '../state.js';
import { openModal, confirmBox } from '../ui/modal.js';

let root;
export function render(r) { root = r; draw(); }
export function onData() { draw(); }

const TOGGLES = [
  ['Sons et alertes', [
    ['sound', 'Sons', 'Pièce posée, échec, fin de partie'],
    ['vibrate', 'Vibrations', 'Quand ton adversaire joue'],
    ['discreet', 'Mode discret', "Coupe sons et vibrations · s'active tout seul pendant une pause"],
  ]],
  ['En partie', [
    ['showMoves', 'Coups possibles', 'Points quand tu touches une pièce'],
    ['lastMove', 'Dernier coup surligné', ''],
    ['premove', 'Premove', "Prépare ton coup pendant que l'adversaire réfléchit"],
    ['animate', 'Animation des pièces', 'Les pièces glissent jusqu\'à leur case'],
    ['confirmMove', 'Confirmer avant de jouer', ''],
    ['autoQueen', 'Promotion auto en Dame', 'Sans menu de choix'],
    ['coords', 'Coordonnées a-h / 1-8', ''],
    ['autoPause', "Pause auto si je quitte l'appli", 'Ex. : téléphone verrouillé pour un client'],
  ]],
  ['Analyse', [['showEval', "Afficher l'évaluation", 'Ou la cacher pour chercher toi-même']]],
];

function draw() {
  const s = settings(); const p = state.profile;
  root.innerHTML = `
  <div class="top"><h1>Réglages</h1>${avatar(p, 44)}</div>
  <div class="sec" style="padding-top:4px">Thème</div>
  <div class="set"><div class="themes">${Object.entries(THEMES).map(([k, t]) => `<button class="th" data-theme="${k}"><div class="sw ${s.theme === k ? 'on' : ''}" style="background:${t.bg}">${s.theme === k ? '<span class="ok">✓</span>' : ''}<div class="mini"><i style="background:${t.light}"></i><i style="background:${t.dark}"></i><i style="background:${t.dark}"></i><i style="background:${t.light}"></i></div></div>${t.name}</button>`).join('')}</div></div>
  <div class="sec">Style de pièces</div>
  <div class="set"><div class="psets">${Object.entries(PIECE_SETS).map(([k, n]) => `<button class="ps ${s.pieces === k ? 'on' : ''}" data-pieces="${k}"><div class="pc"><img src="pieces/${k}/wN.svg" alt=""><img src="pieces/${k}/bK.svg" alt=""></div>${n}${k === 'staunty' ? ' ★' : ''}</button>`).join('')}</div></div>
  ${TOGGLES.map(([sec, rows]) => `<div class="sec">${sec}</div><div class="set">${rows.map(([k, l, d]) => `<button class="row" data-tg="${k}"><div class="t">${l}${d ? `<small>${d}</small>` : ''}</div><div class="tg ${s[k] ? '' : 'off'}"></div></button>`).join('')}</div>`).join('')}
  <div class="sec">Profil</div>
  <div class="set">
    <button class="row" id="photo"><div class="t">Photo de profil<small>${s.photo === 'google' && p.photoURL ? 'Photo Google' : 'Avatar'}</small></div>${avatar(p, 38)}</button>
    <button class="row" id="pseudo"><div class="t">Pseudo</div><span style="color:var(--muted)">${esc(p.pseudo)} ›</span></button>
    <button class="row" id="emoji"><div class="t">Emoji de victoire<small>Affiché chez ton adversaire quand tu gagnes</small></div><span style="font-size:26px">${p.emoji || '😎'}</span><span style="color:var(--muted)">›</span></button>
    <button class="row" id="code"><div class="t">Code ami<small>Touche pour copier</small></div><span class="code">${esc(p.friendCode)}</span></button>
    <button class="row" id="out"><div class="t" style="color:var(--red)">Se déconnecter</div></button>
  </div>
  <div style="text-align:center;font-size:11px;opacity:.6;padding:6px 20px 10px">ChessFriends v${APP_VERSION} · ${backend.mode === 'local' ? 'mode test local' : 'en ligne'} · Pièces et sons : Lichess (licences libres) · Moteur : Stockfish (GPL)</div>`;

  root.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => saveSetting('theme', b.dataset.theme));
  root.querySelectorAll('[data-pieces]').forEach(b => b.onclick = () => saveSetting('pieces', b.dataset.pieces));
  root.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => saveSetting(b.dataset.tg, !settings()[b.dataset.tg]));
  root.querySelector('#pseudo').onclick = editPseudo;
  root.querySelector('#emoji').onclick = editEmoji;
  root.querySelector('#photo').onclick = editPhoto;
  root.querySelector('#code').onclick = () => { navigator.clipboard?.writeText(p.friendCode); toast('Code ami copié !'); };
  root.querySelector('#out').onclick = async () => { if (await confirmBox('Se déconnecter ?', '', 'Se déconnecter', 'Annuler', true)) backend.signOut(); };
}

function editPseudo() {
  openModal(`<h2>Ton pseudo</h2><input id="np" maxlength="16" style="text-transform:none;letter-spacing:0" value="${esc(state.profile.pseudo)}"><button class="btn" data-act="ok">Enregistrer</button>`, {
    onClick: async (a, b, close) => {
      const v = document.getElementById('np').value.trim(); if (v.length < 2) return;
      await backend.update(`users/${state.user.uid}`, { pseudo: v }); close(); toast('Pseudo modifié');
    },
  });
}

function editEmoji() {
  openModal(`<h2>Emoji de victoire</h2><p>Ton adversaire le verra en grand quand tu gagnes 😏</p><div class="emojis">${EMOJIS.map(e => `<button data-act="e" data-e="${e}" class="${state.profile.emoji === e ? 'on' : ''}">${e}</button>`).join('')}</div>`, {
    onClick: async (a, b, close) => { await backend.update(`users/${state.user.uid}`, { emoji: b.dataset.e }); close(); },
  });
}

function editPhoto() {
  const p = state.profile;
  openModal(`<h2>Photo de profil</h2>
    ${p.photoURL ? `<button class="opt ${settings().photo === 'google' ? 'on' : ''}" data-act="google"><img class="pic" referrerpolicy="no-referrer" src="${esc(p.photoURL)}" style="width:40px;height:40px">Photo Google</button>` : '<p>Pas de photo Google sur ce compte.</p>'}
    <div style="text-align:left;font-weight:800;font-size:13px;margin:10px 0 6px;color:var(--muted)">AVATAR</div>
    <div class="emojis">${AVATAR_COLORS.map(c => `<button data-act="color" data-c="${c}" style="background:${c};color:#fff;font-weight:800;font-size:22px" class="${settings().photo !== 'google' && p.avatarColor === c ? 'on' : ''}">${esc((p.pseudo || '?')[0].toUpperCase())}</button>`).join('')}</div>`, {
    onClick: async (a, b, close) => {
      if (a === 'google') await saveSetting('photo', 'google');
      if (a === 'color') { await backend.update(`users/${state.user.uid}`, { avatarColor: b.dataset.c }); await saveSetting('photo', 'avatar'); }
      close();
    },
  });
}
