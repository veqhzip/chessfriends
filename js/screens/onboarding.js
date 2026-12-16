import { backend } from '../backend/index.js';
import { state, esc } from '../state.js';

export function render(root) {
  const suggested = (state.user.displayName || '').split(' ')[0];
  root.innerHTML = `<div class="login">
    <img src="icons/chessfriends-icon-512.png" alt="">
    <div class="logo" style="font-size:30px">Bienvenue !</div>
    <p>Choisis ton pseudo : c'est le nom que tes potes verront.</p>
    <div class="sheet" style="max-width:340px">
      <input id="ps" maxlength="16" value="${esc(suggested)}" style="text-transform:none;letter-spacing:0" placeholder="Ton pseudo">
      <button class="btn" id="go">C'est parti</button>
    </div></div>`;
  const input = root.querySelector('#ps');
  root.querySelector('#go').onclick = async () => {
    const v = input.value.trim();
    if (v.length < 2) { input.classList.add('shake'); setTimeout(() => input.classList.remove('shake'), 400); return; }
    await backend.update(`users/${state.user.uid}`, { pseudo: v });
    state.profile.pseudo = v;
    location.hash = '#/'; window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
}
