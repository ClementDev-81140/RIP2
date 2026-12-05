// Mise en place des batailles (démonstration, banc d'essai, duels) et réglages de simulation.
import type { OrderId } from './combat.ts';
import type { ShapeId } from './units.ts';

export const SIM = {
  /** Fréquence fixe de la simulation (Hz). */
  tickHz: 30,
  /** Nombre maximal de ticks rattrapés d'un coup (évite la spirale de la mort). */
  maxStepsPerUpdate: 4,
  /** Vitesses de jeu proposées (pause à part) et vitesse maximale acceptée par le worker. [Fans/Choix] */
  speeds: [1, 2, 4] as const,
  maxSpeed: 4,
  /** Graine par défaut : même graine = même bataille. */
  defaultSeed: 20261205,
  /** Unités sur la scène de démonstration (sans ?bench). */
  defaultUnits: 3000,
  /** Bornes acceptées pour ?bench=N et les duels. */
  minUnits: 2,
  maxUnits: 200000,
} as const;

/** Composition d'une armée de démonstration : part de chaque forme (somme = 1). [Choix] */
export const DEMO_COMPOSITION: Readonly<Record<ShapeId, number>> = {
  cercle: 0.4,
  carre: 0.18,
  triangle: 0.2,
  losange: 0.12,
  pentagone: 0.02,
  hexagone: 0.03,
  cerfVolant: 0.03,
  chevron: 0.02,
};

/** Ordre des rangs, du front vers l'arrière. [Choix] */
export const DEMO_RANKS: readonly ShapeId[] = [
  'carre',
  'hexagone',
  'cercle',
  'losange',
  'cerfVolant',
  'triangle',
  'pentagone',
  'chevron',
];

export const FIELD = {
  /** Taille minimale du champ (unités de monde). */
  largeurMin: 220,
  hauteurMin: 140,
  /** Écart entre les deux fronts au départ. */
  ecartInitial: 36,
  /**
   * Écart au départ pour le banc d'essai (?bench=N) : les fronts sont déjà à portée de tir
   * et au contact en quelques secondes, pour mesurer la simulation en plein combat.
   */
  ecartBanc: 10,
  /** Marge entre une armée et le bord du champ. */
  marge: 16,
  /** Rapport largeur (perpendiculaire à la marche) / profondeur d'une armée. */
  rapportFormation: 2.2,
  /** Largeur minimale d'une formation. */
  largeurMinFormation: 6,
  /** Espacement entre soldats d'un même rang, en multiples du rayon. */
  espacement: 2.25,
  /** Décalage aléatoire maximal au placement, en multiples du rayon. */
  desordre: 0.25,
} as const;

/** Une armée du mode « duel de test ». */
export interface DuelArmy {
  readonly units: Readonly<Partial<Record<ShapeId, number>>>;
  readonly ordre: OrderId;
  readonly roi: boolean;
}

export interface DuelPreset {
  readonly id: string;
  readonly nom: string;
  readonly armees: readonly [DuelArmy, DuelArmy];
}

/** Préréglages du duel de test (cyan à gauche, magenta à droite). */
export const DUEL_PRESETS: readonly DuelPreset[] = [
  {
    id: 'triangles-carres',
    nom: 'Triangles contre Carrés (300 or)',
    armees: [
      { units: { triangle: 100 }, ordre: 'marche', roi: false },
      { units: { carre: 100 }, ordre: 'marche', roi: false },
    ],
  },
  {
    id: 'losanges-triangles',
    nom: 'Losanges contre Triangles (300 or)',
    armees: [
      { units: { losange: 60 }, ordre: 'marche', roi: false },
      { units: { triangle: 100 }, ordre: 'marche', roi: false },
    ],
  },
  {
    id: 'carres-losanges',
    nom: 'Carrés contre Losanges (300 or)',
    armees: [
      { units: { carre: 100 }, ordre: 'marche', roi: false },
      { units: { losange: 60 }, ordre: 'marche', roi: false },
    ],
  },
  {
    id: 'marche-tenir',
    nom: 'MARCHE contre TENIR (armées mixtes)',
    armees: [
      { units: { cercle: 200, carre: 60, triangle: 60, losange: 30 }, ordre: 'marche', roi: false },
      { units: { cercle: 200, carre: 60, triangle: 60, losange: 30 }, ordre: 'tenir', roi: false },
    ],
  },
  {
    id: 'roi',
    nom: 'Cercles avec Roi contre Cercles',
    armees: [
      { units: { cercle: 400 }, ordre: 'marche', roi: true },
      { units: { cercle: 400 }, ordre: 'marche', roi: false },
    ],
  },
  {
    id: 'lourds',
    nom: 'Unités lourdes (1 500 or)',
    armees: [
      { units: { hexagone: 2, cerfVolant: 2, pentagone: 1 }, ordre: 'marche', roi: false },
      { units: { cercle: 900, carre: 100, triangle: 100 }, ordre: 'marche', roi: false },
    ],
  },
  {
    id: 'chevron',
    nom: 'Chevron contre Hexagones',
    armees: [
      { units: { chevron: 1, cercle: 100 }, ordre: 'tenir', roi: false },
      { units: { hexagone: 3, cercle: 200 }, ordre: 'marche', roi: false },
    ],
  },
];
