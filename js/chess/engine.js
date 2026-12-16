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

// Niveaux du bot. Pour jouer « comme un humain » de ce niveau, l'ordi regarde ses K meilleurs coups
// et en choisit un plus ou moins bon (perte maximale + préférence pour les meilleurs),
// avec parfois un coup au hasard (gaffe) aux niveaux bas. Les Elo sont approximatifs.
export const BOT_LEVELS = [
  { lvl: 1, name: 'Débutant', elo: '~400', depth: 2, k: 10, blunder: 0.40, maxLoss: 700, temp: 260 },
  { lvl: 2, name: 'Novice', elo: '~700', depth: 3, k: 8, blunder: 0.22, maxLoss: 450, temp: 180 },
  { lvl: 3, name: 'Amateur', elo: '~1000', depth: 4, k: 6, blunder: 0.12, maxLoss: 260, temp: 120 },
  { lvl: 4, name: 'Club', elo: '~1200', depth: 6, k: 5, blunder: 0.07, maxLoss: 160, temp: 80 },
  { lvl: 5, name: 'Confirmé', elo: '~1500', depth: 8, k: 4, blunder: 0.03, maxLoss: 90, temp: 50 },
  { lvl: 6, name: 'Expert', elo: '~1800', depth: 10, k: 3, blunder: 0.01, maxLoss: 50, temp: 30 },
  { lvl: 7, name: 'Maître', elo: '~2100', depth: 12, k: 2, blunder: 0, maxLoss: 25, temp: 15 },
  { lvl: 8, name: 'Stockfish max', elo: '2600+', depth: 15, k: 1, blunder: 0, maxLoss: 0, temp: 1 },
];

// Analyse multi-lignes : renvoie [{ uci, score }] (score du point de vue du camp au trait, en centipions).
function multiPv(fen, depth, k) {
  const job = queue.then(async () => {
    await boot();
    return new Promise(res => {
      const lines = {};
      const onMsg = e => {
        const line = String(e.data);
        if (line.startsWith('info') && line.includes(' pv ') && line.includes(' multipv ')) {
          const mp = +line.match(/ multipv (\d+)/)[1]; const sc = line.match(/score (cp|mate) (-?\d+)/);
          if (sc) { const v = +sc[2]; lines[mp] = { uci: line.split(' pv ')[1].trim().split(' ')[0], score: sc[1] === 'cp' ? v : (v > 0 ? 100000 - v : -100000 - v) }; }
        } else if (line.startsWith('bestmove')) {
          worker.removeEventListener('message', onMsg);
          worker.postMessage('setoption name MultiPV value 1');
          res(Object.values(lines).sort((a, b) => b.score - a.score));
        }
      };
      worker.addEventListener('message', onMsg);
      worker.postMessage('setoption name Skill Level value 20');
      worker.postMessage('setoption name MultiPV value ' + k);
      worker.postMessage('position fen ' + fen);
      worker.postMessage('go depth ' + depth);
    });
  });
  queue = job.catch(() => {});
  return job;
}

// Coup du bot (uci) pour un niveau donné. legal = liste des coups légaux en uci (pour les gaffes).
export async function botMove(fen, lvl, legal = []) {
  const L = BOT_LEVELS[Math.max(0, Math.min(7, lvl - 1))];
  const cands = await multiPv(fen, L.depth, L.k);
  if (!cands.length) return legal[0] || null;
  if (L.blunder && legal.length && Math.random() < L.blunder) return legal[Math.floor(Math.random() * legal.length)];
  const best = cands[0].score;
  const ok = cands.filter(c => best - c.score <= L.maxLoss);
  const w = ok.map(c => Math.exp(-(best - c.score) / L.temp));
  let x = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ok.length; i++) { x -= w[i]; if (x <= 0) return ok[i].uci; }
  return ok[0].uci;
}
