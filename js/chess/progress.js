// Suivi de progression des ouvertures (stocké dans le profil).
import { backend } from '../backend/index.js';
import { state } from '../state.js';
import { OPENINGS, VARIANT_BY_ID, lineMoves, stagesOf } from './openings.js';

export const prog = id => state.profile.openings?.[id] || null;
// Progression par étapes : stages = nombre d'étapes réussies, failStage = étape ratée à revoir.
// (Compatible avec l'ancien format { last: 'ok' | 'fail' } = étape 1.)
export const stageCount = id => { const v = VARIANT_BY_ID[id]; return stagesOf(v, v.opening.color).length; };
export const stagesDone = id => { const p = prog(id); if (!p) return 0; return p.stages ?? (p.last === 'ok' ? 1 : 0); };
export const failStage = id => { const p = prog(id); if (!p) return null; if ('failStage' in p) return p.failStage; return p.last === 'fail' ? 0 : null; };
export const isMastered = id => stagesDone(id) >= stageCount(id);
export const toReview = id => failStage(id) !== null;

export function openingProgress(o) {
  const total = o.variants.length;
  const done = o.variants.filter(v => isMastered(v.id)).length;
  const review = o.variants.filter(v => toReview(v.id)).length;
  const steps = o.variants.reduce((s, v) => s + stageCount(v.id), 0);
  const stepsDone = o.variants.reduce((s, v) => s + Math.min(stagesDone(v.id), stageCount(v.id)), 0);
  return { total, done, review, steps, stepsDone };
}
export const reviewList = () => OPENINGS.flatMap(o => o.variants.filter(v => toReview(v.id)).map(v => v.id));

export async function record(id, stage, ok) {
  const p = prog(id) || {};
  const fs = failStage(id);
  const next = {
    ok: (p.ok || 0) + (ok ? 1 : 0), fail: (p.fail || 0) + (ok ? 0 : 1), last: ok ? 'ok' : 'fail', at: backend.now(),
    stages: ok ? Math.max(stagesDone(id), stage + 1) : stagesDone(id),
    failStage: ok ? (fs === stage ? null : fs) : stage,
  };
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
