// Partage d'une partie : image de la position finale + PGN + lien Lichess, via le menu de partage du téléphone.
import { state, settings, nameOf, toast } from '../state.js';
import { chessFromMoves, moveText, resultFor, FUN_BY_ID, isVariant, vState, moveColors } from '../chess/game.js';
import { toFen as vToFen } from '../chess/variants.js';

// Nom des variantes sur Lichess (pour l'analyse et le PGN).
const LICHESS = { atomic: ['atomic', 'Atomic'], antichess: ['antichess', 'Antichess'], racing: ['racingKings', 'Racing Kings'], horde: ['horde', 'Horde'] };
const finalFen = g => (isVariant(g.mode) ? vToFen(vState(g).pos) : chessFromMoves(g.moves, g.startFen).fen());
function pieceGetter(g) {
  if (!isVariant(g.mode)) { const c = chessFromMoves(g.moves, g.startFen); return sq => c.get(sq); }
  const b = vState(g).pos.b; return sq => { const x = b[FILES.indexOf(sq[0]) + (+sq[1] - 1) * 8]; return x ? { type: x.t, color: x.c } : null; };
}

const FILES = 'abcdefgh';

export function pgnOf(g) {
  const res = !g.result ? '*' : g.result.winner === 'w' ? '1-0' : g.result.winner === 'b' ? '0-1' : '1/2-1/2';
  const d = new Date(g.finishedAt || g.createdAt || Date.now());
  const head = [
    ['Event', g.mode ? `ChessFriends · ${FUN_BY_ID[g.mode]?.name || 'Fun'}` : 'ChessFriends'],
    ['Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`],
    ['White', nameOf(g.white, g)], ['Black', nameOf(g.black, g)], ['Result', res], ['TimeControl', g.tc?.label || ''],
  ];
  if (LICHESS[g.mode]) head.push(['Variant', LICHESS[g.mode][1]]);
  if (g.startFen) head.push(['SetUp', '1'], ['FEN', g.startFen]);
  let mv = ''; const cols = moveColors(g); let n = 0;
  g.moves.forEach((m, i) => { if (cols[i] === 'w' && (i === 0 || cols[i - 1] !== 'w')) mv += `${++n}. `; mv += moveText(m) + ' '; });
  return head.map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + mv + res;
}

function loadImg(src) { return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

// Image PNG de la position finale avec les noms et le résultat.
export async function positionPng(g) {
  const pieceAt = pieceGetter(g);
  const css = getComputedStyle(document.body);
  const light = css.getPropertyValue('--sq-light').trim() || '#e8edf9', dark = css.getPropertyValue('--sq-dark').trim() || '#4f7cd9';
  const S = 100, H = 110, cv = document.createElement('canvas'); cv.width = 8 * S; cv.height = 8 * S + H;
  const x = cv.getContext('2d');
  x.fillStyle = '#0f172a'; x.fillRect(0, 0, cv.width, cv.height);
  const r = resultFor(g);
  const me = state.user.uid, opp = g.players.find(p => p !== me);
  x.fillStyle = '#fff'; x.font = 'bold 40px system-ui, sans-serif'; x.textAlign = 'center';
  x.fillText(`${nameOf(g.white, g)} vs ${nameOf(g.black, g)}`, cv.width / 2, 50);
  x.fillStyle = '#facc15'; x.font = 'bold 30px system-ui, sans-serif';
  const res = !g.result ? 'En cours' : g.result.winner === 'draw' ? 'Nulle ½-½' : `Victoire de ${nameOf(g.result.winner === 'w' ? g.white : g.black, g)}`;
  x.fillText(`${res} · ChessFriends`, cv.width / 2, 92);
  const orient = g.black === me ? 'b' : 'w';
  const set = settings().pieces;
  for (let ry = 0; ry < 8; ry++) for (let fx = 0; fx < 8; fx++) {
    const file = orient === 'w' ? fx : 7 - fx, rank = orient === 'w' ? 8 - ry : ry + 1;
    x.fillStyle = (file + rank) % 2 === 0 ? dark : light;
    x.fillRect(fx * S, H + ry * S, S, S);
    const p = pieceAt(FILES[file] + rank);
    if (p) { const im = await loadImg(`pieces/${set}/${p.color}${p.type.toUpperCase()}.svg`); if (im) x.drawImage(im, fx * S + 4, H + ry * S + 4, S - 8, S - 8); }
  }
  void opp; void r;
  return new Promise(res => cv.toBlob(res, 'image/png'));
}

export async function shareGame(g) {
  const pgn = pgnOf(g);
  const fen = finalFen(g);
  const link = `https://lichess.org/analysis/${LICHESS[g.mode]?.[0] || 'standard'}/${fen.replace(/ /g, '_')}`;
  const text = `♟ ${nameOf(g.white, g)} vs ${nameOf(g.black, g)} sur ChessFriends\nPosition finale sur Lichess : ${link}\n\n${pgn}`;
  try {
    const blob = await positionPng(g);
    const file = blob && new File([blob], 'chessfriends.png', { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text, title: 'Partie ChessFriends' }); return; }
    if (navigator.share) { await navigator.share({ text, title: 'Partie ChessFriends' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Partie copiée (PGN + lien)'); } catch { toast('Partage impossible ici'); }
}
