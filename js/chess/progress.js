// Suivi de progression des ouvertures (stocké dans le profil).
import { backend } from '../backend/index.js';
import { state } from '../state.js';
import { OPENINGS, VARIANT_BY_ID, lineMoves } from './openings.js';

export const prog = id => state.profile.openings?.[id] || null;
export const isMastered = id => prog(id)?.last === 'ok';
export const toReview = id => prog(id)?.last === 'fail';

export function openingProgress(o) {
  const total = o.variants.length;
  const done = o.variants.filter(v => isMastered(v.id)).length;
  const review = o.variants.filter(v => toReview(v.id)).length;
  return { total, done, review };
}
export const reviewList = () => OPENINGS.flatMap(o => o.variants.filter(v => toReview(v.id)).map(v => v.id));

export async function record(id, ok) {
  const p = prog(id) || { ok: 0, fail: 0 };
  const next = { ok: p.ok + (ok ? 1 : 0), fail: p.fail + (ok ? 0 : 1), last: ok ? 'ok' : 'fail', at: backend.now() };
  state.profile.openings = { ...(state.profile.openings || {}), [id]: next };
  await backend.update(`users/${state.user.uid}`, { [`openings.${id}`]: next });
}

// Arbre « S'il joue… tu joues… » : chaque réponse possible du bot et le coup attendu.
export function branchRows(o) {
  const lines = o.variants.map(v => lineMoves(v.line));
  const rows = new Map();
  lines.forEach((l, k) => {
    for (let i = 0; i < l.length - 1; i++) {
      const isBot = (i % 2 === 0 ? 'w' : 'b') !== o.color; if (!isBot) continue;
      const prefix = l.slice(0, i).join(' ');
      const alts = new Set(lines.filter(x => x.slice(0, i).join(' ') === prefix && x[i]).map(x => x[i]));
      if (alts.size < 2) continue; // pas un embranchement
      const key = prefix + '|' + l[i];
      if (!rows.has(key)) rows.set(key, { ply: i, prefix, bot: l[i], answer: l[i + 1], variants: [], order: rows.size });
      rows.get(key).variants.push(o.variants[k]);
    }
  });
  return [...rows.values()].sort((a, b) => a.ply - b.ply || a.order - b.order).map(r => ({
    ...r, ids: r.variants.map(v => v.id),
    name: r.variants.length === 1 ? r.variants[0].name
      : new Set(r.variants.map(v => v.name.split(',')[0])).size === 1 ? r.variants[0].name.split(',')[0] : `${r.variants.length} variantes`,
  }));
}
export { VARIANT_BY_ID };
