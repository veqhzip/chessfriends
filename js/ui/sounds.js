// Sons du jeu (fichiers « standard » de Lichess, licence AGPL) + vibrations.
import { settings, state } from '../state.js';

const FILES = {
  move: 'Move', capture: 'Capture', check: 'Move', notify: 'SocialNotify', error: 'Error',
  good: 'Confirmation', victory: 'GenericNotify', defeat: 'GenericNotify', draw: 'GenericNotify', end: 'GenericNotify', lowtime: 'LowTime',
};
let ctx = null; const buffers = {}; let loading = null;
const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

function load() {
  if (loading) return loading;
  const byFile = {};
  loading = Promise.all([...new Set(Object.values(FILES))].map(async f => {
    try {
      const r = await fetch(`sounds/${f}.mp3`); const b = await r.arrayBuffer();
      byFile[f] = await new Promise((res, rej) => ac().decodeAudioData(b, res, rej));
    } catch { /* son indisponible */ }
  })).then(() => { for (const [k, f] of Object.entries(FILES)) if (byFile[f]) buffers[k] = byFile[f]; });
  return loading;
}

// iPhone : le son ne peut démarrer qu'après un premier toucher.
const unlock = () => { try { ac().resume(); load(); } catch {} };
['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, unlock, { once: true, passive: true }));

export const isDiscreet = () => settings().discreet || state.pauseDiscreet;

export function play(kind) {
  const s = settings();
  if (!s.sound || isDiscreet()) return;
  try {
    const a = ac(); if (a.state === 'suspended') a.resume();
    const buf = buffers[kind] || buffers.move;
    if (!buf) { load(); return; }
    const src = a.createBufferSource(); const g = a.createGain();
    g.gain.value = kind === 'move' || kind === 'capture' ? 0.9 : 0.7;
    src.buffer = buf; src.connect(g).connect(a.destination); src.start();
  } catch { /* audio indisponible */ }
}
export function buzz(pattern = 40) {
  if (settings().vibrate && !isDiscreet() && navigator.vibrate) navigator.vibrate(pattern);
}
export function moveSound(san) { play(san.includes('+') || san.includes('#') ? 'check' : san.includes('x') ? 'capture' : 'move'); }
