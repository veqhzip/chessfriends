// Mode test local : base de données dans le localStorage, synchronisée entre onglets.
// Chaque onglet choisit un joueur de démo (Marty, Hugo, Kylian…).
import { deepSet, clone } from './util.js';

const KEY = 'cf_mock_db_v1';
const chan = ('BroadcastChannel' in self) ? new BroadcastChannel('cf_mock') : null;
const docListeners = new Map();   // path -> Set(cb)
const queryListeners = new Set(); // {coll, field, op, value, cb}

function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }

function notify(paths) {
  const db = load();
  for (const p of paths) {
    const set = docListeners.get(p);
    if (set) for (const cb of set) cb(db[p] ? { id: p.split('/').pop(), ...clone(db[p]) } : null);
  }
  for (const q of queryListeners) runQuery(q, db);
}
function runQuery(q, db = load()) {
  const res = [];
  for (const [p, d] of Object.entries(db)) {
    const parts = p.split('/');
    if (parts.length !== 2 || parts[0] !== q.coll) continue;
    const v = d[q.field];
    if (q.op === 'array-contains' ? Array.isArray(v) && v.includes(q.value) : v === q.value) res.push({ id: parts[1], ...clone(d) });
  }
  q.cb(res);
}
if (chan) chan.onmessage = e => notify(e.data);
window.addEventListener('storage', e => { if (e.key === KEY) notify([...docListeners.keys()]); });

function write(path, fn) {
  const db = load();
  db[path] = fn(db[path] ? clone(db[path]) : null);
  if (db[path] === undefined) delete db[path];
  save(db);
  notify([path]);
  chan && chan.postMessage([path]);
}

export const DEMO_USERS = [
  { uid: 'demo-marty', displayName: 'Marty', photoURL: '' },
  { uid: 'demo-hugo', displayName: 'Hugo', photoURL: '' },
  { uid: 'demo-kylian', displayName: 'Kylian', photoURL: '' },
];

// Une écriture à la fois entre tous les onglets, comme les transactions du vrai serveur.
const locked = fn => (navigator.locks ? navigator.locks.request('cf_mock_db', fn) : fn());

let authCb = null;
export const mockBackend = {
  mode: 'local',
  user: null,
  onAuth(cb) {
    authCb = cb;
    const uid = sessionStorage.getItem('cf_mock_uid') || new URLSearchParams(location.search).get('demo');
    const u = DEMO_USERS.find(x => x.uid === uid || x.displayName.toLowerCase() === uid);
    this.user = u || null;
    setTimeout(() => cb(this.user), 0);
  },
  async signIn(uid) {
    const u = DEMO_USERS.find(x => x.uid === uid) || DEMO_USERS[0];
    sessionStorage.setItem('cf_mock_uid', u.uid);
    this.user = u; authCb && authCb(u);
  },
  async signOut() { sessionStorage.removeItem('cf_mock_uid'); this.user = null; authCb && authCb(null); },
  now() { return Date.now(); },
  async get(path) { const d = load()[path]; return d ? { id: path.split('/').pop(), ...clone(d) } : null; },
  async set(path, data, opts = {}) { await locked(() => write(path, old => opts.merge && old ? Object.assign(old, clone(data)) : clone(data))); },
  async update(path, patch) { await locked(() => this._update(path, patch)); },
  _update(path, patch) {
    write(path, old => { if (!old) throw new Error('Document introuvable : ' + path); for (const [k, v] of Object.entries(patch)) deepSet(old, k, clone(v)); return old; });
  },
  async add(coll, data) { const id = Math.random().toString(36).slice(2, 12); await this.set(`${coll}/${id}`, data); return id; },
  async del(path) { await locked(() => write(path, () => undefined)); },
  watch(path, cb) {
    if (!docListeners.has(path)) docListeners.set(path, new Set());
    docListeners.get(path).add(cb);
    this.get(path).then(cb);
    return () => docListeners.get(path).delete(cb);
  },
  watchQuery(coll, field, op, value, cb) {
    const q = { coll, field, op, value, cb };
    queryListeners.add(q); runQuery(q);
    return () => queryListeners.delete(q);
  },
  async getQuery(coll, field, op, value) { return new Promise(r => runQuery({ coll, field, op, value, cb: r })); },
  async refresh(path) { return this.get(path); },
  reconnect() { return Promise.resolve(); },
  async transact(path, fn) { return locked(async () => { const d = await this.get(path); const patch = fn(d); if (patch) this._update(path, patch); return patch; }); },
  arrayUnion: (...v) => ({ __arrayUnion: v }),
};
