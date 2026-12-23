// Version en ligne : Firebase Authentication (Google) + Cloud Firestore (temps réel).
const V = '10.12.2';
const base = `https://www.gstatic.com/firebasejs/${V}`;

export async function createFirebaseBackend(config) {
  const { initializeApp } = await import(`${base}/firebase-app.js`);
  const A = await import(`${base}/firebase-auth.js`);
  const F = await import(`${base}/firebase-firestore.js`);
  const app = initializeApp(config);
  const auth = A.getAuth(app);
  // Détection auto du « long polling » : indispensable sur certains réseaux (Wi-Fi d'entreprise, proxys) qui coupent le temps réel.
  // Cache en mémoire (le cache sur disque d'iOS bloque parfois la synchro).
  const db = F.initializeFirestore(app, { localCache: F.memoryLocalCache(), experimentalAutoDetectLongPolling: true });
  // Relance complète de la connexion temps réel (iOS la coupe en silence quand l'appli passe en arrière-plan).
  let reco = null, lastReco = 0;
  const reconnect = () => {
    if (reco || Date.now() - lastReco < 2000) return reco || Promise.resolve();
    lastReco = Date.now();
    reco = (async () => { try { await F.disableNetwork(db); await F.enableNetwork(db); } catch (e) { console.warn(e); } finally { reco = null; } })();
    return reco;
  };
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 2000) reconnect();
  });
  addEventListener('online', () => reconnect());
  addEventListener('pageshow', e => { if (e.persisted) reconnect(); });
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  let offset = 0;

  const snapToObj = s => (s.exists() ? { id: s.id, ...s.data() } : null);

  async function syncClock(uid) {
    try {
      const t0 = Date.now();
      const ref = F.doc(db, 'users', uid);
      await F.setDoc(ref, { lastSeen: F.serverTimestamp() }, { merge: true });
      const s = await F.getDoc(ref);
      const t1 = Date.now();
      const server = s.data().lastSeen?.toMillis?.();
      if (server) offset = server - (t0 + t1) / 2;
    } catch (e) { console.warn('Synchro horloge impossible', e); }
  }

  // Firestore n'accepte pas undefined : on nettoie.
  const clean = o => JSON.parse(JSON.stringify(o));
  const convert = patch => {
    const out = {};
    for (const [k, v] of Object.entries(patch)) out[k] = v && v.__arrayUnion ? F.arrayUnion(...v.__arrayUnion) : (v === undefined ? null : (typeof v === 'object' && v !== null ? clean(v) : v));
    return out;
  };

  return {
    mode: 'firebase',
    user: null,
    onAuth(cb) {
      A.getRedirectResult(auth).catch(e => console.warn(e));
      A.onAuthStateChanged(auth, async u => {
        this.user = u ? { uid: u.uid, displayName: u.displayName, photoURL: u.photoURL } : null;
        if (u) await syncClock(u.uid);
        cb(this.user);
      });
    },
    async signIn() {
      const provider = new A.GoogleAuthProvider();
      try { await A.signInWithPopup(auth, provider); }
      catch (e) { if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) await A.signInWithRedirect(auth, provider); else throw e; }
    },
    async signOut() { await A.signOut(auth); },
    now() { return Date.now() + offset; },
    async get(path) { return snapToObj(await F.getDoc(F.doc(db, path))); },
    async set(path, data, opts = {}) { await F.setDoc(F.doc(db, path), clean(data), opts.merge ? { merge: true } : {}); },
    async update(path, patch) {
      // Si le serveur ne confirme pas vite, on relance la connexion (l'écriture en attente part alors tout de suite).
      const p = F.updateDoc(F.doc(db, path), convert(patch));
      const t = setTimeout(() => reconnect(), 2500);
      try { await p; } finally { clearTimeout(t); }
    },
    reconnect,
    async add(coll, data) { const r = await F.addDoc(F.collection(db, coll), clean(data)); return r.id; },
    async del(path) { await F.deleteDoc(F.doc(db, path)); },
    // Écoute temps réel qui se relance toute seule si la connexion casse.
    watch(path, cb) {
      let un = null, stopped = false;
      const start = () => { un = F.onSnapshot(F.doc(db, path), s => cb(snapToObj(s)), e => { console.error(e); if (!stopped) setTimeout(start, 1500); }); };
      start();
      return () => { stopped = true; un && un(); };
    },
    // Lecture forcée depuis le serveur (pas le cache).
    // Passe par une transaction (requête directe au serveur, indépendante du flux temps réel qui peut décrocher).
    async refresh(path) {
      const ref = F.doc(db, path);
      try { return await withTimeout(F.runTransaction(db, async tx => snapToObj(await tx.get(ref))), 5000); }
      catch { reconnect(); return null; }
    },
    // Lecture + écriture atomiques : fn(doc) renvoie le patch à appliquer, ou null.
    async transact(path, fn) {
      const ref = F.doc(db, path);
      return F.runTransaction(db, async tx => { const s = await tx.get(ref); const patch = fn(snapToObj(s)); if (patch) tx.update(ref, convert(patch)); return patch; }, { maxAttempts: 5 });
    },
    watchQuery(coll, field, op, value, cb) {
      const q = F.query(F.collection(db, coll), F.where(field, op, value));
      let un = null, stopped = false;
      const start = () => { un = F.onSnapshot(q, s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => { console.error(e); if (!stopped) setTimeout(start, 1500); }); };
      start();
      return () => { stopped = true; un && un(); };
    },
    async getQuery(coll, field, op, value) {
      const s = await F.getDocs(F.query(F.collection(db, coll), F.where(field, op, value)));
      return s.docs.map(d => ({ id: d.id, ...d.data() }));
    },
    arrayUnion: (...v) => ({ __arrayUnion: v }),
  };
}
