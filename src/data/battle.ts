// Mise en place d'une bataille de démonstration (étape 1) et réglages de simulation.
import type { ShapeId } from './units.ts';

export const SIM = {
  /** Fréquence fixe de la simulation (Hz). */
  tickHz: 30,
  /** Nombre maximal de ticks rattrapés d'un coup (évite la spirale de la mort). */
  maxStepsPerUpdate: 4,
  /** Graine par défaut : même graine = même bataille. */
  defaultSeed: 20261205,
  /** Unités sur la scène de démonstration (sans ?bench). */
  defaultUnits: 3000,
  /** Bornes acceptées pour ?bench=N. */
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
  /** Marge entre une armée et le bord du champ. */
  marge: 16,
  /** Rapport largeur (perpendiculaire à la marche) / profondeur d'une armée. */
  rapportFormation: 2.2,
  /** Espacement entre soldats d'un même rang, en multiples du rayon. */
  espacement: 2.25,
  /** Décalage aléatoire maximal au placement, en multiples du rayon. */
  desordre: 0.25,
} as const;
