// Phrases du coach, construites automatiquement à partir de l'analyse de Stockfish.
import { frSan } from '../state.js';
import { CLASSES, winFor, evalText, uciToSan } from './analysis.js';

const PIECE = { q: 'ta Dame', r: 'ta Tour', b: 'ton Fou', n: 'ton Cavalier', p: 'ton pion' };
const PIECE3 = { q: 'sa Dame', r: 'sa Tour', b: 'son Fou', n: 'son Cavalier', p: 'son pion' };
const code = s => `<code>${s}</code>`;
const line = arr => arr.map(frSan).join(' ');

// Explication en 3 étapes d'un coup brillant. `mine` = coup du joueur connecté.
export function brilliantSteps(b, oppName, playerName, mine = true) {
  const you = mine ? 'tu' : playerName;
  const piece = mine ? PIECE[b.piece] : PIECE3[b.piece];
  const steps = [];
  steps.push(`${mine ? 'Ton' : 'Son'} coup ${code(frSan(b.san))} laisse ${piece} en prise en ${b.square} : c'est un sacrifice calculé.`);
  const ac = b.afterCapture || {};
  const matedFor = ac.mate != null && winFor(ac, b.color) === 100;
  if (matedFor) {
    steps.push(`Si ${oppName} la prend (${code(frSan(b.captureSan))}), ${you} ${mine ? 'joues' : 'joue'} ${code(line(b.punish))} : échec et mat.`);
  } else {
    const w = winFor(ac, b.color);
    const res = w > 85 ? 'un avantage décisif' : w > 65 ? 'un net avantage' : 'une position solide';
    steps.push(`Si ${oppName} la prend (${code(frSan(b.captureSan))}), la suite ${code(line(b.punish.slice(0, 4)))} donne ${res} (${evalText(ac, b.color)}).`);
  }
  if (b.replyIsCapture) steps.push(`Prendre reste quand même sa meilleure option : le sacrifice est correct, la position bascule en ${mine ? 'ta' : 'sa'} faveur.`);
  else if (b.reply) {
    const w = winFor(b.afterReply, b.color);
    const st = w > 85 ? 'gagnant' : w > 60 ? 'mieux' : 'à égalité';
    steps.push(`S'il ne la prend pas, sa meilleure défense est ${code(frSan(b.reply))} et ${you} ${mine ? 'restes' : 'reste'} ${st} (${evalText(b.afterReply, b.color)}).`);
  }
  return steps;
}

// Petite explication pour n'importe quel coup de la partie.
export function moveComment(cls, { bestSan, bookName, nextMate } = {}) {
  const b = bestSan ? code(frSan(bestSan)) : 'un autre coup';
  switch (cls) {
    case 'brilliant': return 'Sacrifice calculé : le moteur confirme que c\'est le meilleur coup.';
    case 'best': return 'C\'est le coup que le moteur aurait joué.';
    case 'excellent': return `Presque aussi fort que le meilleur (${b}).`;
    case 'good': return `Bon coup. Le moteur préférait ${b}.`;
    case 'book': return bookName ? `Coup de théorie : ${bookName}.` : 'Coup de théorie classique.';
    case 'inaccuracy': return `Un peu imprécis : ${b} était meilleur.`;
    case 'mistake': return `Erreur : il fallait jouer ${b}.`;
    case 'blunder': return nextMate ? `Gaffe ! Ce coup permet un mat. Il fallait jouer ${b}.` : `Gaffe ! ${b} était bien meilleur.`;
    default: return '';
  }
}
export { CLASSES, uciToSan };
