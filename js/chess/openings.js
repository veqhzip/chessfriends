// Notation française (C, F, T, D, R) — copie locale pour que ce fichier reste sans dépendance.
const frSan = san => san.replace(/[NBRQK]/g, c => ({ N: 'C', B: 'F', R: 'T', Q: 'D', K: 'R' })[c]);
// Ouvertures à réviser. Chaque variante est une suite complète de coups (notation anglaise SAN,
// utilisée par le moteur) depuis la position de départ. L'appli fait jouer le bot pour la couleur
// adverse et demande au joueur de trouver ses coups.
// Les lignes sont découpées en étapes (STAGE_SIZES coups du joueur par étape).
// Règles vérifiées par les tests : coups légaux, une seule bonne réponse par position,
// et chaque coup du joueur validé par Stockfish (pas de perte d'avantage nette).

export const STAGE_SIZES = [5, 4, 4, 4];

export const OPENINGS = [
  // ---------- AVEC LES BLANCS ----------
  {
    id: 'italienne', name: 'Partie italienne', color: 'w', base: 'e4 e5 Nf3 Nc6 Bc4',
    variants: [
      { id: 'ita-giuoco', name: 'Giuoco Piano', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5 Qb3 Nce7 O-O O-O Rfe1' },
      { id: 'ita-2cav', name: 'Deux cavaliers', line: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3 Na5 Bb5 c6 Ba4 b5 Bc2 c5 Nbd2' },
      { id: 'ita-2cav-fc5', name: 'Deux cavaliers, 4…Fc5', line: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O O-O Re1 a6 Bb3 Ba7 h3 h6 Nbd2 Re8 Nf1 Be6 Bc2' },
      { id: 'ita-hongroise', name: 'Défense hongroise', line: 'e4 e5 Nf3 Nc6 Bc4 Be7 d4 d6 Nc3 Nf6 h3 O-O O-O h6 Re1 Re8 a3 Bf8 Be3' },
    ],
  },
  {
    id: 'londres', name: 'Système de Londres', color: 'w', base: 'd4 d5 Bf4',
    variants: [
      { id: 'lon-e6', name: 'Contre …e6', line: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3 b6 Ne5 Bb7 f4' },
      { id: 'lon-c5', name: 'Contre …c5', line: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6 Ne5 Bb7 f4' },
      { id: 'lon-2c5', name: 'Contre 2…c5', line: 'd4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2 Qb6 Qb3 c4 Qc2 Bg4 b3 cxb3 axb3 e6 Ngf3' },
      { id: 'lon-kid', name: 'Contre …g6', line: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 c5 c3 Nc6 O-O Qb6 Qb3' },
    ],
  },
  {
    id: 'espagnole', name: 'Partie espagnole', color: 'w', base: 'e4 e5 Nf3 Nc6 Bb5',
    variants: [
      { id: 'esp-fermee', name: 'Espagnole fermée', line: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 Nbd2' },
      { id: 'esp-zaitsev', name: 'Espagnole fermée, Zaitsev', line: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Bb7 d4 Re8 Nbd2 Bf8 a4' },
      { id: 'esp-berlin', name: 'Défense berlinoise', line: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 Nc3 Ke8 h3 h5 Bf4 Be7 Rad1' },
      { id: 'esp-steinitz', name: 'Défense Steinitz', line: 'e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 Nc3 Nf6 O-O Be7 Re1 exd4 Nxd4 O-O Bf1' },
    ],
  },
  {
    id: 'gambit-dame', name: 'Gambit Dame', color: 'w', base: 'd4 d5 c4',
    variants: [
      { id: 'gd-refuse', name: 'Gambit Dame refusé', line: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5 Rc1' },
      { id: 'gd-lasker', name: 'Gambit Dame refusé, Lasker', line: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 Ne4 Bxe7 Qxe7 cxd5 Nxc3 bxc3 exd5 Qb3 Rd8 c4' },
      { id: 'gd-accepte', name: 'Gambit Dame accepté', line: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 a4 Nc6 Qe2 cxd4 Rd1 Be7 exd4 O-O Nc3' },
      { id: 'gd-slave', name: 'Défense slave', line: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Nbd7 e4 Bg6 Bd3' },
    ],
  },
  {
    id: 'alien', name: 'Alien Gambit', color: 'w', base: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5',
    variants: [
      { id: 'ali-fg4', name: 'Alien Gambit, 7…Fg4', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 Bg4 Ne5+ Ke8 Nxg4 Qd5 Ne3 Qf7 Bd3' },
      { id: 'ali-ff5', name: 'Alien Gambit, 7…Ff5', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 Bf5 Ne5+ Kg8 Bc4+ e6 g4 Be4 Bxe6+ Kh7 f3 Qe7 Bb3 Nbd7 fxe4' },
      { id: 'ali-e6', name: 'Alien Gambit, 7…e6', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 e6 Bd3 c5 Ne5+ Kg8 Bg6 Bd6 Nf7 Qe7 dxc5 Bxc5 Ne5' },
      { id: 'ali-c5', name: 'Alien Gambit, 7…c5', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 c5 Bc4+ e6 Ne5+ Kg8 Be3 Nc6 Nxc6 bxc6 O-O' },
      { id: 'ali-e6-fd6', name: 'Alien Gambit, 7…e6 8…Fd6', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 e6 Bd3 Bd6 O-O Nbd7 Re1 c5 Ne5+ Nxe5 dxe5' },
      { id: 'ali-cd7-mat', name: 'Alien Gambit, 7…Cbd7 (mat Fg6#)', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 Nbd7 Bc4+ Ke8 O-O Nb6 Bd3 Bg4 Ne5 Bxd1 Bg6#' },
      { id: 'ali-ff5-fg6', name: 'Alien Gambit, 7…Ff5 10…Fg6', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7 Nf3 Bf5 Ne5+ Kg8 Bc4+ e6 g4 Bg6 Nxg6' },
      { id: 'ali-refus-ff5', name: 'Gambit évité, 5…Ff5', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 Bf5 Ne2 e6 Ng3 h6 Nf3 Bg6 Bd3 Bxd3 Qxd3' },
      { id: 'ali-refus-c5', name: 'Gambit évité, 5…c5', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 c5 Bb5+ Nc6 Ne2 e6 Bxc6+ bxc6 O-O' },
    ],
  },
  {
    id: 'ecossaise', name: 'Partie écossaise', color: 'w', base: 'e4 e5 Nf3 Nc6 d4',
    variants: [
      { id: 'eco-classique', name: 'Classique 4…Fc5', line: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 O-O O-O Bb6 Nc2' },
      { id: 'eco-schmidt', name: 'Schmidt 4…Cf6', line: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3 g6 f4' },
      { id: 'eco-steinitz', name: 'Steinitz 4…Dh4', line: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2 Qxe4 Nb5 Bxc3+ bxc3 Kd8 O-O' },
      { id: 'eco-cxd4', name: 'Échange 4…Cxd4', line: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Ne7 Bc4 Ng6 O-O Qf6 Qxf6 gxf6 Nc3 c6 Be3 d6 f4' },
      { id: 'eco-3d6', name: 'Contre 3…d6', line: 'e4 e5 Nf3 Nc6 d4 d6 Bb5 Bd7 Nc3 Nf6 O-O Be7 Re1 exd4 Nxd4 O-O Bxc6' },
    ],
  },
  // ---------- AVEC LES NOIRS ----------
  {
    id: 'sicilienne', name: 'Défense sicilienne', color: 'b', base: 'e4 c5',
    variants: [
      { id: 'sic-najdorf-fe2', name: 'Najdorf, 6.Fe2', line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6 Qd2 Nbd7 a4 Rc8' },
      { id: 'sic-najdorf-fg5', name: 'Najdorf, 6.Fg5', line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 g4 b5 Bxf6 Nxf6 g5 Nd7' },
      { id: 'sic-najdorf-fe3', name: 'Najdorf, 6.Fe3', line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7 g4 b5 g5 b4' },
      { id: 'sic-alapin', name: 'Variante Alapin', line: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5 dxe5 Nxe5 Bd7' },
      { id: 'sic-alapin-fc4', name: 'Variante Alapin, 6.Fc4', line: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 Bc4 Nb6 Bb3 d5 exd6 Qxd6 O-O Be6 Bxe6 Qxe6' },
      { id: 'sic-grandprix', name: 'Attaque Grand Prix', line: 'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6 f5 Nge7 fxe6 dxe6 d3 O-O' },
    ],
  },
  {
    id: 'caro-kann', name: 'Défense Caro-Kann', color: 'b', base: 'e4 c6',
    variants: [
      { id: 'ck-avance', name: 'Variante d\'avance', line: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6 c3 cxd4 cxd4 Nge7 Nc3 Ng6' },
      { id: 'ck-classique', name: 'Variante classique', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6 Bd2 Ngf6 O-O-O Be7' },
      { id: 'ck-classique-fd3', name: 'Variante classique, 8.Fd3', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 Bd3 Bxd3 Qxd3 e6 Bf4 Ngf6 O-O-O Be7' },
      { id: 'ck-echange', name: 'Variante d\'échange', line: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bd6' },
      { id: 'ck-2cav', name: 'Deux cavaliers', line: 'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 d4 Nf6 Bd3 dxe4 Nxe4 Nxe4 Qxe4 Nd7 c3 Nf6' },
    ],
  },
  {
    id: 'francaise', name: 'Défense française', color: 'b', base: 'e4 e6',
    variants: [
      { id: 'fr-avance', name: 'Variante d\'avance', line: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4 Nbd2 Na5 Rb1 Bd7 g3 Ne7' },
      { id: 'fr-avance-fe2', name: 'Variante d\'avance, 6.Fe2', line: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Be2 cxd4 cxd4 Nh6 Nc3 Nf5 Na4 Qa5+ Bd2 Bb4 Bc3 b5' },
      { id: 'fr-echange', name: 'Variante d\'échange', line: 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4 Nbd2 Nbd7 c3 c6' },
      { id: 'fr-winawer', name: 'Winawer', line: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4 Ne2 Nbc6 f4 Bd7' },
      { id: 'fr-tarrasch', name: 'Tarrasch', line: 'e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6 dxc5 Bxc5 O-O Nge7 Nb3 Bd6' },
    ],
  },
  {
    id: 'scandinave', name: 'Défense scandinave', color: 'b', base: 'e4 d5',
    variants: [
      { id: 'sca-qa5', name: 'Avec …Da5', line: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6 Bd2 c6 Qe2 Bb4 O-O-O Nbd7 a3 Bxc3 Bxc3 Qc7' },
      { id: 'sca-qa5-cf3', name: 'Avec …Da5, 4.Cf3', line: 'e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bf5 Ne5 c6 Bc4 e6 O-O Nbd7 Nxd7 Nxd7' },
      { id: 'sca-av-c3', name: 'Avance 2.e5, 3.c3', line: 'e4 d5 e5 c5 c3 d4 Bc4 Nc6 Nf3 e6 d3 Nge7 O-O Ng6 Re1 Be7' },
      { id: 'sca-av-d4', name: 'Avance 2.e5, 3.d4', line: 'e4 d5 e5 c5 d4 cxd4 Nf3 Bg4 Nbd2 e6 h3 Bh5 Be2 Nc6' },
      { id: 'sca-av-cf3-h3', name: 'Avance 2.e5, 3.Cf3 4.h3', line: 'e4 d5 e5 c5 Nf3 Bg4 h3 Bxf3 Bb5+ Nd7 Qxf3 a6 Bxd7+ Qxd7 d3 e6 Nd2 Ne7' },
      { id: 'sca-av-cf3-fe2', name: 'Avance 2.e5, 3.Cf3 4.Fe2', line: 'e4 d5 e5 c5 Nf3 Bg4 Be2 Nc6 c4 e6 cxd5 Qxd5 O-O Nge7 Nc3 Qd7' },
      { id: 'sca-av-f4', name: 'Avance 2.e5, 3.f4', line: 'e4 d5 e5 c5 f4 Nc6 Nf3 Nh6 d4 Bg4 dxc5 e6 Be3 Nf5 Bf2 g5' },
      { id: 'sca-d4', name: 'Contre 3.d4', line: 'e4 d5 exd5 Qxd5 d4 Nf6 Nf3 Bf5 c4 Qa5+ Bd2 Qb6 Qb3 Qxb3 axb3 c6 Nc3 e6' },
    ],
  },
];

export const OPENING_BY_ID = Object.fromEntries(OPENINGS.map(o => [o.id, o]));
export const VARIANT_BY_ID = Object.fromEntries(OPENINGS.flatMap(o => o.variants.map(v => [v.id, { ...v, opening: o }])));

export function lineMoves(line) { return line.trim().split(/\s+/); }

// Indices (dans la ligne) des coups du joueur.
export function userPlies(v, color) {
  return lineMoves(v.line).map((_, i) => i).filter(i => (i % 2 === 0 ? 'w' : 'b') === color);
}
// Étapes d'une variante : [{ from, to }] en nombre de coups du joueur.
export function stagesOf(v, color) {
  const n = userPlies(v, color).length; const out = []; let i = 0, k = 0;
  while (i < n) { const size = STAGE_SIZES[Math.min(k, STAGE_SIZES.length - 1)]; out.push({ from: i, to: Math.min(n, i + size) }); i += size; k++; }
  // Une dernière étape trop courte (1 coup) est fusionnée avec la précédente.
  if (out.length > 1 && out[out.length - 1].to - out[out.length - 1].from < 2) { const last = out.pop(); out[out.length - 1].to = last.to; }
  return out;
}

// ---------- Lignes perso ----------
// Ajoute à chaque ouverture les lignes que le joueur a créées (profil : customLines[ouverture] = [{ id, name, line }]).
export function applyCustomLines(custom = {}) {
  for (const o of OPENINGS) {
    for (const v of o.variants.filter(v => v.custom)) delete VARIANT_BY_ID[v.id];
    o.variants = o.variants.filter(v => !v.custom);
    for (const c of custom[o.id] || []) {
      const v = { id: c.id, name: c.name, line: c.line, custom: true };
      o.variants.push(v); VARIANT_BY_ID[v.id] = { ...v, opening: o };
    }
  }
}

// Vérifie qu'une ligne perso peut être ajoutée. Renvoie un message d'erreur, ou null si tout va bien.
export function checkCustomLine(o, line, ignoreId = null) {
  const ms = lineMoves(line); const base = lineMoves(o.base);
  if (base.some((m, i) => ms[i] !== m)) return 'La ligne doit commencer par les coups de base de l\'ouverture.';
  if (ms.length < base.length + 2) return 'Joue au moins un coup de plus pour chaque camp.';
  if (((ms.length - 1) % 2 === 0 ? 'w' : 'b') !== o.color) return 'Termine la ligne par un de tes coups.';
  for (const v of o.variants) {
    if (v.id === ignoreId) continue;
    const l = lineMoves(v.line);
    if (l.length >= ms.length && ms.every((m, i) => l[i] === m)) return `Cette ligne existe déjà dans « ${v.name} ».`;
    for (let i = 0; i < Math.min(l.length, ms.length); i++) {
      if (l[i] !== ms[i]) {
        const userMove = (i % 2 === 0 ? 'w' : 'b') === o.color;
        if (userMove) return `Au coup ${Math.floor(i / 2) + 1}, ta ligne joue ${frSan(ms[i])} mais « ${v.name} » joue ${frSan(l[i])} dans la même position. Il ne peut y avoir qu\'une seule réponse par position.`;
        break;
      }
    }
  }
  return null;
}
