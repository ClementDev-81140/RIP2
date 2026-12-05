// Campagne : règles de l'or et des notes (cahier §6) et niveaux 1 à 10 (cahier §9).
// Niveaux, compositions et cartes : créations RIP2. Valeurs ennemies et primes calées sur les
// repères du cahier (niveau 1 : 5 or, prime 30 ; niveau 2 : 56 / 70 ; niveau 5 : 508 / 185 ;
// niveau 10 : 1725 / 600), interpolées entre ces points, puis vérifiées par `npm run progression`.
import type { OrderId } from './combat.ts';
import type { EnemyBlock } from './prep.ts';
import type { WallRect } from './terrain.ts';
import type { ShapeId } from './units.ts';

export const ECONOMIE = {
  /** Départ : 0 or et 5 Cercles gratuits [Fans]. */
  orDepart: 0,
  armeeDepart: { cercle: 5 } as Readonly<Partial<Record<ShapeId, number>>>,
  /** Niveau jamais gagné : part de la valeur des ennemis tués, victoire ou défaite [Fans]. */
  partPremiere: 0.4,
  /** Niveau déjà gagné : part de la valeur des ennemis tués [Fans]. */
  partRejoue: 0.2,
  /** Bonus d'or des notes [Fans] : DÉCISIVE, et MAÎTRISÉ (bataille à la fois DÉCISIVE et HÉROÏQUE) [Choix]. */
  bonusDecisive: 0.5,
  bonusMaitrise: 0.5,
  /** DÉCISIVE : victoire avec au moins cette part de la valeur de son armée en vie [Choix]. */
  seuilDecisive: 0.5,
  /** HÉROÏQUE : victoire avec une armée valant moins que cette part de l'armée ennemie [Choix]. */
  seuilHeroique: 0.8,
} as const;

export interface CampaignLevel {
  readonly numero: number;
  readonly id: string;
  readonly nom: string;
  readonly description: string;
  /** Ordre de l'armée ennemie. */
  readonly ordre: OrderId;
  readonly roi: boolean;
  readonly blocs: readonly EnemyBlock[];
  /** Prime de première victoire (or). */
  readonly prime: number;
  /** Durée maximale (s) avant égalité (comptée comme une défaite). */
  readonly dureeMax: number;
  /** Murs et portes (ville), propriété de l'armée ennemie. */
  readonly murs?: readonly WallRect[];
}

/** Graine des batailles de campagne (même armée + mêmes ordres = même résultat). */
export const GRAINE_CAMPAGNE = 50_101;

/**
 * Une enceinte de la ville du niveau 10 (côté y < 0 si c = -1, y > 0 si c = 1) : rempart carré
 * x 16-42, |y| 8-36, épaisseur 2, porte de 8 face à l'assaillant (x = 16), deux bâtiments pleins.
 */
function enceinte(c: -1 | 1): WallRect[] {
  const r = (type: WallRect['type'], x0: number, a: number, x1: number, b: number): WallRect => ({
    type, x0, x1, y0: Math.min(a * c, b * c), y1: Math.max(a * c, b * c),
  });
  return [
    r('mur', 16, 8, 18, 36), // façade
    r('mur', 40, 8, 42, 36), // rempart arrière
    r('mur', 16, 34, 42, 36), // côté extérieur
    r('mur', 16, 8, 42, 10), // côté grand-rue
    r('porte', 16, 18, 18, 26), // porte (posée sur la façade)
    r('mur', 20, 28, 24, 32), // bâtiments
    r('mur', 20, 12, 24, 16),
  ];
}

export const CAMPAIGN: readonly CampaignLevel[] = [
  {
    numero: 1,
    id: 'n01',
    nom: 'Premier sang',
    description: 'Cinq éclaireurs en échelon tiennent leur poste. Ils ne viendront pas : marchez sur eux, groupés, et prenez-les un par un.',
    ordre: 'tenir',
    roi: false,
    prime: 30,
    dureeMax: 120,
    blocs: [
      { forme: 'cercle', x: 14, y: -20, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 20, y: -10, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 26, y: 0, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 32, y: 10, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 38, y: 20, profondeur: 1, largeur: 1 },
    ],
  },
  {
    numero: 2,
    id: 'n02',
    nom: 'La ligne',
    description: 'Une ligne de Carrés protège des Cercles. Débloquez de nouvelles formes dans les Améliorations.',
    ordre: 'marche',
    roi: false,
    prime: 70,
    dureeMax: 180,
    blocs: [
      { forme: 'carre', x: 16, y: 0, profondeur: 1, largeur: 12 },
      { forme: 'cercle', x: 20, y: 0, profondeur: 2, largeur: 10 },
    ],
  },
  {
    numero: 3,
    id: 'n03',
    nom: 'Pluie de flèches',
    description: 'Des archers tiennent derrière un rideau de Carrés. Les Losanges savent les atteindre.',
    ordre: 'tenir',
    roi: false,
    prime: 100,
    dureeMax: 180,
    blocs: [
      { forme: 'carre', x: 16, y: 0, profondeur: 1, largeur: 16 },
      { forme: 'triangle', x: 21, y: 0, profondeur: 2, largeur: 10 },
      { forme: 'cercle', x: 17, y: -14, profondeur: 3, largeur: 5 },
      { forme: 'cercle', x: 17, y: 14, profondeur: 3, largeur: 5 },
      { forme: 'cercle', x: 26, y: 0, profondeur: 2, largeur: 10 },
    ],
  },
  {
    numero: 4,
    id: 'n04',
    nom: 'Cavaliers',
    description: 'Des Losanges chargent sur les ailes. Un mur de Carrés les arrête net.',
    ordre: 'marche',
    roi: false,
    prime: 140,
    dureeMax: 180,
    blocs: [
      { forme: 'losange', x: 16, y: -16, profondeur: 3, largeur: 4 },
      { forme: 'losange', x: 16, y: 16, profondeur: 3, largeur: 4 },
      { forme: 'carre', x: 16, y: 0, profondeur: 2, largeur: 10 },
      { forme: 'cercle', x: 21, y: 0, profondeur: 4, largeur: 15 },
      { forme: 'triangle', x: 27, y: 0, profondeur: 2, largeur: 14 },
    ],
  },
  {
    numero: 5,
    id: 'n05',
    nom: 'Le colosse',
    description: 'Un Hexagone avance au centre. Les flèches le touchent à peine : il faut le submerger.',
    ordre: 'marche',
    roi: false,
    prime: 185,
    dureeMax: 240,
    blocs: [
      { forme: 'hexagone', x: 14, y: 0, profondeur: 1, largeur: 1 },
      { forme: 'carre', x: 18, y: 0, profondeur: 2, largeur: 10 },
      { forme: 'cercle', x: 23, y: 0, profondeur: 4, largeur: 15 },
      { forme: 'losange', x: 18, y: -18, profondeur: 2, largeur: 4 },
      { forme: 'triangle', x: 28, y: 0, profondeur: 2, largeur: 8 },
    ],
  },
  {
    numero: 6,
    id: 'n06',
    nom: 'Le Roi ennemi',
    description: 'Un Roi mène une armée nombreuse. Ses alliés vont plus vite autour de lui au combat.',
    ordre: 'marche',
    roi: true,
    prime: 250,
    dureeMax: 240,
    blocs: [
      { forme: 'carre', x: 15, y: 0, profondeur: 2, largeur: 22 },
      { forme: 'cercle', x: 21, y: 0, profondeur: 6, largeur: 32 },
      { forme: 'triangle', x: 28, y: 0, profondeur: 2, largeur: 28 },
      { forme: 'losange', x: 20, y: -27, profondeur: 3, largeur: 5 },
      { forme: 'losange', x: 20, y: 27, profondeur: 3, largeur: 5 },
    ],
  },
  {
    numero: 7,
    id: 'n07',
    nom: 'Tenaille',
    description: 'Un centre qui tient et deux ailes de cavalerie prêtes à refermer la pince.',
    ordre: 'tenir',
    roi: false,
    prime: 320,
    dureeMax: 240,
    blocs: [
      { forme: 'carre', x: 15, y: 0, profondeur: 3, largeur: 24 },
      { forme: 'triangle', x: 21, y: 0, profondeur: 3, largeur: 30 },
      { forme: 'cercle', x: 16, y: -22, profondeur: 6, largeur: 10 },
      { forme: 'cercle', x: 16, y: 22, profondeur: 6, largeur: 10 },
      { forme: 'losange', x: 24, y: -24, profondeur: 4, largeur: 6 },
      { forme: 'losange', x: 24, y: 24, profondeur: 4, largeur: 6 },
    ],
  },
  {
    numero: 8,
    id: 'n08',
    nom: 'Artillerie',
    description: 'Un Pentagone bombarde de loin derrière une infanterie épaisse. Ne restez pas immobiles.',
    ordre: 'tenir',
    roi: false,
    prime: 400,
    dureeMax: 240,
    blocs: [
      { forme: 'pentagone', x: 36, y: 0, profondeur: 1, largeur: 1 },
      { forme: 'carre', x: 14, y: 0, profondeur: 4, largeur: 24 },
      { forme: 'cercle', x: 21, y: 0, profondeur: 6, largeur: 30 },
      { forme: 'losange', x: 21, y: -22, profondeur: 2, largeur: 6 },
      { forme: 'losange', x: 21, y: 22, profondeur: 2, largeur: 6 },
      { forme: 'triangle', x: 29, y: 0, profondeur: 3, largeur: 24 },
    ],
  },
  {
    numero: 9,
    id: 'n09',
    nom: 'Charge lourde',
    description: 'Des Cerfs-volants percent les lignes, suivis de près par une masse de Cercles et de Losanges.',
    ordre: 'marche',
    roi: true,
    prime: 490,
    dureeMax: 240,
    blocs: [
      { forme: 'cerfVolant', x: 15, y: -8, profondeur: 1, largeur: 1 },
      { forme: 'cerfVolant', x: 15, y: 8, profondeur: 1, largeur: 1 },
      { forme: 'losange', x: 18, y: 0, profondeur: 2, largeur: 14 },
      { forme: 'cercle', x: 23, y: 0, profondeur: 6, largeur: 36 },
      { forme: 'triangle', x: 30, y: 0, profondeur: 3, largeur: 30 },
      { forme: 'carre', x: 19, y: -26, profondeur: 3, largeur: 6 },
      { forme: 'carre', x: 19, y: 26, profondeur: 3, largeur: 6 },
    ],
  },
  {
    numero: 10,
    id: 'n10',
    nom: 'La ville',
    description:
      'Une ville : deux enceintes murées, chacune percée d\u2019une porte, de part et d\u2019autre d\u2019une grand-rue gardée par le Roi. Forcez la rue, ou brisez les portes (Pentagones et Cerfs-volants frappent fort les murs) pour déloger les archers.',
    ordre: 'tenir',
    roi: true,
    prime: 600,
    dureeMax: 300,
    // Plan [Choix, disposition inspirée des captures de référence] : deux enceintes carrées (y < 0 et
    // y > 0) séparées par une grand-rue ouverte (|y| < 8), une porte face à l'assaillant, deux bâtiments
    // pleins dans chaque enceinte. Les blocs ennemis ne chevauchent aucun mur (vérifié par les tests).
    murs: [...enceinte(-1), ...enceinte(1)],
    blocs: [
      // Grand-rue : un mur de Carrés, le gros des Cercles (le Roi en est), l'Hexagone et le Pentagone.
      { forme: 'carre', x: 19, y: 0, profondeur: 3, largeur: 14 },
      { forme: 'cercle', x: 26, y: 0, profondeur: 8, largeur: 14 },
      { forme: 'hexagone', x: 33, y: 0, profondeur: 1, largeur: 1 },
      { forme: 'pentagone', x: 38, y: 0, profondeur: 1, largeur: 1 },
      // Enceintes : Cercles derrière la porte, Archers au fond, Losanges en réserve contre le rempart arrière.
      ...[-1, 1].flatMap((c) => [
        { forme: 'cercle' as const, x: 27, y: 21 * c, profondeur: 6, largeur: 15 },
        { forme: 'triangle' as const, x: 33.5, y: 21 * c, profondeur: 4, largeur: 20 },
        { forme: 'losange' as const, x: 38, y: 21 * c, profondeur: 2, largeur: 12 },
      ]),
    ],
  },
];

export function levelById(id: string): CampaignLevel | undefined {
  return CAMPAIGN.find((l) => l.id === id);
}
