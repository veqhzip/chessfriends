// Classement Elo du groupe : chaque joueur met à jour son propre classement après chaque partie terminée contre un pote.
import { backend } from '../backend/index.js';
import { state, profileOf } from '../state.js';
import { finishedGames, colorOf, opponentOf } from './game.js';

export const START_ELO = 1200;
export const eloOf = p => (p && typeof p.elo === 'number' ? p.elo : START_ELO);
let busy = false;

export async function rateGames() {
  if (busy || !state.profile || !state.user) return;
  const done = new Set(state.profile.ratedGames || []);
  const todo = finishedGames().filter(g => !done.has(g.id) && g.result).sort((a, b) => (a.finishedAt || 0) - (b.finishedAt || 0));
  if (!todo.length) return;
  busy = true;
  try {
    let elo = eloOf(state.profile); let n = state.profile.ratedCount || 0;
    for (const g of todo) {
      const opp = eloOf(profileOf(opponentOf(g)));
      const score = g.result.winner === 'draw' ? 0.5 : g.result.winner === colorOf(g) ? 1 : 0;
      const exp = 1 / (1 + 10 ** ((opp - elo) / 400));
      const K = n < 10 ? 40 : 24; // on bouge plus vite au début
      elo = Math.round(elo + K * (score - exp)); n++;
    }
    await backend.update(`users/${state.user.uid}`, { elo, ratedCount: n, ratedGames: backend.arrayUnion(...todo.map(g => g.id)) });
  } catch (e) { console.warn('Classement', e); }
  busy = false;
}
