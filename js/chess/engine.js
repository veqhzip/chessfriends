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
