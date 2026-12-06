// Génère les fichiers JSON des niveaux 11 à 50 (src/data/levels/n11.json … n50.json) et la liste
// d'imports de src/data/levels/index.ts. Les niveaux 1 à 10 sont écrits à la main et ne sont pas touchés.
// Usage : node scripts/generer-niveaux.ts [--verifier]
//
// Les fichiers JSON sont la référence du jeu : ce script n'est qu'un outil d'écriture (cartes et
// compositions décrites ici en quelques lignes, effectifs calculés pour viser une valeur ennemie).
// Après l'avoir relancé, vérifier l'équilibre avec `npm run progression`. Avec `--verifier`, il
// compare les fichiers existants à ce qu'il produirait, sans rien écrire (code 1 si différents).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CampaignLevel, EnemyWave } from '../src/data/campaign.ts';
import type { OrderId } from '../src/data/combat.ts';
import type { EnemyBlock, Zone } from '../src/data/prep.ts';
import { EFFETS_HORS_ENNEMI, SKILLS } from '../src/data/skills.ts';
import { TERRAIN_TYPES, type WallRect } from '../src/data/terrain.ts';
import { UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { footprint } from '../src/prep/formation.ts';
import { wallCells } from '../src/sim/walls.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'src/data/levels');

// ---------------------------------------------------------------- courbe de difficulté
// Repères du cahier §9 (valeur ennemie, prime) ; entre deux repères, progression géométrique.
// Au-delà du niveau 25 l'armée du joueur plafonne (capacités max ≈ 24 400 or) : la valeur ne
// croît plus que lentement, la difficulté vient du nombre (hordes), du terrain et des vagues. [Choix]
const VALEURS: readonly [number, number][] = [
  [10, 1725], [15, 4620], [20, 11613], [25, 24012], [30, 26500], [40, 31000], [50, 36000],
];
// Primes réduites après le test des niveaux 1 à 10 (docs/RETOURS_EQUILIBRAGE.md : 600 → 250 au
// niveau 10). Niveaux 11 à 50 [Choix, après test du joueur adroit] : les anciennes primes (310 → 4 200)
// suffisaient à elles seules à tout acheter vers le niveau 38 ; elles montent jusqu'à 350 au niveau
// 20 puis redescendent à 150 au niveau 45, l'essentiel de l'or venant des ennemis tués.
const PRIMES: readonly [number, number][] = [
  [10, 250], [20, 350], [30, 250], [45, 150], [50, 150],
];
// Part d'or (part des ennemis tués tant que le niveau n'est pas gagné) des niveaux 11 à 50 : 35 % au
// niveau 10 (ECONOMIE.partPremiere, niveaux 1 à 10 inchangés), puis baisse géométrique entre les
// repères. But : le joueur adroit (`npm run adroit`) ne peut pas tout acheter avant le niveau 45
// environ, sans niveau impossible (`npm run progression`). [Choix, après test]
const PARTS_OR: readonly [number, number][] = [
  [10, 0.35], [20, 0.14], [30, 0.026], [45, 0.0065], [50, 0.0065],
];

function interp(points: readonly [number, number][], n: number, geometric: boolean): number {
  for (let i = 1; i < points.length; i++) {
    const [n0, v0] = points[i - 1]!;
    const [n1, v1] = points[i]!;
    if (n <= n1) {
      const t = (n - n0) / (n1 - n0);
      return geometric ? v0 * (v1 / v0) ** t : v0 + (v1 - v0) * t;
    }
  }
  return points[points.length - 1]![1];
}

export const valeurCible = (n: number): number => Math.round(interp(VALEURS, n, n <= 25));
export const primeNiveau = (n: number): number => Math.round(interp(PRIMES, n, false) / 10) * 10;
/** Part d'or du niveau `n` (11 à 50), arrondie à 0,01 %. */
export const partOrNiveau = (n: number): number => Math.round(interp(PARTS_OR, n, true) * 10000) / 10000;

/**
 * Plafonds HÉROÏQUE (or) des niveaux 11 à 50 : l'ancienne règle (armée valant moins de 80 % de la
 * valeur ennemie, vagues comprises) convertie en or, en attendant une recherche niveau par niveau.
 * Les niveaux 1 à 10 sont réglés dans leur JSON d'après une armée gagnante (scripts/plafonds.ts,
 * vérifiés par tests/heroique.test.ts).
 */
export const PLAFONDS_HEROIQUES: Readonly<Record<number, number>> = {
  11: 1679, 12: 1967, 13: 2569, 14: 3150, 15: 3748, 16: 4471, 17: 5327, 18: 6374, 19: 7535, 20: 9244,
  21: 10788, 22: 12527, 23: 14567, 24: 20127, 25: 19295, 26: 19623, 27: 19847, 28: 25503, 29: 20975, 30: 21319,
  31: 21375, 32: 22076, 33: 22115, 34: 22655, 35: 22963, 36: 23094, 37: 23759, 38: 24303, 39: 24271, 40: 25103,
  41: 24859, 42: 25590, 43: 26215, 44: 26399, 45: 26303, 46: 26982, 47: 27295, 48: 28079, 49: 28527, 50: 28668,
};

export function plafondNiveau(n: number): number {
  const v = PLAFONDS_HEROIQUES[n];
  if (v === undefined) throw new Error(`niveau ${n} : plafond HÉROÏQUE manquant (PLAFONDS_HEROIQUES)`);
  return v;
}

// ---------------------------------------------------------------- description compacte
/** Un bloc : forme, part de la valeur (ou effectif fixe `n`), centre en y, largeur (unités sur le front). */
interface E {
  readonly f: ShapeId;
  readonly v?: number;
  readonly n?: number;
  readonly y?: number;
  readonly l?: number;
  /** Centre et largeur relatifs à la largeur maximale du niveau (y = yr × max / 2, largeur = lr × max). */
  readonly yr?: number;
  readonly lr?: number;
  readonly ordre?: OrderId;
  readonly attente?: number;
  readonly trajet?: readonly number[];
}
/** Un rang : blocs côte à côte (en y), du front vers l'arrière ; un nombre = espace vide (cases). */
type Rang = readonly E[] | number;

interface Vague {
  readonly t: number;
  /** D'où elle entre : derrière l'armée ennemie, ou par les deux flancs (haut et bas du champ). */
  readonly ou: 'arriere' | 'flancs';
  readonly ordre?: OrderId;
  readonly rangs: readonly Rang[];
}

interface Ctx {
  readonly champ: Zone;
  readonly zj: Zone;
  readonly ze: Zone;
  /** Abscisse du front ennemi. */
  readonly front: number;
  /** Fin (arrière) de l'armée ennemie principale. */
  readonly fond: number;
  /** Rangs posés (y compris les espaces), dans l'ordre de la description. */
  readonly rangs: readonly RangPose[];
}

interface Spec {
  readonly nom: string;
  readonly desc: string;
  readonly ordre: OrderId;
  readonly roi?: boolean;
  readonly objectif?: 'survivre';
  readonly duree: number;
  /** Front ennemi (x) ; le joueur est symétrique (défaut 12). */
  readonly front?: number;
  /** Profondeur et demi-hauteur de la zone du joueur (défaut : celle de l'écran de préparation). */
  readonly joueur?: readonly [number, number];
  /** Marge (en y) autour des zones (défaut 6, 10 avec des vagues de flanc). */
  readonly marge?: number;
  /** Espace entre deux rangs (défaut 1). */
  readonly ecart?: number;
  /**
   * Contre-attaque d'une armée en TENIR : les blocs des rangs indiqués (sauf tireurs : Triangles,
   * Pentagones) attendent `t` secondes puis marchent. Sans elle, une armée qui tient se laisse
   * user par petits paquets, et un niveau devient gagnable avec presque rien.
   */
  readonly contre?: { readonly t: number; readonly rangs: readonly number[] };
  /** Ville : la zone ennemie est élargie pour loger l'enceinte autour de l'armée. */
  readonly ville?: boolean;
  /** Profondeur maximale d'un bloc seul sur son rang (il s'élargit au besoin ; défaut 8). */
  readonly prof?: number;
  /** Largeur maximale d'un bloc qui s'élargit (défaut selon la tranche de niveaux). */
  readonly largeur?: number;
  /** Multiplie la valeur cible (réglage fin après simulation). */
  readonly k?: number;
  readonly rangs: readonly Rang[];
  readonly vagues?: readonly Vague[];
  /** Améliorations de l'ennemi (défaut : selon la tranche, voir amelDefaut). */
  readonly amel?: readonly string[];
  readonly terrain?: (c: Ctx) => WallRect[];
}

// ---------------------------------------------------------------- aides de terrain
const R = (type: WallRect['type'], x0: number, y0: number, x1: number, y1: number): WallRect => ({ type, x0, y0, x1, y1 });

/** Rivière verticale (x0..x1) sur toute la hauteur du champ, avec des ponts [centre y, largeur]. */
function riviere(c: Ctx, x0: number, x1: number, ponts: readonly (readonly [number, number])[]): WallRect[] {
  return [R('eau', x0, c.champ.minY, x1, c.champ.maxY), ...ponts.map(([y, w]) => R('pont', x0, y - w / 2, x1, y + w / 2))];
}

/** Enceinte (murs de 2 d'épaisseur) autour du rectangle intérieur, portes [centre y, largeur] sur la face avant (x0). */
function enceinte(x0: number, y0: number, x1: number, y1: number, portes: readonly (readonly [number, number])[], arriere = false): WallRect[] {
  const out = [R('mur', x0 - 2, y0 - 2, x0, y1 + 2), R('mur', x1, y0 - 2, x1 + 2, y1 + 2), R('mur', x0 - 2, y0 - 2, x1 + 2, y0), R('mur', x0 - 2, y1, x1 + 2, y1 + 2)];
  for (const [y, w] of portes) out.push(R('porte', x0 - 2, y - w / 2, x0, y + w / 2));
  if (arriere) for (const [y, w] of portes) out.push(R('porte', x1, y - w / 2, x1 + 2, y + w / 2));
  return out;
}

/** Emprise d'un bloc ennemi [x0, y0, x1, y1]. */
function emprise(b: EnemyBlock): [number, number, number, number] {
  const s = footprint(kindIndex(b.forme));
  return [b.x - (b.profondeur * s) / 2, b.y - (b.largeur * s) / 2, b.x + (b.profondeur * s) / 2, b.y + (b.largeur * s) / 2];
}

/** Redoute : enceinte autour des blocs (marge d'une case, alignée sur la grille du terrain), porte face au joueur. */
function fortAll(bs: readonly EnemyBlock[], porte: number): WallRect[] {
  if (bs.length === 0) return [];
  const e = bs.map(emprise);
  const x0 = Math.floor((Math.min(...e.map((r) => r[0])) - 1) / 2) * 2;
  const y0 = Math.floor((Math.min(...e.map((r) => r[1])) - 1) / 2) * 2;
  const x1 = Math.ceil((Math.max(...e.map((r) => r[2])) + 1) / 2) * 2;
  const y1 = Math.ceil((Math.max(...e.map((r) => r[3])) + 1) / 2) * 2;
  const yc = Math.round((y0 + y1) / 4) * 2;
  return enceinte(x0, y0, x1, y1, [[yc, porte]]);
}

const fort = (b: EnemyBlock, porte: number): WallRect[] => fortAll([b], porte);

/** Rangées de bâtiments (bandes [y0, y1]) de x0 à x1 : les rues sont entre les bandes. */
function rues(x0: number, x1: number, bandes: readonly (readonly [number, number])[], type: WallRect['type'] = 'batiment'): WallRect[] {
  return bandes.map(([y0, y1]) => R(type, x0, y0, x1, y1));
}

/** Rochers : carrés de côté `s` aux centres donnés. */
function rochers(s: number, centres: readonly (readonly [number, number])[]): WallRect[] {
  return centres.map(([x, y]) => R('roc', x - s / 2, y - s / 2, x + s / 2, y + s / 2));
}

// ---------------------------------------------------------------- les 40 niveaux
const C = 'cercle', K = 'carre', T = 'triangle', L = 'losange', P = 'pentagone', H = 'hexagone', V = 'cerfVolant', X = 'chevron';

const AMEL_1 = ['c_blades', 's_mail', 't_rapid', 'd_sabres'];
const AMEL_2 = [...AMEL_1, 'c_blades2', 's_wall', 's_pikes', 't_rapid2', 't_longbows', 'd_sabres2', 'h_plate', 'k_mounts'];
const AMEL_3 = [...AMEL_2, 's_thorns', 't_barbed', 'h_wide', 'd_blooded'];
const SPECS: Record<number, Spec> = {
  // ===== 11-20 : flanc refusé, rivières et ponts
  11: {
    nom: 'Le gué', ordre: 'marche', duree: 240, front: 14,
    desc: 'Une rivière coupe la plaine. L’ennemi la franchit par deux ponts : tenez les sorties.',
    terrain: (c) => riviere(c, -2, 2, [[-16, 8], [16, 8]]),
    rangs: [[{ f: K, v: 0.3, l: 30 }], [{ f: C, v: 0.3, l: 36 }], [{ f: T, v: 0.25, l: 30 }, { f: L, v: 0.075, y: -24, l: 6 }, { f: L, v: 0.075, y: 24, l: 6 }]],
  },
  12: {
    nom: 'Flanc refusé', ordre: 'marche', duree: 240,
    desc: 'L’aile gauche ennemie charge ; son aile droite reste en retrait et attend. Écrasez l’attaque avant qu’elle ne bouge.',
    rangs: [
      [{ f: K, v: 0.22, y: -17, l: 30 }, { f: C, v: 0.12, y: 17, l: 30, ordre: 'tenir' }],
      [{ f: C, v: 0.2, y: -17, l: 30 }, { f: T, v: 0.14, y: 17, l: 30, ordre: 'tenir' }],
      [{ f: L, v: 0.2, y: -17, l: 24 }, { f: T, v: 0.12, y: 17, l: 30, ordre: 'tenir' }],
    ],
  },
  13: {
    contre: { t: 25, rangs: [0, 2, 3] }, nom: 'Les deux ponts', ordre: 'tenir', duree: 300, front: 16,
    desc: 'L’ennemi attend derrière la rivière, archers en tête de pont. Il faut passer les ponts sous les flèches.',
    terrain: (c) => riviere(c, 6, 10, [[-20, 8], [20, 8]]),
    rangs: [[{ f: K, v: 0.18, y: -20, l: 14 }, { f: K, v: 0.18, y: 20, l: 14 }], [{ f: T, v: 0.32, l: 50 }], [{ f: C, v: 0.24, l: 50 }], [{ f: L, v: 0.08, l: 30 }]],
  },
  14: {
    nom: 'L’aile en retard', ordre: 'marche', duree: 240,
    desc: 'Le centre et la droite ennemis avancent ensemble ; la gauche part vingt secondes plus tard pour vous prendre de flanc.',
    rangs: [
      [{ f: K, v: 0.2, y: 10, l: 46 }, { f: L, v: 0.14, y: -26, l: 12, attente: 20 }],
      [{ f: C, v: 0.24, y: 10, l: 46 }, { f: C, v: 0.1, y: -26, l: 12, attente: 20 }],
      [{ f: T, v: 0.24, y: 10, l: 46 }, { f: H, n: 1, y: -26, l: 1, attente: 20 }],
    ],
  },
  15: {
    nom: 'La rivière large', ordre: 'marche', duree: 300, front: 16, joueur: [36, 36],
    desc: 'Une large rivière et trois ponts. L’armée ennemie se divise pour passer : frappez chaque colonne à la sortie de son pont.',
    terrain: (c) => riviere(c, -4, 4, [[-24, 8], [0, 8], [24, 8]]),
    rangs: [[{ f: K, v: 0.24, l: 40 }], [{ f: C, v: 0.24, l: 50 }], [{ f: T, v: 0.24, l: 44 }, { f: L, v: 0.07, y: -32, l: 6 }, { f: L, v: 0.07, y: 32, l: 6 }], [{ f: H, n: 2, y: -6, l: 2 }, { f: P, n: 1, y: 8, l: 1 }]],
  },
  16: {
    contre: { t: 30, rangs: [0, 2] }, nom: 'Le pont unique', ordre: 'tenir', duree: 300, front: 18, joueur: [36, 36],
    desc: 'Un seul pont, au centre. Les archers ennemis le tiennent sous leurs tirs ; des Losanges attendent ceux qui le passent.',
    terrain: (c) => riviere(c, 4, 10, [[0, 10]]),
    rangs: [[{ f: K, v: 0.22, l: 24 }], [{ f: T, v: 0.3, l: 40 }, { f: L, v: 0.09, y: -30, l: 8 }, { f: L, v: 0.09, y: 30, l: 8 }], [{ f: C, v: 0.2, l: 50 }], [{ f: P, n: 2, y: 0, l: 2 }]],
  },
  17: {
    contre: { t: 40, rangs: [0, 2] }, nom: 'Le crochet', ordre: 'tenir', duree: 300, joueur: [36, 36], marge: 10,
    desc: 'Le centre ennemi tient pendant que sa cavalerie fait le tour par le nord pour tomber sur vos arrières.',
    rangs: [
      [{ f: K, v: 0.22, l: 40 }, { f: L, v: 0.2, y: -38, l: 18, ordre: 'marche', trajet: [10, -46, -30, -46, -40, -10] }],
      [{ f: T, v: 0.26, l: 40 }, { f: V, n: 2, y: -38, l: 2, ordre: 'marche', trajet: [10, -46, -30, -46, -40, -10] }],
      [{ f: C, v: 0.22, l: 50 }],
    ],
  },
  18: {
    nom: 'Méandres', ordre: 'marche', duree: 300, front: 20, joueur: [36, 38],
    desc: 'Deux bras de rivière aux ponts décalés : l’ennemi serpente pour vous atteindre. Ses colonnes arrivent l’une après l’autre.',
    terrain: (c) => [...riviere(c, 8, 12, [[-28, 8], [28, 8]]), ...riviere(c, -6, -2, [[0, 10]])],
    rangs: [[{ f: K, v: 0.22, l: 44 }], [{ f: C, v: 0.24, l: 54 }], [{ f: T, v: 0.24, l: 44 }, { f: L, v: 0.06, y: -32, l: 6 }, { f: L, v: 0.06, y: 32, l: 6 }], [{ f: H, n: 3, y: 0, l: 3 }, { f: V, n: 2, y: 14, l: 2 }]],
  },
  19: {
    nom: 'L’oblique', ordre: 'marche', duree: 300, joueur: [40, 40],
    desc: 'Ordre oblique : l’aile droite ennemie attaque d’abord, le centre suit, la gauche ferme la marche. Une armée qui frappe en échelons.',
    rangs: [
      [{ f: K, v: 0.12, y: 34, l: 30 }, { f: K, v: 0.1, y: 0, l: 30, attente: 10 }, { f: K, v: 0.1, y: -34, l: 30, attente: 20 }],
      [{ f: C, v: 0.06, y: 34, l: 30 }, { f: C, v: 0.06, y: 0, l: 30, attente: 10 }, { f: L, v: 0.1, y: -34, l: 30, attente: 20 }],
      [{ f: T, v: 0.12, y: 34, l: 30 }, { f: T, v: 0.1, y: 0, l: 30, attente: 10 }, { f: T, v: 0.08, y: -34, l: 30, attente: 20 }],
      [{ f: H, n: 3, y: 0, l: 3, attente: 10 }, { f: V, n: 3, y: 34, l: 3 }],
    ],
  },
  20: {
    ville: true, largeur: 96, nom: 'La ville du fleuve', ordre: 'tenir', roi: true, duree: 420, front: 24, joueur: [40, 40],
    desc: 'Une ville fortifiée derrière un fleuve. Deux ponts mènent à ses deux portes ; ses archers tirent par-dessus l’eau.',
    terrain: (c) => [...riviere(c, 4, 10, [[-22, 8], [22, 8]]), ...enceinte(c.front - 2, c.ze.minY + 2, c.fond + 2, c.ze.maxY - 2, [[-22, 12], [22, 12]])],
    rangs: [[{ f: K, v: 0.2, l: 56 }], [{ f: T, v: 0.3, l: 56 }], [{ f: C, v: 0.2, l: 56 }], [{ f: L, v: 0.1, l: 40 }, { f: P, n: 3, y: 30, l: 1 }], [{ f: H, n: 4, y: 0, l: 4 }]],
  },

  // ===== 21-30 : hordes en vagues
  21: {
    nom: 'Première horde', ordre: 'marche', duree: 360, joueur: [40, 40],
    desc: 'Une armée ordinaire… puis deux hordes de Cercles surgissent derrière elle. Gardez des forces pour la suite.',
    rangs: [[{ f: K, v: 0.18, l: 60 }], [{ f: T, v: 0.18, l: 64 }, { f: L, v: 0.05, y: -42, l: 12 }, { f: L, v: 0.05, y: 42, l: 12 }]],
    vagues: [{ t: 10, ou: 'arriere', rangs: [[{ f: C, v: 0.25, l: 70 }]] }, { t: 22, ou: 'arriere', rangs: [[{ f: C, v: 0.2, l: 70 }], [{ f: H, n: 3, y: 0, l: 3 }]] }],
  },
  22: {
    nom: 'Marée', ordre: 'marche', duree: 360, joueur: [40, 40],
    desc: 'Trois vagues de plus en plus lourdes. La dernière apporte des Hexagones.',
    rangs: [[{ f: C, v: 0.15, l: 60 }], [{ f: T, v: 0.12, l: 40 }]],
    vagues: [
      { t: 20, ou: 'arriere', rangs: [[{ f: K, v: 0.15, l: 50 }], [{ f: C, v: 0.1, l: 60 }]] },
      { t: 45, ou: 'arriere', rangs: [[{ f: C, v: 0.15, l: 70 }], [{ f: T, v: 0.1, l: 50 }]] },
      { t: 75, ou: 'arriere', rangs: [[{ f: H, n: 6, y: 0, l: 6 }], [{ f: L, v: 0.1, l: 40 }]] },
    ],
  },
  23: {
    contre: { t: 30, rangs: [0] }, nom: 'Encerclement', ordre: 'tenir', duree: 360, joueur: [40, 40], marge: 16,
    desc: 'L’ennemi tient le terrain en face ; ses hordes arrivent par les deux flancs. Ne vous laissez pas prendre en tenaille.',
    rangs: [[{ f: K, v: 0.15, l: 50 }], [{ f: T, v: 0.18, l: 50 }], [{ f: H, n: 4, y: 0, l: 4 }]],
    vagues: [{ t: 30, ou: 'flancs', rangs: [[{ f: C, v: 0.24, l: 40 }]] }, { t: 60, ou: 'flancs', rangs: [[{ f: K, v: 0.12, l: 30 }], [{ f: L, v: 0.1, l: 20 }]] }],
  },
  24: {
    nom: 'Tenir la colline', k: 1.2, ordre: 'marche', duree: 150, objectif: 'survivre', joueur: [40, 40],
    desc: 'Objectif : tenir 2 minutes 30. Les vagues se succèdent sans répit ; il suffit qu’un soldat magenta soit encore debout au bout du compte.',
    rangs: [[{ f: K, v: 0.12, l: 60 }], [{ f: T, v: 0.1, l: 50 }]],
    vagues: [
      { t: 8, ou: 'arriere', rangs: [[{ f: C, v: 0.1, l: 70 }], [{ f: T, v: 0.1, l: 50 }]] },
      { t: 25, ou: 'arriere', rangs: [[{ f: K, v: 0.14, l: 60 }], [{ f: L, v: 0.12, l: 40 }]] },
      { t: 45, ou: 'arriere', rangs: [[{ f: K, v: 0.12, l: 70 }], [{ f: L, v: 0.1, l: 40 }], [{ f: H, n: 8, y: 0, l: 8 }]] },
    ],
  },
  25: {
    nom: 'La grande horde', ordre: 'marche', duree: 420, joueur: [44, 44],
    desc: 'Quatre vagues, des milliers de soldats. Une armée seule ne suffit pas : il faut durer.',
    rangs: [[{ f: K, v: 0.12, l: 60 }], [{ f: C, v: 0.1, l: 70 }], [{ f: T, v: 0.1, l: 60 }]],
    vagues: [
      { t: 12, ou: 'arriere', rangs: [[{ f: C, v: 0.12, l: 80 }], [{ f: T, v: 0.08, l: 60 }]] },
      { t: 28, ou: 'arriere', rangs: [[{ f: K, v: 0.1, l: 70 }], [{ f: L, v: 0.08, l: 40 }]] },
      { t: 44, ou: 'arriere', rangs: [[{ f: C, v: 0.1, l: 80 }], [{ f: H, n: 8, y: 0, l: 8 }]] },
      { t: 60, ou: 'arriere', rangs: [[{ f: V, n: 8, y: 0, l: 8 }], [{ f: X, n: 1, y: 0, l: 1 }]] },
    ],
  },
  26: {
    nom: 'Les rochers', ordre: 'marche', duree: 420, joueur: [48, 48], largeur: 150,
    desc: 'Des rochers éparpillent les hordes ennemies. Elles se reforment derrière eux : profitez des trous.',
    terrain: () => rochers(6, [[0, -30], [0, 0], [0, 30], [-6, -15], [-6, 15], [6, -45], [6, 45]]),
    rangs: [[{ f: C, v: 0.16, l: 80 }], [{ f: K, v: 0.14, l: 60 }], [{ f: T, v: 0.12, l: 60 }]],
    vagues: [
      { t: 15, ou: 'arriere', rangs: [[{ f: C, v: 0.14, l: 90 }], [{ f: L, v: 0.08, l: 40 }]] },
      { t: 40, ou: 'arriere', rangs: [[{ f: K, v: 0.12, l: 70 }], [{ f: H, n: 10, y: 0, l: 10 }]] },
    ],
  },
  27: {
    contre: { t: 30, rangs: [0] }, nom: 'Ressac', ordre: 'tenir', duree: 420, joueur: [48, 48], marge: 18,
    desc: 'Les vagues frappent tour à tour par les flancs puis par l’arrière de l’ennemi. Chaque reflux en annonce un autre.',
    rangs: [[{ f: K, v: 0.12, l: 60 }], [{ f: T, v: 0.14, l: 60 }]],
    vagues: [
      { t: 20, ou: 'flancs', rangs: [[{ f: C, v: 0.16, l: 50 }]] },
      { t: 50, ou: 'arriere', rangs: [[{ f: C, v: 0.12, l: 90 }], [{ f: K, v: 0.1, l: 70 }]] },
      { t: 80, ou: 'flancs', rangs: [[{ f: L, v: 0.1, l: 30 }], [{ f: V, n: 6, y: 0, l: 3 }]] },
      { t: 110, ou: 'arriere', rangs: [[{ f: H, n: 10, y: 0, l: 10 }], [{ f: T, v: 0.08, l: 60 }]] },
    ],
  },
  28: {
    nom: 'Le dernier carré', k: 1.25, ordre: 'marche', duree: 180, objectif: 'survivre', joueur: [48, 48], marge: 16,
    desc: 'Objectif : tenir 3 minutes, encerclé. Les hordes viennent de partout.',
    rangs: [[{ f: C, v: 0.12, l: 80 }], [{ f: K, v: 0.1, l: 60 }]],
    vagues: [
      { t: 15, ou: 'flancs', rangs: [[{ f: K, v: 0.14, l: 50 }]] },
      { t: 40, ou: 'arriere', rangs: [[{ f: K, v: 0.12, l: 70 }], [{ f: T, v: 0.1, l: 60 }]] },
      { t: 65, ou: 'flancs', rangs: [[{ f: L, v: 0.1, l: 30 }]] },
      { t: 90, ou: 'arriere', rangs: [[{ f: K, v: 0.1, l: 90 }], [{ f: H, n: 12, y: 0, l: 12 }]] },
    ],
  },
  29: {
    nom: 'Nuit sans fin', ordre: 'marche', duree: 480, joueur: [48, 48],
    desc: 'Cinq vagues. Les premières sont légères ; les dernières sont un mur de Carrés et de Cerfs-volants.',
    rangs: [[{ f: C, v: 0.12, l: 80 }], [{ f: T, v: 0.1, l: 60 }]],
    vagues: [
      { t: 20, ou: 'arriere', rangs: [[{ f: C, v: 0.12, l: 90 }]] },
      { t: 45, ou: 'arriere', rangs: [[{ f: K, v: 0.12, l: 70 }]] },
      { t: 70, ou: 'arriere', rangs: [[{ f: C, v: 0.1, l: 90 }], [{ f: L, v: 0.08, l: 40 }]] },
      { t: 95, ou: 'arriere', rangs: [[{ f: K, v: 0.1, l: 70 }], [{ f: V, n: 8, y: 0, l: 8 }]] },
      { t: 120, ou: 'arriere', rangs: [[{ f: H, n: 12, y: 0, l: 12 }], [{ f: X, n: 2, y: 0, l: 2 }]] },
    ],
  },
  30: {
    ville: true, nom: 'La ville assiégée', ordre: 'tenir', roi: true, duree: 480, front: 18, joueur: [48, 48],
    desc: 'Une ville en état de siège. Pendant que vous attaquez ses portes, ses renforts sortent par l’arrière en deux vagues.',
    terrain: (c) => enceinte(c.front - 2, c.ze.minY + 2, c.fond + 2, c.ze.maxY - 2, [[-20, 12], [20, 12]], true),
    rangs: [[{ f: K, v: 0.16, l: 70 }], [{ f: T, v: 0.18, l: 70 }], [{ f: C, v: 0.12, l: 70 }], [{ f: P, n: 4, y: 0, l: 4 }]],
    vagues: [
      { t: 40, ou: 'arriere', rangs: [[{ f: C, v: 0.14, l: 90 }], [{ f: L, v: 0.08, l: 40 }]] },
      { t: 90, ou: 'arriere', rangs: [[{ f: K, v: 0.1, l: 70 }], [{ f: H, n: 10, y: 0, l: 10 }]] },
    ],
  },

  // ===== 31-40 : couloirs, fortifications, noyau dur
  31: {
    nom: 'Les ruelles', ordre: 'marche', duree: 480, front: 20, joueur: [48, 48],
    desc: 'Des pâtés de maisons découpent le champ en trois rues. Les tirs ne traversent pas les murs : chaque rue est un combat.',
    terrain: (c) => rues(-8, 8, [[c.champ.minY, -40], [-28, -8], [8, 28], [40, c.champ.maxY]]),
    rangs: [[{ f: K, v: 0.22, lr: 1 }], [{ f: C, v: 0.18, lr: 1 }], [{ f: T, v: 0.24, lr: 1 }], [{ f: L, v: 0.08, yr: -0.6, lr: 0.3 }, { f: H, n: 6, y: 0, l: 3 }, { f: L, v: 0.08, yr: 0.6, lr: 0.3 }]],
  },
  32: {
    nom: 'Le noyau', ordre: 'marche', duree: 480, joueur: [48, 48],
    desc: 'Au cœur de l’armée ennemie, un noyau d’Hexagones et de Cerfs-volants. Les rangs légers s’effacent ; le noyau, lui, ne recule pas.',
    rangs: [[{ f: C, v: 0.16, lr: 1 }], [{ f: K, v: 0.12, yr: -0.6, lr: 0.35 }, { f: H, n: 16, y: 0, l: 4 }, { f: K, v: 0.12, yr: 0.6, lr: 0.35 }], [{ f: T, v: 0.2, lr: 1 }], [{ f: V, n: 10, y: 0, l: 5 }], [{ f: C, v: 0.08, lr: 1 }]],
  },
  33: {
    contre: { t: 35, rangs: [2, 3, 4] }, nom: 'Redoutes', ordre: 'tenir', duree: 540, front: 22, joueur: [48, 48],
    desc: 'Trois redoutes murées, chacune avec sa porte, couvrent la ligne ennemie. On peut passer entre elles… sous les flèches des trois.',
    terrain: (c) => c.rangs[0]!.blocs.flatMap((b) => fort(b, 6)),
    rangs: [[{ f: T, n: 216, yr: -0.6, l: 18 }, { f: T, n: 216, y: 0, l: 18 }, { f: T, n: 216, yr: 0.6, l: 18 }], 6, [{ f: K, v: 0.24, lr: 1 }], [{ f: C, v: 0.14, lr: 1 }], [{ f: L, v: 0.1, yr: -0.6, lr: 0.3 }, { f: P, n: 4, y: 0, l: 4 }, { f: L, v: 0.1, yr: 0.6, lr: 0.3 }]],
  },
  34: {
    contre: { t: 30, rangs: [0, 2, 3] }, nom: 'Le défilé', ordre: 'tenir', duree: 540, front: 22, joueur: [48, 48],
    desc: 'Un défilé entre deux masses rocheuses : un passage de vingt pas. L’ennemi l’attend à la sortie.',
    terrain: (c) => [R('roc', -10, c.champ.minY, 10, -10), R('roc', -10, 10, 10, c.champ.maxY)],
    rangs: [[{ f: K, v: 0.24, lr: 0.6 }], [{ f: T, v: 0.28, lr: 0.9 }], [{ f: C, v: 0.14, lr: 1 }], [{ f: H, n: 10, y: 0, l: 10 }, { f: V, n: 6, yr: 0.5, l: 6 }]],
  },
  35: {
    nom: 'Trois rues', ordre: 'marche', duree: 540, front: 20, joueur: [48, 48],
    desc: 'Trois rues entre de grands bâtiments. Une colonne ennemie s’engage dans chacune ; la plus lourde est au centre.',
    terrain: (c) => rues(-12, 10, [[c.champ.minY, -34], [-22, -8], [8, 22], [34, c.champ.maxY]]),
    rangs: [[{ f: K, v: 0.12, yr: -0.5, lr: 0.4 }, { f: X, n: 2, y: 0, l: 2 }, { f: K, v: 0.12, yr: 0.5, lr: 0.4 }], [{ f: C, v: 0.16, lr: 1 }], [{ f: T, v: 0.22, lr: 1 }], [{ f: L, v: 0.06, yr: -0.6, lr: 0.3 }, { f: H, n: 8, y: 0, l: 8 }, { f: L, v: 0.06, yr: 0.6, lr: 0.3 }]],
  },
  36: {
    contre: { t: 40, rangs: [0, 1] }, nom: 'La citadelle', ordre: 'tenir', roi: true, duree: 540, front: 18, joueur: [48, 48],
    desc: 'Une petite citadelle abrite le noyau dur de l’ennemi et son Roi. Son armée de campagne l’entoure.',
    terrain: (c) => fortAll([...c.rangs[4]!.blocs, ...c.rangs[5]!.blocs].filter((b) => b.y === 0), 6),
    rangs: [[{ f: K, v: 0.2, lr: 1 }], [{ f: C, v: 0.14, lr: 1 }], [{ f: T, v: 0.22, lr: 1 }], 6, [{ f: T, v: 0.06, yr: -0.6, lr: 0.3 }, { f: H, n: 12, y: 0, l: 4 }, { f: T, v: 0.06, yr: 0.6, lr: 0.3 }], [{ f: L, v: 0.05, yr: -0.6, lr: 0.3 }, { f: X, n: 2, y: 0, l: 2 }, { f: L, v: 0.05, yr: 0.6, lr: 0.3 }], 4],
  },
  37: {
    contre: { t: 40, rangs: [4, 5, 6] }, nom: 'Bastions', ordre: 'tenir', duree: 540, front: 22, joueur: [52, 50],
    desc: 'Trois bastions murés en quinconce. Brisez-en un pour ouvrir la ligne, ou passez entre eux sous le feu croisé.',
    terrain: (c) => [...c.rangs[0]!.blocs, ...c.rangs[2]!.blocs].flatMap((b) => fort(b, 6)),
    rangs: [[{ f: T, n: 150, yr: -0.45, l: 15 }, { f: T, n: 150, yr: 0.45, l: 15 }], 6, [{ f: T, n: 200, y: 0, l: 20 }], 6, [{ f: K, v: 0.3, lr: 1 }], [{ f: C, v: 0.14, lr: 1 }], [{ f: H, n: 10, y: 0, l: 10 }, { f: L, v: 0.06, yr: 0.6, lr: 0.3 }, { f: L, v: 0.06, yr: -0.6, lr: 0.3 }]],
  },
  38: {
    nom: 'Le goulet', ordre: 'marche', duree: 540, front: 22, joueur: [52, 50],
    desc: 'Un goulet entre des bâtiments, et des hordes qui s’y engouffrent par vagues. Bouchez-le.',
    terrain: (c) => [R('batiment', -8, c.champ.minY, 8, -14), R('batiment', -8, 14, 8, c.champ.maxY)],
    rangs: [[{ f: K, v: 0.12, lr: 0.6 }], [{ f: C, v: 0.1, lr: 0.8 }], [{ f: T, v: 0.12, lr: 0.8 }]],
    vagues: [
      { t: 30, ou: 'arriere', rangs: [[{ f: C, v: 0.14, lr: 1 }], [{ f: K, v: 0.12, lr: 1 }]] },
      { t: 70, ou: 'arriere', rangs: [[{ f: C, v: 0.1, lr: 1 }], [{ f: L, v: 0.08, lr: 0.6 }]] },
      { t: 110, ou: 'arriere', rangs: [[{ f: H, n: 14, y: 0, l: 14 }], [{ f: X, n: 2, y: 0, l: 2 }]] },
    ],
  },
  39: {
    nom: 'Le mur de fer', ordre: 'marche', duree: 540, joueur: [52, 50],
    desc: 'Un front de Chevrons et d’Hexagones, épaulé par des Carrés. Rien ne passe ; tout doit tomber.',
    rangs: [[{ f: X, n: 4, y: 0, l: 4 }, { f: H, n: 12, yr: -0.3, l: 6 }, { f: H, n: 12, yr: 0.3, l: 6 }], [{ f: K, v: 0.24, lr: 1 }], [{ f: C, v: 0.12, lr: 1 }], [{ f: T, v: 0.2, lr: 1 }], [{ f: V, n: 12, y: 0, l: 6 }]],
  },
  40: {
    amel: AMEL_3, ville: true, nom: 'La ville haute', ordre: 'tenir', roi: true, duree: 600, front: 18, joueur: [52, 50],
    desc: 'Une ville à double enceinte : ruelles dans la ville basse, citadelle dans la ville haute. Le Roi ennemi y attend.',
    terrain: (c) => [
      ...enceinte(c.front - 2, c.ze.minY + 2, c.fond + 2, c.ze.maxY - 2, [[-40, 12], [0, 10], [40, 12]]),
      ...rues(c.rangs[3]!.x0 + 2, c.rangs[3]!.x1 - 2, [[c.ze.minY + 2, -44], [-30, -10], [10, 30], [44, c.ze.maxY - 2]]),
      ...fortAll([...c.rangs[6]!.blocs, ...c.rangs[7]!.blocs].filter((b) => b.y === 0), 6),
    ],
    rangs: [8, [{ f: K, v: 0.18, lr: 1 }], [{ f: T, v: 0.2, lr: 1 }], 14, [{ f: C, v: 0.12, lr: 1 }], 6, [{ f: L, v: 0.06, yr: -0.6, lr: 0.3 }, { f: H, n: 12, y: 0, l: 4 }, { f: L, v: 0.06, yr: 0.6, lr: 0.3 }], [{ f: P, n: 4, yr: -0.6, l: 4 }, { f: X, n: 2, y: 0, l: 2 }, { f: P, n: 4, yr: 0.6, l: 4 }], 4],
  },

  // ===== 41-50 : variantes plus intenses
  41: {
    nom: 'Le fleuve en crue', ordre: 'marche', duree: 600, front: 22, joueur: [56, 52],
    desc: 'Un fleuve en crue, deux ponts étroits, et une armée immense qui veut passer. Elle arrive par grappes : ne la laissez pas se reformer.',
    terrain: (c) => riviere(c, -6, 6, [[-30, 8], [30, 8]]),
    rangs: [[{ f: K, v: 0.16, lr: 1 }], [{ f: C, v: 0.3, lr: 1 }], [{ f: T, v: 0.16, lr: 1 }], [{ f: L, v: 0.08, lr: 0.5 }, { f: H, n: 10, yr: 0.7, l: 5 }, { f: V, n: 10, yr: -0.7, l: 5 }]],
  },
  42: {
    nom: 'Flancs de fer', ordre: 'marche', duree: 600, joueur: [56, 52],
    desc: 'Flanc refusé, version lourde : la droite ennemie (Chevrons, Hexagones) enfonce votre aile pendant que sa gauche attend quarante secondes.',
    rangs: [
      [{ f: X, n: 3, yr: 0.5, l: 3 }, { f: C, v: 0.16, yr: -0.5, lr: 0.45, attente: 40 }],
      [{ f: H, n: 14, yr: 0.5, l: 7 }, { f: K, v: 0.1, yr: -0.5, lr: 0.45, attente: 40 }],
      [{ f: K, v: 0.12, yr: 0.5, lr: 0.45 }, { f: T, v: 0.1, yr: -0.5, lr: 0.45, attente: 40 }],
      [{ f: C, v: 0.16, yr: 0.5, lr: 0.45 }, { f: L, v: 0.05, yr: -0.5, lr: 0.45, attente: 40 }],
      [{ f: T, v: 0.12, yr: 0.5, lr: 0.45 }],
    ],
  },
  43: {
    nom: 'La horde infinie', ordre: 'marche', duree: 600, joueur: [56, 52], marge: 18,
    desc: 'Six vagues, de l’arrière et des flancs, pendant plus de deux minutes. Gérez vos forces : la dernière est la pire.',
    rangs: [[{ f: C, v: 0.12, lr: 1 }], [{ f: K, v: 0.08, lr: 0.8 }]],
    vagues: [
      { t: 20, ou: 'arriere', rangs: [[{ f: C, v: 0.14, lr: 1 }]] },
      { t: 40, ou: 'flancs', rangs: [[{ f: C, v: 0.1, l: 70 }]] },
      { t: 65, ou: 'arriere', rangs: [[{ f: K, v: 0.1, lr: 1 }], [{ f: T, v: 0.08, lr: 1 }]] },
      { t: 90, ou: 'flancs', rangs: [[{ f: L, v: 0.06, l: 40 }]] },
      { t: 115, ou: 'arriere', rangs: [[{ f: C, v: 0.12, lr: 1 }], [{ f: V, n: 10, y: 0, l: 10 }]] },
      { t: 140, ou: 'arriere', rangs: [[{ f: H, n: 16, y: 0, l: 16 }], [{ f: X, n: 3, y: 0, l: 3 }], [{ f: K, v: 0.08, lr: 1 }]] },
    ],
  },
  44: {
    contre: { t: 40, rangs: [2, 3, 5] }, nom: 'Les faubourgs', ordre: 'tenir', duree: 600, front: 22, joueur: [56, 52],
    desc: 'Faubourgs bâtis et redoutes : l’ennemi tient chaque îlot. Les rues sont étroites, les portes nombreuses.',
    terrain: (c) => [...rues(-8, 8, [[c.champ.minY, -44], [-32, -10], [10, 32], [44, c.champ.maxY]]), ...c.rangs[0]!.blocs.filter((b) => b.forme === T).flatMap((b) => fort(b, 6))],
    rangs: [[{ f: T, n: 180, yr: -0.4, l: 18 }, { f: K, n: 400, y: 0, l: 20 }, { f: T, n: 180, yr: 0.4, l: 18 }], 6, [{ f: K, v: 0.12, lr: 1 }], [{ f: C, v: 0.3, lr: 1 }], [{ f: T, v: 0.14, lr: 0.6 }], [{ f: H, n: 14, y: 0, l: 7 }, { f: L, v: 0.06, yr: -0.6, lr: 0.3 }, { f: L, v: 0.06, yr: 0.6, lr: 0.3 }]],
  },
  45: {
    nom: 'Siège inversé', ordre: 'marche', duree: 240, objectif: 'survivre', joueur: [56, 52], marge: 18,
    desc: 'Objectif : tenir 4 minutes face à une marée de soldats, qui arrivent de face, de derrière et des côtés.',
    rangs: [[{ f: C, v: 0.14, lr: 1 }], [{ f: K, v: 0.1, lr: 1 }], [{ f: T, v: 0.08, lr: 1 }]],
    vagues: [
      { t: 30, ou: 'flancs', rangs: [[{ f: C, v: 0.12, l: 80 }]] },
      { t: 70, ou: 'arriere', rangs: [[{ f: K, v: 0.1, lr: 1 }], [{ f: L, v: 0.08, lr: 0.6 }]] },
      { t: 110, ou: 'flancs', rangs: [[{ f: C, v: 0.1, l: 80 }], [{ f: L, v: 0.06, l: 40 }]] },
      { t: 150, ou: 'arriere', rangs: [[{ f: H, n: 16, y: 0, l: 16 }], [{ f: C, v: 0.1, lr: 1 }]] },
    ],
  },
  46: {
    nom: 'Le noyau ardent', ordre: 'marche', duree: 600, joueur: [56, 52],
    desc: 'Un noyau dur (Hexagones, Cerfs-volants, Chevrons) au milieu d’une horde de Cercles. Tant que le noyau tient, la horde suit.',
    rangs: [[{ f: C, v: 0.3, lr: 1 }], [{ f: C, v: 0.1, yr: -0.55, lr: 0.4 }, { f: X, n: 4, y: 0, l: 4 }, { f: C, v: 0.1, yr: 0.55, lr: 0.4 }], [{ f: K, v: 0.08, yr: -0.55, lr: 0.4 }, { f: H, n: 18, y: 0, l: 6 }, { f: K, v: 0.08, yr: 0.55, lr: 0.4 }], [{ f: T, v: 0.12, lr: 1 }], [{ f: V, n: 14, y: 0, l: 7 }]],
  },
  47: {
    contre: { t: 35, rangs: [0, 1, 2] }, nom: 'Le labyrinthe', ordre: 'tenir', duree: 600, front: 24, joueur: [56, 52],
    desc: 'Un dédale de bâtiments et de rochers en chicane. Les routes se croisent ; les archers ennemis tiennent les sorties.',
    terrain: (c) => [
      ...rues(-14, -6, [[c.champ.minY, -50], [-34, -4], [12, 40], [56, c.champ.maxY]]),
      ...rues(4, 12, [[c.champ.minY, -60], [-44, -14], [2, 30], [46, c.champ.maxY]]),
      ...rochers(4, [[-2, -54], [-2, 6], [-2, 50]]),
    ],
    rangs: [[{ f: K, v: 0.16, lr: 1 }], [{ f: C, v: 0.26, lr: 1 }], [{ f: H, n: 14, y: 0, l: 7 }, { f: L, v: 0.06, yr: -0.6, lr: 0.3 }, { f: L, v: 0.06, yr: 0.6, lr: 0.3 }], [{ f: T, v: 0.24, lr: 1 }]],
  },
  48: {
    nom: 'L’avalanche', ordre: 'marche', duree: 660, joueur: [56, 54], largeur: 200,
    desc: 'Une avalanche : plus de vingt mille soldats d’un seul bloc. Tenez le choc.',
    rangs: [[{ f: K, v: 0.1, lr: 1 }], [{ f: C, v: 0.6, lr: 1 }], [{ f: T, v: 0.1, lr: 1 }], [{ f: L, v: 0.05, lr: 0.5 }, { f: H, n: 10, yr: 0.65, l: 5 }, { f: H, n: 10, yr: -0.65, l: 5 }]],
  },
  49: {
    contre: { t: 45, rangs: [2] }, ville: true, nom: 'Les portes du nord', ordre: 'tenir', duree: 660, front: 26, joueur: [56, 54],
    desc: 'Un fleuve, puis un rempart à trois portes. Les renforts ennemis sortent de la ville en deux vagues.',
    terrain: (c) => [...riviere(c, -4, 4, [[-40, 8], [0, 8], [40, 8]]), ...enceinte(c.front - 2, c.ze.minY + 2, c.fond + 2, c.ze.maxY - 2, [[-40, 12], [0, 12], [40, 12]], true)],
    rangs: [[{ f: K, v: 0.12, lr: 1 }], [{ f: T, v: 0.16, lr: 1 }], [{ f: C, v: 0.2, lr: 1 }], [{ f: P, n: 6, y: 0, l: 6 }, { f: H, n: 8, yr: -0.5, l: 4 }, { f: H, n: 8, yr: 0.5, l: 4 }]],
    vagues: [
      { t: 50, ou: 'arriere', rangs: [[{ f: C, v: 0.16, lr: 1 }], [{ f: L, v: 0.06, lr: 0.6 }]] },
      { t: 110, ou: 'arriere', rangs: [[{ f: K, v: 0.08, lr: 1 }], [{ f: V, n: 12, y: 0, l: 6 }, { f: X, n: 2, yr: 0.4, l: 2 }]] },
    ],
  },
  50: {
    ville: true, nom: 'La capitale', ordre: 'tenir', roi: true, duree: 720, front: 22, joueur: [56, 56], marge: 18,
    desc: 'Finale. La capitale : rempart, ville basse en ruelles, citadelle du Roi, et ses armées de secours qui arrivent par les flancs. Tout ce que vous avez appris.',
    terrain: (c) => [
      ...enceinte(c.front - 2, c.ze.minY + 2, c.fond + 2, c.ze.maxY - 2, [[-50, 12], [0, 12], [50, 12]]),
      ...rues(c.rangs[2]!.x0 + 2, c.rangs[2]!.x1 - 2, [[c.ze.minY + 2, -56], [-42, -12], [12, 42], [56, c.ze.maxY - 2]]),
      ...fortAll([...c.rangs[5]!.blocs, ...c.rangs[6]!.blocs].filter((b) => b.y === 0), 6),
    ],
    rangs: [[{ f: K, v: 0.12, lr: 1 }], [{ f: T, v: 0.12, lr: 1 }], 14, [{ f: C, v: 0.3, lr: 1 }], 6, [{ f: L, v: 0.04, yr: -0.6, lr: 0.3 }, { f: H, n: 14, y: 0, l: 5 }, { f: L, v: 0.04, yr: 0.6, lr: 0.3 }], [{ f: P, n: 4, yr: -0.6, l: 4 }, { f: X, n: 3, y: 0, l: 3 }, { f: P, n: 4, yr: 0.6, l: 4 }], 4],
    vagues: [
      { t: 60, ou: 'flancs', rangs: [[{ f: C, v: 0.14, y: -18, l: 56 }], [{ f: K, v: 0.04, y: -18, l: 56 }]] },
      { t: 120, ou: 'flancs', rangs: [[{ f: L, v: 0.04, y: -18, l: 40 }], [{ f: V, n: 12, y: -18, l: 6 }]] },
    ],
  },
};

// ---------------------------------------------------------------- construction
const or = (f: ShapeId): number => UNITS[kindIndex(f)]!.or;
const fp = (f: ShapeId): number => footprint(kindIndex(f));
const even = (v: number, up: boolean): number => (up ? Math.ceil(v / 2) * 2 : Math.floor(v / 2) * 2);

/** Effectifs de chaque bloc : les blocs à effectif fixe d'abord, le reste de la valeur réparti par parts. */
/** Ajoute l'attente de contre-attaque aux blocs concernés. */
function withCounter(spec: Spec): Spec {
  const c = spec.contre;
  if (!c) return spec;
  const rangs = spec.rangs.map((r, i) =>
    typeof r === 'number' || !c.rangs.includes(i)
      ? r
      : r.map((e) => (e.ordre !== undefined || e.attente !== undefined || e.trajet !== undefined || e.f === T || e.f === P ? e : { ...e, attente: c.t })),
  );
  return { ...spec, rangs };
}

function counts(spec: Spec, target: number): Map<E, number> {
  const flat = (r: readonly Rang[]): E[] => r.flatMap((x) => (typeof x === 'number' ? [] : x));
  const all: E[] = [...flat(spec.rangs), ...(spec.vagues ?? []).flatMap((v) => flat(v.rangs))];
  let fixed = 0;
  let parts = 0;
  for (const e of all) {
    if (e.n !== undefined) fixed += e.n * or(e.f);
    else parts += e.v ?? 0;
  }
  const rest = Math.max(0, target - fixed);
  const m = new Map<E, number>();
  for (const e of all) m.set(e, e.n !== undefined ? e.n : Math.round((rest * (e.v ?? 0)) / Math.max(1e-9, parts) / or(e.f)));
  return m;
}

/** Un rang posé : abscisses occupées et ses blocs. */
interface RangPose {
  readonly x0: number;
  readonly x1: number;
  readonly blocs: EnemyBlock[];
}

interface Built {
  readonly blocs: EnemyBlock[];
  readonly rangs: RangPose[];
  /** Profondeur occupée (cases). */
  readonly depth: number;
  readonly halfY: number;
}

/** Empile les rangs à partir de x0 (vers +x) ; renvoie les blocs et l'encombrement. */
function stack(rangs: readonly Rang[], n: Map<E, number>, x0: number, ecart: number, prof = 10, maxL = 100): Built {
  const blocs: EnemyBlock[] = [];
  const poses: RangPose[] = [];
  let x = x0;
  let halfY = 0;
  for (const rang of rangs) {
    if (typeof rang === 'number') {
      poses.push({ x0: x, x1: x + rang, blocs: [] });
      x += rang;
      continue;
    }
    const mine: EnemyBlock[] = [];
    let d = 0;
    const spans: [number, number][] = [];
    for (const e of rang) {
      const count = n.get(e) ?? 0;
      const base = e.lr !== undefined ? Math.round(e.lr * maxL) : (e.l ?? 1);
      if (count <= 0 || base <= 0) continue;
      // Un bloc seul sur son rang s'élargit plutôt que de s'allonger vers l'arrière.
      const l = rang.length === 1 ? Math.max(base, Math.min(maxL, Math.ceil(count / prof))) : base;
      const largeur = Math.min(l, count);
      const profondeur = Math.max(1, Math.round(count / largeur));
      const s = fp(e.f);
      const y = e.yr !== undefined ? Math.round((e.yr * maxL) / 2) : (e.y ?? 0);
      const half = (largeur * s) / 2;
      for (const [a, b] of spans) if (y - half < b && y + half > a) throw new Error(`blocs superposés dans un rang (${e.f}, y = ${y}, largeur ${largeur})`);
      spans.push([y - half, y + half]);
      halfY = Math.max(halfY, Math.abs(y) + half);
      const b: { -readonly [K in keyof EnemyBlock]: EnemyBlock[K] } = { forme: e.f, x: x + (profondeur * s) / 2, y, profondeur, largeur };
      if (e.ordre !== undefined) b.ordre = e.ordre;
      if (e.attente !== undefined) b.attente = e.attente;
      if (e.trajet !== undefined) b.trajet = [...e.trajet];
      blocs.push(b);
      mine.push(b);
      d = Math.max(d, profondeur * s);
    }
    poses.push({ x0: x, x1: x + d, blocs: mine });
    x += d + ecart;
  }
  return { blocs, rangs: poses, depth: x - x0, halfY };
}

/** Blocs d'une vague de flanc : chaque bloc est coupé en deux, un en haut et un en bas du champ, front vers le centre. */
function flankWave(v: Vague, n: Map<E, number>, champ: Zone): EnemyBlock[] {
  const out: EnemyBlock[] = [];
  let off = 1;
  for (const rang of v.rangs) {
    if (typeof rang === 'number') {
      off += rang;
      continue;
    }
    let d = 0;
    for (const e of rang) {
      const count = n.get(e) ?? 0;
      if (count <= 0) continue;
      const s = fp(e.f);
      const prof = Math.max(1, Math.min(e.l ?? 40, Math.ceil(count / 2))); // le long de x
      const larg = Math.max(1, Math.round(count / 2 / prof)); // le long de y
      const x = e.y ?? 0;
      for (const side of [-1, 1]) {
        const y = side < 0 ? champ.minY + off + (larg * s) / 2 : champ.maxY - off - (larg * s) / 2;
        out.push({ forme: e.f, x, y, profondeur: prof, largeur: larg });
      }
      d = Math.max(d, larg * s);
    }
    off += d + 1;
  }
  return out;
}

// Améliorations ennemies par tranche. [Choix] Le joueur simulé possède tout l'arbre vers le niveau 21 :
// sans elles, une armée améliorée vaut environ trois fois son or face à un ennemi nu. L'arbre entier
// pour l'ennemi rendait les niveaux 41-50 imperdables… pour lui (armée maximale battue).
function amelDefaut(num: number): readonly string[] {
  return num <= 20 ? [] : num <= 30 ? AMEL_1 : num <= 40 ? AMEL_2 : AMEL_3;
}

const DEFAULT_ZJ: Zone = { minX: -44, minY: -32, maxX: -12, maxY: 32 };

function build(num: number, raw: Spec): CampaignLevel {
  const spec = withCounter(raw);
  const target = Math.round(valeurCible(num) * (spec.k ?? 1));
  const n = counts(spec, target);
  const front = spec.front ?? 12;
  const ecart = spec.ecart ?? 1;
  const maxL = spec.largeur ?? (num <= 20 ? 70 : num <= 30 ? 110 : num <= 40 ? 140 : 170);
  const main = stack(spec.rangs, n, front, ecart, spec.prof, maxL);
  const fond = even(front + main.depth, true);
  // Zone du joueur : au moins assez grande pour l'armée qu'il peut avoir à ce stade (≈ 4 000 unités au maximum).
  const band: readonly [number, number] = num <= 15 ? [40, 40] : num <= 20 ? [44, 44] : num <= 30 ? [48, 48] : num <= 40 ? [52, 50] : [56, 52];
  const pd = Math.max(spec.joueur?.[0] ?? 0, band[0]);
  const ph = Math.max(spec.joueur?.[1] ?? 0, band[1]);
  const zj: Zone = { minX: -front - pd, minY: -ph, maxX: -front, maxY: ph };
  const zeHalf = even(Math.max(32, main.halfY + (spec.ville ? 4 : 1)), true);
  const ze: Zone = { minX: front, minY: -zeHalf, maxX: fond, maxY: zeHalf };
  const flank = (spec.vagues ?? []).some((v) => v.ou === 'flancs');
  const marge = spec.marge ?? (flank ? 10 : 6);
  // Vagues de l'arrière : une bande derrière l'armée (les vagues partent avant l'arrivée de la suivante).
  let back = 0;
  const backWaves = (spec.vagues ?? []).filter((v) => v.ou === 'arriere');
  let backHalf = 0;
  for (const v of backWaves) {
    const s = stack(v.rangs, n, 0, 1, spec.prof, maxL);
    back = Math.max(back, s.depth);
    backHalf = Math.max(backHalf, s.halfY);
  }
  const halfY = even(Math.max(ph, zeHalf, backHalf + 1) + marge, true);
  const champ: Zone = { minX: even(zj.minX - 6, false), minY: -halfY, maxX: even(fond + (back > 0 ? back + 6 : 0) + 6, true), maxY: halfY };
  const ctx: Ctx = { champ, zj, ze, front, fond, rangs: main.rangs };
  const terrain = spec.terrain ? spec.terrain(ctx) : [];
  const vagues: EnemyWave[] = (spec.vagues ?? []).map((v) => {
    const blocs = v.ou === 'arriere' ? stack(v.rangs, n, fond + 4, 1, spec.prof, maxL).blocs : flankWave(v, n, champ);
    const w: { -readonly [K in keyof EnemyWave]: EnemyWave[K] } = { temps: v.t, blocs };
    if (v.ordre) w.ordre = v.ordre;
    return w;
  });
  const lvl: { -readonly [K in keyof CampaignLevel]: CampaignLevel[K] } = {
    numero: num,
    id: `n${String(num).padStart(2, '0')}`,
    nom: spec.nom,
    description: spec.desc,
    ordre: spec.ordre,
    roi: spec.roi === true,
    prime: primeNiveau(num),
    partOr: partOrNiveau(num),
    plafondHeroique: plafondNiveau(num),
    dureeMax: spec.duree,
    blocs: main.blocs,
  };
  if (spec.objectif) lvl.objectif = spec.objectif;
  lvl.champ = champ;
  const same = zj.minX === DEFAULT_ZJ.minX && zj.maxX === DEFAULT_ZJ.maxX && zj.minY === DEFAULT_ZJ.minY && zj.maxY === DEFAULT_ZJ.maxY;
  if (!same) lvl.zoneJoueur = zj;
  lvl.zoneEnnemie = ze;
  if (terrain.length > 0) lvl.terrain = terrain;
  if (vagues.length > 0) lvl.vagues = vagues;
  const amel = spec.amel ?? amelDefaut(num);
  for (const id of amel) {
    const k = SKILLS.find((x) => x.id === id);
    if (!k || k.effets.some((e) => EFFETS_HORS_ENNEMI.includes(e.type))) throw new Error(`n${num} : amélioration ennemie refusée (${id})`);
  }
  if (amel.length > 0) lvl.ameliorations = [...amel];
  check(lvl);
  return lvl;
}

/** Contrôles : terrain hors de la zone du joueur, aucun bloc ennemi posé sur un obstacle, tout dans le champ. */
function check(l: CampaignLevel): void {
  const c = l.champ!;
  const zj = l.zoneJoueur ?? DEFAULT_ZJ;
  const cells = wallCells(l.terrain ?? [], c.minX, c.minY, c.maxX, c.maxY);
  const h = 1; // demi-côté d'un bloc de terrain
  const solid = (t: number): boolean => t !== 6;
  for (const w of cells) {
    if (!solid(w.type)) continue;
    if (w.x + h > zj.minX && w.x - h < zj.maxX && w.y + h > zj.minY && w.y - h < zj.maxY) throw new Error(`${l.id} : terrain dans la zone du joueur (${w.x}, ${w.y})`);
  }
  const blocks = [...l.blocs, ...(l.vagues ?? []).flatMap((v) => v.blocs)];
  for (const b of blocks) {
    const s = fp(b.forme);
    const x0 = b.x - (b.profondeur * s) / 2;
    const x1 = b.x + (b.profondeur * s) / 2;
    const y0 = b.y - (b.largeur * s) / 2;
    const y1 = b.y + (b.largeur * s) / 2;
    if (x0 < c.minX || x1 > c.maxX || y0 < c.minY || y1 > c.maxY) throw new Error(`${l.id} : bloc ${b.forme} hors du champ`);
    for (const w of cells) {
      if (!TERRAIN_TYPES[(['mur', 'porte', 'batiment', 'roc', 'eau', 'pont'] as const)[w.type - 1]!].marche) continue;
      if (w.x + h > x0 && w.x - h < x1 && w.y + h > y0 && w.y - h < y1) throw new Error(`${l.id} : bloc ${b.forme} (${b.x}, ${b.y}) posé sur le terrain (${w.x}, ${w.y})`);
    }
  }
  for (const b of l.blocs) {
    const z = l.zoneEnnemie!;
    const s = fp(b.forme);
    if (b.x - (b.profondeur * s) / 2 < z.minX - 1e-6 || b.x + (b.profondeur * s) / 2 > z.maxX + 1e-6) throw new Error(`${l.id} : bloc ${b.forme} hors de la zone ennemie`);
  }
}

// ---------------------------------------------------------------- écriture JSON (un bloc par ligne)
const one = (v: unknown): string => JSON.stringify(v).replace(/":/g, '": ').replace(/,"/g, ', "');

function toJson(l: CampaignLevel): string {
  const lines: string[] = [];
  const entries = Object.entries(l);
  entries.forEach(([k, v], i) => {
    const comma = i < entries.length - 1 ? ',' : '';
    if (k === 'blocs' || k === 'terrain') {
      const arr = v as unknown[];
      lines.push(`  "${k}": [`);
      arr.forEach((x, j) => lines.push(`    ${one(x)}${j < arr.length - 1 ? ',' : ''}`));
      lines.push(`  ]${comma}`);
    } else if (k === 'vagues') {
      const arr = v as EnemyWave[];
      lines.push(`  "${k}": [`);
      arr.forEach((w, j) => {
        lines.push(`    {"temps": ${w.temps}${w.ordre ? `, "ordre": "${w.ordre}"` : ''}, "blocs": [`);
        w.blocs.forEach((b, m) => lines.push(`      ${one(b)}${m < w.blocs.length - 1 ? ',' : ''}`));
        lines.push(`    ]}${j < arr.length - 1 ? ',' : ''}`);
      });
      lines.push(`  ]${comma}`);
    } else {
      lines.push(`  "${k}": ${one(v)}${comma}`);
    }
  });
  return `{\n${lines.join('\n')}\n}\n`;
}

function indexImports(count: number): string {
  const ids = Array.from({ length: count }, (_, i) => `n${String(i + 1).padStart(2, '0')}`);
  const lines = ids.map((id) => `import ${id} from './${id}.json' with { type: 'json' };`);
  const rows: string[] = [];
  for (let i = 0; i < ids.length; i += 10) rows.push(`  ${ids.slice(i, i + 10).join(', ')},`);
  return `// <imports>\n${lines.join('\n')}\n\nconst RAW_LEVELS: readonly unknown[] = [\n${rows.join('\n')}\n];\n// </imports>`;
}

const verify = process.argv.includes('--verifier');
let diff = 0;
for (let num = 11; num <= 50; num++) {
  const spec = SPECS[num];
  if (!spec) throw new Error(`niveau ${num} non décrit`);
  const lvl = build(num, spec);
  const file = join(DIR, `${lvl.id}.json`);
  const text = toJson(lvl);
  if (verify) {
    let old = '';
    try {
      old = readFileSync(file, 'utf8');
    } catch {
      /* absent */
    }
    if (old !== text) {
      diff++;
      console.log(`${lvl.id} : différent`);
    }
  } else {
    writeFileSync(file, text);
  }
  const units = (bs: readonly EnemyBlock[]): number => bs.reduce((a, b) => a + b.profondeur * b.largeur, 0);
  const val = (bs: readonly EnemyBlock[]): number => bs.reduce((a, b) => a + b.profondeur * b.largeur * or(b.forme), 0);
  const wb = (lvl.vagues ?? []).flatMap((v) => v.blocs);
  const c = lvl.champ!;
  const ze = lvl.zoneEnnemie!;
  const deep = lvl.blocs.filter((b) => b.profondeur * fp(b.forme) > 20).map((b) => `${b.forme}@${b.y}:${b.profondeur}x${b.largeur}`).join(' ');
  const depth = Math.max(...lvl.blocs.map((b) => b.profondeur * fp(b.forme)));
  console.log(`${lvl.id} cible ${valeurCible(num)} · armée ${units(lvl.blocs)} u / ${val(lvl.blocs)} or · vagues ${units(wb)} u / ${val(wb)} or · champ ${c.maxX - c.minX}×${c.maxY - c.minY} · zone ennemie x ${ze.minX}..${ze.maxX} · bloc le plus profond ${depth} ${deep}`);
}
const indexFile = join(DIR, 'index.ts');
const index = readFileSync(indexFile, 'utf8');
const updated = index.replace(/\/\/ <imports>[\s\S]*?\/\/ <\/imports>/, indexImports(50));
if (verify) {
  if (updated !== index) {
    diff++;
    console.log('index.ts : imports différents');
  }
  console.log(diff === 0 ? 'Fichiers à jour.' : `${diff} fichier(s) différent(s).`);
  process.exitCode = diff === 0 ? 0 : 1;
} else {
  writeFileSync(indexFile, updated);
  console.log('Niveaux 11 à 50 écrits dans src/data/levels/.');
}
