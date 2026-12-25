// Échiquier interactif : toucher-toucher ou glisser-déposer.
import { Chess } from '../lib/chess.js';
import { settings } from '../state.js';
import { premoveMoves } from '../chess/variants.js';

const FILES = 'abcdefgh';

export class Board {
  constructor(el, opts = {}) {
    this.el = el; this.opts = opts;
    this.orientation = opts.orientation || 'w';
    this.selected = null; this.drag = null;
    this.el.classList.add('board');
    this.el.addEventListener('pointerdown', e => this.onDown(e));
    // iPhone : quand on fait glisser une pièce, la page ne doit pas défiler.
    this.el.addEventListener('touchstart', e => { if (this.canTouch(e)) e.preventDefault(); }, { passive: false });
    this.el.addEventListener('touchmove', e => { if (this.drag || this.canTouch(e)) e.preventDefault(); }, { passive: false });
    window.addEventListener('pointermove', this._mv = e => this.onMove(e));
    window.addEventListener('pointerup', this._up = e => this.onUp(e));
  }
  // Le doigt est-il posé sur une pièce qu'on peut jouer ? (on bloque alors le défilement)
  canTouch(e) {
    const t = e.touches && e.touches[0]; if (!t) return false;
    const sq = this.sqAt(t.clientX, t.clientY); if (!sq) return false;
    try { return this.canMove(sq) || !!this.selected || !!this.state?.pickMode; } catch { return false; }
  }
  destroy() { window.removeEventListener('pointermove', this._mv); window.removeEventListener('pointerup', this._up); }

  // state: { fen, lastMove:[from,to], movable:'w'|'b'|null, highlights:{sq:cls}, badges:{sq:{text,color}}, hint:sq }
  set(state) {
    if (this.dropped) { this.noAnim = true; this.dropped = false; }
    const prev = this.state; this.state = { ...this.state, ...state };
    // Même position (ex. une emote reçue) : on garde la pièce sélectionnée.
    let keep = false;
    if (this.selected && prev && prev.fen === this.state.fen && prev.movable === this.state.movable) {
      try { const d = this.legalFrom(this.selected); if (d && d.length) { this.dests = d; keep = true; } } catch {}
    }
    if (!keep) this.selected = null;
    this.render();
  }

  sqAt(clientX, clientY) {
    const r = this.el.getBoundingClientRect();
    const x = Math.floor((clientX - r.left) / (r.width / 8)), y = Math.floor((clientY - r.top) / (r.height / 8));
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return this.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
  }

  // Pendant le tour adverse (premove), on calcule les coups comme si c'était à nous de jouer.
  isPremoving() { const { premovable, fen, vpos } = this.state; return !!premovable && (vpos ? vpos.turn : fen.split(' ')[1]) !== premovable; }
  // Variantes : la position et les coups légaux sont fournis par l'écran (moteur variants.js).
  vPiece(sq) { const x = this.state.vpos.b[FILES.indexOf(sq[0]) + (+sq[1] - 1) * 8]; return x ? { type: x.t, color: x.c } : null; }
  legalFrom(sq) {
    if (this.state.vpos && this.isPremoving()) return premoveMoves(this.state.vpos.b, sq, this.state.vmode);
    if (this.state.vpos) { const seen = new Set(); return (this.state.vmoves || []).filter(m => m.from === sq && !seen.has(m.to) && seen.add(m.to)); }
    let fen = this.state.fen;
    if (this.isPremoving()) return premoveDests(fen, sq);
    let ms; try { ms = new Chess(fen).moves({ square: sq, verbose: true }); } catch { ms = []; }
    // Coups en plus (ex. dame cachée), seulement à notre tour.
    if (!this.isPremoving()) for (const m of this.state.extraMoves || []) if (m.from === sq && !ms.some(x => x.to === m.to)) ms.push({ from: m.from, to: m.to, extra: true });
    return ms;
  }
  canMove(sq) {
    const { movable, premovable, fen, vpos } = this.state;
    if (vpos) { const p = this.vPiece(sq); if (movable) return !!p && p.color === movable && vpos.turn === movable; return this.isPremoving() && !!p && p.color === premovable; }
    const c = new Chess(fen); const p = c.get(sq);
    if (movable) return p && p.color === movable && c.turn() === movable;
    if (this.isPremoving()) return p && p.color === premovable;
    return false;
  }

  onDown(e) {
    const sq = this.sqAt(e.clientX, e.clientY); if (!sq) return;
    if (this.state.pickMode && this.opts.onTap) { e.preventDefault(); this.opts.onTap(sq); return; }
    if (this.selected && this.selected !== sq && this.dests?.some(m => m.to === sq)) { this.tryMove(this.selected, sq); return; }
    if (this.canMove(sq)) {
      e.preventDefault();
      this.select(sq);
      const img = this.el.querySelector(`[data-sq="${sq}"] img`);
      if (img) this.drag = { sq, img, x0: e.clientX, y0: e.clientY, moved: false };
    } else {
      this.selected = null;
      if (this.state.premove && this.opts.onPremove) { this.opts.onPremove(null); return; }
      this.render();
    }
  }
  onMove(e) {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x0, dy = e.clientY - this.drag.y0;
    if (Math.abs(dx) + Math.abs(dy) > 6) this.drag.moved = true;
    if (this.drag.moved) {
      this.drag.dx = dx; this.drag.dy = dy;
      if (!this.drag.raf) this.drag.raf = requestAnimationFrame(() => { const d = this.drag; if (!d) return; d.raf = 0; d.img.style.transform = `translate3d(${d.dx}px,${d.dy}px,0) scale(1.15)`; d.img.style.zIndex = 20; d.img.style.willChange = 'transform'; });
    }
  }
  onUp(e) {
    if (!this.drag) return;
    const d = this.drag; this.drag = null;
    if (!d.moved) return;
    if (d.raf) cancelAnimationFrame(d.raf);
    d.img.style.transform = ''; d.img.style.zIndex = ''; d.img.style.willChange = '';
    const to = this.sqAt(e.clientX, e.clientY);
    if (to && to !== d.sq && this.dests?.some(m => m.to === to)) { this.dropped = true; this.tryMove(d.sq, to); }
  }

  select(sq) { this.selected = sq; this.dests = this.legalFrom(sq); this.render(); }

  async tryMove(from, to) {
    const mv = this.dests.find(m => m.to === to);
    let promo = 'q';
    if (mv && mv.promotion) promo = settings().autoQueen ? 'q' : await this.askPromotion(this.state.movable || this.state.premovable, !!this.state.vpromoKing);
    const pre = this.isPremoving();
    this.selected = null; this.dests = null;
    if (pre) { if (this.opts.onPremove) this.opts.onPremove({ from, to, promo }); }
    else if (this.opts.onMove) this.opts.onMove(from, to, promo);
    this.render();
  }

  askPromotion(color, withKing = false) {
    return new Promise(res => {
      const set = settings().pieces;
      const m = document.createElement('div'); m.className = 'promo';
      m.innerHTML = '<div class="promo-box"><b>Promotion</b><div>' + ['q', 'r', 'b', 'n', ...(withKing ? ['k'] : [])].map(p => `<button data-p="${p}"><img src="pieces/${set}/${color}${p.toUpperCase()}.svg"></button>`).join('') + '</div></div>';
      m.onclick = e => { const b = e.target.closest('button'); if (b) { m.remove(); res(b.dataset.p); } };
      document.body.appendChild(m);
    });
  }

  render() {
    const s = settings(); const st = this.state || {};
    const vp = st.vpos || null;
    const c = vp ? null : new Chess(st.fen || undefined);
    const get = sq => (vp ? this.vPiece(sq) : c.get(sq));
    const set = s.pieces;
    const dests = this.selected && s.showMoves ? this.dests || [] : [];
    // Rendu partiel : les 64 cases restent en place, on ne met à jour que celles qui changent (plus fluide, pas de clignotement).
    if (!this.sqEls || this.builtFor !== this.orientation) {
      let h = '';
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const sq = this.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1); h += `<div data-sq="${sq}"></div>`; }
      this.el.innerHTML = h; this.sqEls = {}; this.keys = {}; this.arrowKey = null; this.arrowEl = null;
      this.el.querySelectorAll('[data-sq]').forEach(e => { this.sqEls[e.dataset.sq] = e; });
      this.builtFor = this.orientation;
    }
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const sq = this.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
      const fi = FILES.indexOf(sq[0]), rk = +sq[1];
      const light = (fi + rk) % 2 === 0;
      const cls = ['sq', light ? 'l' : 'd'];
      if (s.lastMove && st.lastMove && st.lastMove.includes(sq)) cls.push('last');
      if (this.selected === sq) cls.push('sel');
      if (st.highlights?.[sq]) cls.push(st.highlights[sq]);
      if (st.premove && (st.premove.from === sq || st.premove.to === sq)) cls.push('pre');
      let p = get(sq);
      const fogged = st.fog && !st.fog.includes(sq);
      if (fogged) { cls.push('fog'); p = null; }
      if (st.premove && st.premove.from === sq) p = null; // la pièce « part » déjà visuellement
      if (st.premove && st.premove.to === sq) p = get(st.premove.from) || p;
      if (vp ? vp.checkSq === sq : p && p.type === 'k' && c.inCheck() && p.color === c.turn()) cls.push('check');
      const d = dests.find(m => m.to === sq);
      let inner = p ? `<img draggable="false" src="pieces/${set}/${p.color}${p.type.toUpperCase()}.svg" alt="">` : '';
      if (d) inner += `<i class="${p ? 'ring' : 'dot'}"></i>`;
      if (st.badges?.[sq]) inner += `<span class="bdg" style="background:${st.badges[sq].color}">${st.badges[sq].text}</span>`;
      if (s.coords) {
        if (x === 0) inner += `<span class="co r">${sq[1]}</span>`;
        if (y === 7) inner += `<span class="co f">${sq[0]}</span>`;
      }
      const el = this.sqEls[sq]; const cn = cls.join(' ');
      if (el.className !== cn) el.className = cn;
      if (this.keys[sq] !== inner) { el.innerHTML = inner; this.keys[sq] = inner; }
    }
    const ak = st.arrow ? st.arrow.join('') + this.orientation : null;
    if (ak !== this.arrowKey) {
      this.arrowEl?.remove(); this.arrowEl = null; this.arrowKey = ak;
      if (ak) { this.el.insertAdjacentHTML('beforeend', arrowSvg(st.arrow, this.orientation)); this.arrowEl = this.el.lastElementChild; }
    }
    // Animation : la pièce glisse de sa case de départ à sa case d'arrivée (pas après un glisser-déposer).
    const prev = this.prevFen; this.prevFen = st.fen;
    if (prev && st.fen && prev !== st.fen && st.lastMove && !this.noAnim && s.animate !== false) {
      const [from, to] = st.lastMove;
      let ok = false;
      if (vp) ok = !!(this.prevB && this.prevB[FILES.indexOf(from[0]) + (+from[1] - 1) * 8]);
      else try { const pc = new Chess(prev); const a = pc.get(from); ok = !!a && a.color === pc.turn(); } catch {}
      const img = ok && this.el.querySelector(`[data-sq="${to}"] img`);
      if (img) {
        const size = this.el.clientWidth / 8; const sgn = this.orientation === 'w' ? 1 : -1;
        const dx = (FILES.indexOf(from[0]) - FILES.indexOf(to[0])) * size * sgn, dy = (+to[1] - +from[1]) * size * sgn;
        img.style.transition = 'none'; img.style.transform = `translate3d(${dx}px,${dy}px,0)`; img.style.zIndex = 10; img.style.willChange = 'transform';
        void img.offsetWidth;
        img.style.transition = 'transform .35s ease-in-out'; img.style.transform = '';
        setTimeout(() => { img.style.zIndex = ''; img.style.transition = ''; img.style.willChange = ''; }, 380);
      }
    }
    this.noAnim = false; this.prevB = vp ? vp.b : null;
  }
}

// Cases possibles pour un premove (comme Lichess) : toutes les cases que la pièce pourrait atteindre,
// y compris celles occupées par nos propres pièces (pour reprendre si l'adversaire capture).
function premoveDests(fen, sq) {
  const c = new Chess(fen); const p = c.get(sq); if (!p) return [];
  const f0 = FILES.indexOf(sq[0]), r0 = +sq[1]; const out = [];
  const add = (f, r, extra = {}) => { if (f >= 0 && f < 8 && r >= 1 && r <= 8) out.push({ from: sq, to: FILES[f] + r, ...extra }); };
  const ray = dirs => dirs.forEach(([df, dr]) => { for (let k = 1; k < 8; k++) add(f0 + df * k, r0 + dr * k); });
  if (p.type === 'n') [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(([a, b]) => add(f0 + a, r0 + b));
  if (p.type === 'b' || p.type === 'q') ray([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  if (p.type === 'r' || p.type === 'q') ray([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  if (p.type === 'k') {
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) add(f0 + a, r0 + b);
    const home = p.color === 'w' ? 1 : 8;
    if (r0 === home && f0 === 4) { add(6, home); add(2, home); }
  }
  if (p.type === 'p') {
    const d = p.color === 'w' ? 1 : -1; const last = p.color === 'w' ? 8 : 1; const promo = r0 + d === last ? { promotion: 'q' } : {};
    add(f0, r0 + d, promo); add(f0 - 1, r0 + d, promo); add(f0 + 1, r0 + d, promo);
    if (r0 === (p.color === 'w' ? 2 : 7)) add(f0, r0 + 2 * d);
  }
  return out;
}

function arrowSvg([from, to], orient) {
  const pos = sq => { let x = FILES.indexOf(sq[0]), y = 8 - +sq[1]; if (orient === 'b') { x = 7 - x; y = 7 - y; } return [x + .5, y + .5]; };
  const [x1, y1] = pos(from), [x2, y2] = pos(to);
  const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1) - .3;
  const ex = x1 + Math.cos(a) * L, ey = y1 + Math.sin(a) * L;
  return `<svg class="arrow" viewBox="0 0 8 8"><defs><marker id="ah" markerWidth="3" markerHeight="3" refX="1.5" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3 z" fill="rgba(34,197,94,.9)"/></marker></defs><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="rgba(34,197,94,.85)" stroke-width=".18" stroke-linecap="round" marker-end="url(#ah)"/></svg>`;
}
