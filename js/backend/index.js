import { firebaseConfig } from '../config.js';
import { mockBackend } from './mock.js';

const qs = new URLSearchParams(location.search);
const useFirebase = !!firebaseConfig.apiKey && !qs.has('local');
const slowTest = qs.has('local') && qs.has('slow'); // test : simule un Firebase lent à charger
let resolveReady; export const backendReady = new Promise(r => { resolveReady = r; });

// Tant que Firebase se charge, l'appli s'affiche déjà (données gardées sur le téléphone).
// Les actions faites pendant ce temps attendent simplement que Firebase soit prêt.
function pendingBackend() {
  const fix = (b, v) => {
    if (v && typeof v === 'object' && v.__arrayUnion) return b.arrayUnion(...v.__arrayUnion);
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype) { const o = {}; for (const k in v) o[k] = fix(b, v[k]); return o; }
    return v;
  };
  const call = name => (...a) => backendReady.then(b => b[name](...a.map(x => fix(b, x))));
  const sub = name => (...a) => { let un = null, dead = false; backendReady.then(b => { if (!dead) un = b[name](...a); }); return () => { dead = true; if (un) un(); }; };
  const o = { mode: 'pending', now: () => Date.now(), arrayUnion: (...vals) => ({ __arrayUnion: vals }), watch: sub('watch'), watchQuery: sub('watchQuery'), onAuth: sub('onAuth') };
  for (const n of ['get', 'set', 'update', 'add', 'del', 'refresh', 'transact', 'getQuery', 'signIn', 'signOut', 'reconnect']) o[n] = call(n);
  return o;
}

export let backend = useFirebase || slowTest ? pendingBackend() : mockBackend;
export const usingFirebase = useFirebase || slowTest;

export async function initBackend() {
  if (useFirebase) {
    const { createFirebaseBackend } = await import('./firebase.js');
    backend = await createFirebaseBackend(firebaseConfig);
  } else if (slowTest) { await new Promise(r => setTimeout(r, 2500)); backend = mockBackend; }
  resolveReady(backend);
  return backend;
}
