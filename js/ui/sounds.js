// Sons générés (pas de fichier à télécharger) + vibrations.
import { settings, state } from '../state.js';

let ctx = null;
const ac = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
export const isDiscreet = () => settings().discreet || state.pauseDiscreet;

function tone(freq, dur, type = 'sine', vol = .25, when = 0) {
  const a = ac(), o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  const t = a.currentTime + when;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
}
function knock(vol = .5, when = 0) {
  const a = ac(), len = a.sampleRate * .06, b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  f.type = 'lowpass'; f.frequency.value = 1400; g.gain.value = vol;
  s.buffer = b; s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + when);
}

export function play(kind) {
  const s = settings();
  if (!s.sound || isDiscreet()) return;
  try {
    if (kind === 'move') knock(.55);
    else if (kind === 'capture') { knock(.7); knock(.45, .07); }
    else if (kind === 'check') { knock(.6); tone(880, .18, 'triangle', .12, .03); }
    else if (kind === 'end') { tone(523, .16, 'triangle', .18); tone(659, .16, 'triangle', .18, .15); tone(784, .3, 'triangle', .18, .3); }
    else if (kind === 'notify') { tone(660, .12, 'sine', .15); tone(990, .16, 'sine', .15, .12); }
    else if (kind === 'error') tone(180, .2, 'square', .08);
    else if (kind === 'good') { tone(700, .1, 'sine', .15); tone(1050, .15, 'sine', .15, .09); }
  } catch { /* audio indisponible */ }
}
export function buzz(pattern = 40) {
  if (settings().vibrate && !isDiscreet() && navigator.vibrate) navigator.vibrate(pattern);
}
export function moveSound(san) { play(san.includes('+') || san.includes('#') ? 'check' : san.includes('x') ? 'capture' : 'move'); }
