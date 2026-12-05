// Les 8 formes de RIP2. L'index dans UNITS est le « type » stocké dans la simulation.
// Étape 1 : seules les données de forme et de déplacement servent.
// Les statistiques de combat (PV, dégâts, portée…) arriveront à l'étape 2.

export type ShapeId =
  | 'cercle'
  | 'carre'
  | 'triangle'
  | 'losange'
  | 'pentagone'
  | 'hexagone'
  | 'cerfVolant'
  | 'chevron';

export interface UnitDef {
  readonly id: ShapeId;
  /** Nom affiché. */
  readonly nom: string;
  /** Rôle (cahier des charges §3). */
  readonly role: string;
  /** Vitesse « cahier » (3 ou 5), convertie par MOVEMENT.echelleVitesse. */
  readonly vitesse: number;
  /** Rayon de collision en unités de monde (1 unité ≈ un pas de soldat). [Choix] */
  readonly rayon: number;
  /** Hauteur du prisme en vue 3D, en unités de monde. [Choix] */
  readonly hauteur: number;
  /** Masse relative pour la séparation : les gros poussent les petits. [Choix] */
  readonly masse: number;
}

export const UNITS: readonly UnitDef[] = [
  { id: 'cercle', nom: 'Cercle', role: 'infanterie', vitesse: 3, rayon: 0.4, hauteur: 0.35, masse: 1 },
  { id: 'carre', nom: 'Carré', role: 'mur', vitesse: 3, rayon: 0.45, hauteur: 0.45, masse: 2 },
  { id: 'triangle', nom: 'Triangle', role: 'archer', vitesse: 3, rayon: 0.42, hauteur: 0.35, masse: 1 },
  { id: 'losange', nom: 'Losange', role: 'cavalerie', vitesse: 5, rayon: 0.5, hauteur: 0.4, masse: 2.5 },
  { id: 'pentagone', nom: 'Pentagone', role: 'artillerie', vitesse: 3, rayon: 0.9, hauteur: 0.6, masse: 8 },
  { id: 'hexagone', nom: 'Hexagone', role: 'colosse', vitesse: 3, rayon: 1.1, hauteur: 0.9, masse: 20 },
  { id: 'cerfVolant', nom: 'Cerf-volant', role: 'cavalerie lourde', vitesse: 5, rayon: 0.8, hauteur: 0.6, masse: 10 },
  { id: 'chevron', nom: 'Chevron', role: "baliste d'élite", vitesse: 3, rayon: 1.0, hauteur: 0.7, masse: 15 },
];

export const KIND_COUNT = UNITS.length;

/** Plus grand rayon de collision : dimensionne la grille spatiale. */
export const MAX_UNIT_RADIUS = UNITS.reduce((m, u) => Math.max(m, u.rayon), 0);

export function kindIndex(id: ShapeId): number {
  const i = UNITS.findIndex((u) => u.id === id);
  if (i < 0) throw new Error(`Forme inconnue : ${id}`);
  return i;
}

/** Paramètres de déplacement (étape 1 : marche et séparation). [Choix] */
export const MOVEMENT = {
  /** Unités de monde par seconde pour 1 point de « vitesse cahier ». */
  echelleVitesse: 0.6,
  /** Réactivité de la vitesse (1/s) : plus grand = accélération plus vive. */
  acceleration: 6,
  /** Attirance latérale vers le centre de l'armée adverse (par unité d'écart). */
  convergence: 0.02,
  /** Composante latérale maximale de la direction de marche. */
  convergenceMax: 0.35,
  /** Fraction du chevauchement corrigée à chaque tick (0-1). */
  raideurSeparation: 0.6,
  /** Passes de séparation par tick (plus = foules moins compressibles, plus coûteux). */
  passesSeparation: 2,
} as const;
