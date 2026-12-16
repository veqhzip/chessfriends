// Petit pilote UCI pour Stockfish (WebAssembly, dans un Worker).
let worker = null; let queue = Promise.resolve(); let ready = null;

function boot() {
  if (ready) return ready;
  worker = new Worker('engine/stockfish-18-lite-single.js');
  ready = new Promise((res, rej) => {
    const onMsg = e => { const l = String(e.data); if (l.startsWith('uciok')) { worker.postMessage('setoption name Hash value 32'); worker.postMessage('isready'); } else if (l.startsWith('readyok')) { worker.removeEventListener('message', onMsg); res(); } };
    worker.addEventListener('message', onMsg);
    worker.onerror = err => rej(err);
    worker.postMessage('uci');
  });
  return ready;
}

// Évalue une position. Résultat du point de vue des Blancs : { cp, mate, best, pv:[uci] }.
export function evaluate(fen, depth = 12) {
  const job = queue.then(async () => {
    await boot();
    return new Promise(res => {
      const white = fen.split(' ')[1] === 'w';
      let info = { cp: 0, mate: null, pv: [] };
      const onMsg = e => {
        const line = String(e.data);
        if (line.startsWith('info') && line.includes(' pv ') && !line.includes('multipv 2')) {
          const m = line.match(/score (cp|mate) (-?\d+)/);
          if (m) {
            const v = +m[2];
            info = { cp: m[1] === 'cp' ? (white ? v : -v) : null, mate: m[1] === 'mate' ? (white ? v : -v) : null, pv: line.split(' pv ')[1].trim().split(' ') };
          }
        } else if (line.startsWith('bestmove')) {
          worker.removeEventListener('message', onMsg);
          const best = line.split(' ')[1];
          res({ ...info, best: best === '(none)' ? null : best });
        }
      };
      worker.addEventListener('message', onMsg);
      worker.postMessage('setoption name Skill Level value 20');
      worker.postMessage('position fen ' + fen);
      worker.postMessage('go depth ' + depth);
    });
  });
  queue = job.catch(() => {});
  return job;
}

// Vide la mémoire du moteur pour que chaque analyse donne le même résultat.
export function newGame() {
  const job = queue.then(async () => {
    await boot();
    return new Promise(res => {
      const onMsg = e => { if (String(e.data).startsWith('readyok')) { worker.removeEventListener('message', onMsg); res(); } };
      worker.addEventListener('message', onMsg);
      worker.postMessage('ucinewgame'); worker.postMessage('isready');
    });
  });
  queue = job.catch(() => {});
  return job;
}

// Niveaux du bot : force de Stockfish (Skill Level 0-20) + profondeur de calcul.
export const BOT_LEVELS = [
  { lvl: 1, name: 'Débutant', elo: '~400', skill: 0, depth: 1 },
  { lvl: 2, name: 'Novice', elo: '~700', skill: 3, depth: 2 },
  { lvl: 3, name: 'Amateur', elo: '~1000', skill: 6, depth: 4 },
  { lvl: 4, name: 'Club', elo: '~1300', skill: 9, depth: 6 },
  { lvl: 5, name: 'Confirmé', elo: '~1600', skill: 12, depth: 8 },
  { lvl: 6, name: 'Expert', elo: '~1900', skill: 15, depth: 10 },
  { lvl: 7, name: 'Maître', elo: '~2200', skill: 18, depth: 12 },
  { lvl: 8, name: 'Stockfish max', elo: '2600+', skill: 20, depth: 15 },
];

// Coup du bot (uci) pour un niveau donné.
export function botMove(fen, lvl) {
  const L = BOT_LEVELS[Math.max(0, Math.min(7, lvl - 1))];
  const job = queue.then(async () => {
    await boot();
    return new Promise(res => {
      const onMsg = e => { const line = String(e.data); if (line.startsWith('bestmove')) { worker.removeEventListener('message', onMsg); const b = line.split(' ')[1]; res(b === '(none)' ? null : b); } };
      worker.addEventListener('message', onMsg);
      worker.postMessage('setoption name Skill Level value ' + L.skill);
      worker.postMessage('position fen ' + fen);
      worker.postMessage('go depth ' + L.depth);
    });
  });
  queue = job.catch(() => {});
  return job;
}
