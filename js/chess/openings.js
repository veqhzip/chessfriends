// Ouvertures à réviser. Chaque variante est une suite complète de coups (notation anglaise SAN,
// utilisée par le moteur) depuis la position de départ. L'appli fait jouer le bot pour la couleur
// adverse et demande au joueur de trouver ses coups.
// Règle : pour une même ouverture, une position donnée n'a qu'une seule bonne réponse (vérifié par les tests).

export const OPENINGS = [
  // ---------- AVEC LES BLANCS ----------
  {
    id: 'italienne', name: 'Partie italienne', color: 'w', base: 'e4 e5 Nf3 Nc6 Bc4',
    variants: [
      { id: 'ita-giuoco', name: 'Giuoco Piano', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2' },
      { id: 'ita-2cav', name: 'Deux cavaliers', line: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3' },
      { id: 'ita-2cav-fc5', name: 'Deux cavaliers, 4…Fc5', line: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O' },
      { id: 'ita-hongroise', name: 'Défense hongroise', line: 'e4 e5 Nf3 Nc6 Bc4 Be7 d4 d6 Nc3 Nf6 h3 O-O O-O' },
    ],
  },
  {
    id: 'londres', name: 'Système de Londres', color: 'w', base: 'd4 d5 Bf4',
    variants: [
      { id: 'lon-e6', name: 'Contre …e6', line: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3' },
      { id: 'lon-c5', name: 'Contre …c5', line: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3' },
      { id: 'lon-2c5', name: 'Contre 2…c5', line: 'd4 d5 Bf4 c5 e3 Nc6 c3 Nf6 Nd2' },
      { id: 'lon-kid', name: 'Contre …g6', line: 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3' },
    ],
  },
  {
    id: 'espagnole', name: 'Partie espagnole', color: 'w', base: 'e4 e5 Nf3 Nc6 Bb5',
    variants: [
      { id: 'esp-fermee', name: 'Espagnole fermée', line: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3' },
      { id: 'esp-berlin', name: 'Défense berlinoise', line: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+' },
      { id: 'esp-steinitz', name: 'Défense Steinitz', line: 'e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 Nc3 Nf6 O-O Be7 Re1' },
    ],
  },
  {
    id: 'gambit-dame', name: 'Gambit Dame', color: 'w', base: 'd4 d5 c4',
    variants: [
      { id: 'gd-refuse', name: 'Gambit Dame refusé', line: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4' },
      { id: 'gd-accepte', name: 'Gambit Dame accepté', line: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O' },
      { id: 'gd-slave', name: 'Défense slave', line: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4' },
    ],
  },
  // ---------- AVEC LES NOIRS ----------
  {
    id: 'sicilienne', name: 'Défense sicilienne', color: 'b', base: 'e4 c5',
    variants: [
      { id: 'sic-najdorf-fe2', name: 'Najdorf, 6.Fe2', line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7' },
      { id: 'sic-najdorf-fg5', name: 'Najdorf, 6.Fg5', line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7' },
      { id: 'sic-najdorf-fe3', name: 'Najdorf, 6.Fe3', line: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6' },
      { id: 'sic-alapin', name: 'Variante Alapin', line: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6' },
      { id: 'sic-grandprix', name: 'Attaque Grand Prix', line: 'e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 Bc4 e6' },
    ],
  },
  {
    id: 'caro-kann', name: 'Défense Caro-Kann', color: 'b', base: 'e4 c6',
    variants: [
      { id: 'ck-avance', name: 'Variante d\'avance', line: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6' },
      { id: 'ck-classique', name: 'Variante classique', line: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7' },
      { id: 'ck-echange', name: 'Variante d\'échange', line: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4' },
      { id: 'ck-2cav', name: 'Deux cavaliers', line: 'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6' },
    ],
  },
  {
    id: 'francaise', name: 'Défense française', color: 'b', base: 'e4 e6',
    variants: [
      { id: 'fr-avance', name: 'Variante d\'avance', line: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4' },
      { id: 'fr-echange', name: 'Variante d\'échange', line: 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O' },
      { id: 'fr-winawer', name: 'Winawer', line: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7' },
      { id: 'fr-tarrasch', name: 'Tarrasch', line: 'e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6' },
    ],
  },
  {
    id: 'scandinave', name: 'Défense scandinave', color: 'b', base: 'e4 d5',
    variants: [
      { id: 'sca-qa5', name: 'Avec …Da5', line: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 Bc4 e6 Bd2 c6' },
      { id: 'sca-qa5-cf3', name: 'Avec …Da5, 4.Cf3', line: 'e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bf5' },
      { id: 'sca-d4', name: 'Contre 3.d4', line: 'e4 d5 exd5 Qxd5 d4 Nf6 Nf3 Bf5 c4 Qa5+ Bd2 Qb6' },
    ],
  },
];

export const OPENING_BY_ID = Object.fromEntries(OPENINGS.map(o => [o.id, o]));
export const VARIANT_BY_ID = Object.fromEntries(OPENINGS.flatMap(o => o.variants.map(v => [v.id, { ...v, opening: o }])));

// Toutes les positions « de théorie » (pour classer un coup en « Théorie » pendant l'analyse).
export function lineMoves(line) { return line.trim().split(/\s+/); }
