// Règles des variantes, secrets, tournois : tests sans navigateur.
import assert from 'node:assert/strict';
import * as V from '../js/chess/variants.js';
const S = V.sqIdx, N = V.sqName;
const perft = (p, m, d) => (!d ? 1 : V.legalMoves(p, m).reduce((n, x) => n + perft(V.apply(p, x, m, { probe: true }), m, d - 1), 0));
const play = (mode, fen, list, trap) => {
  let p = V.parseFen(fen); if (trap) p.trap = { w: trap.w ? S(trap.w) : null, b: trap.b ? S(trap.b) : null }; const toks = [];
  for (const u of list) { const m = V.legalMoves(p, mode).find(x => N(x.from) + N(x.to) === u.slice(0, 4) && (x.promo || '') === (u[4] || '')); assert(m, `${mode} : ${u} devrait être légal`); const n = V.apply(p, m, mode); toks.push(V.tokenOf(m, V.sanOf(p, m, mode, n))); p = n; }
  return { p, toks };
};
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✓', name); };
t('nombre de coups possibles conforme aux références', () => {
  for (const [m, exp] of [['atomic', [20, 400, 8902]], ['antichess', [20, 400, 8067]], ['racing', [21, 421, 11264]], ['horde', [8, 128, 1274]], ['trap', [20, 400, 8902]]])
    exp.forEach((e, i) => assert.equal(perft(V.parseFen(V.startFenFor(m)), m, i + 1), e, m));
  assert.equal(perft(V.parseFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 'trap', 3), 97862);
});
t('atomique : le roi explose', () => assert.deepEqual(V.vResult(play('atomic', V.startFenFor('atomic'), ['g1f3', 'f7f6', 'f3e5', 'a7a6', 'e5d7']).p, 'atomic'), { winner: 'w', reason: 'roi explosé' }));
t('qui perd gagne : prise obligatoire et victoire', () => {
  const p = play('antichess', V.startFenFor('antichess'), ['e2e4', 'd7d5']).p; assert(V.legalMoves(p, 'antichess').every(m => m.cap));
  assert.equal(V.vResult(V.parseFen('8/8/8/8/8/1p6/1P6/8 b - - 0 1'), 'antichess').winner, 'b');
});
t('course de rois : dernier coup des noirs', () => { assert.equal(V.vResult(V.parseFen('7K/k7/8/8/8/8/8/8 b - - 0 1'), 'racing'), null); assert.equal(V.vResult(play('racing', '7K/k7/8/8/8/8/8/8 b - - 0 1', ['a7a8']).p, 'racing').winner, 'draw'); });
t('horde détruite', () => assert.equal(V.vResult(V.parseFen('4k3/8/8/8/8/8/8/8 w - - 0 1'), 'horde').winner, 'b'));
t('double coup : un échec termine le tour', () => { const { p } = play('marseillais', V.startFenFor('marseillais'), ['d2d4', 'e7e6', 'h7h6', 'a2a3', 'a3a4', 'f8b4']); assert.equal(p.turn, 'w'); assert.equal(p.sub, 0); });
t('pièces mystères : tirages valides', () => { for (let i = 0; i < 500; i++) { const r = V.randomMystery().split('/')[0]; assert.equal(r.split('k').length, 2); for (const c of 'rbn') assert(r.split(c).length - 1 <= 3); } });
t('pièce piégée : le preneur ne sait rien tant que le propriétaire n\'a pas confirmé', () => {
  const fen = V.startFenFor('trap'); const { toks } = play('trap', fen, ['e2e4', 'd7d5', 'e4d5'], { w: 'a2', b: 'd7' });
  const taker = V.vReplay('trap', fen, toks, { w: 'a2', b: '?' }); assert(taker.pos.unsure); assert.equal(taker.pos.b[S('d5')].t, 'p');
  const owner = V.vReplay('trap', fen, toks, { w: '?', b: 'd7' }); assert.equal(owner.pos.b[S('d5')], null); assert.equal(owner.events[0].type, 'trap');
  const after = V.vReplay('trap', fen, toks, { w: 'a2', b: '?' }, { 2: true }); assert.equal(after.pos.b[S('d5')], null); assert(!after.pos.unsure); assert.equal(V.toFen(after.pos), V.toFen(owner.pos));
});
t('premoves : toute capture légale au coup suivant est proposée', () => {
  for (const mode of V.VARIANT_IDS) for (let k = 0; k < 12; k++) {
    let p = V.parseFen(V.startFenFor(mode));
    for (let i = 0; i < 40; i++) {
      const ms = V.legalMoves(p, mode); if (!ms.length || V.vResult(p, mode)) break;
      const q = V.apply(p, ms[Math.floor(Math.random() * ms.length)], mode);
      if (q.turn !== p.turn) for (const m of V.legalMoves(q, mode)) if (p.b[m.from]?.c === q.turn && p.b[m.from]?.t === q.b[m.from]?.t) assert(V.premoveMoves(p.b, N(m.from), mode).some(x => x.to === N(m.to)), `${mode} ${N(m.from)}${N(m.to)}`);
      p = q;
    }
  }
});
console.log(n, 'groupes de règles OK');
