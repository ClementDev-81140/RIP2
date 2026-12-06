// Écran de préparation : grille de peinture, pinceaux, réserve d'essai et batailles d'essai.
// [Fans] = cahier des charges §5, [Choix] = décision RIP2 faute d'information.
import type { OrderId } from './combat.ts';
import type { ShapeId } from './units.ts';

/** Rectangle du champ (unités de monde). */
export interface Zone {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export const PREP = {
  /** Côté d'une case de peinture (unités de monde). Une case = un Cercle. [Choix] */
  case: 1,
  /** Carrés de peinture des tests et scripts (`Formation.paint`), en cases. [Fans : 7x7 et 8x8] */
  pinceauPetit: 7,
  pinceauGrand: 8,
  /**
   * Pinceau et gomme de l'écran de préparation : taille en unités par coup (les grosses formes
   * comptent pour 1), réglage logarithmique de 1 à 1 000, raccourcis et tailles de départ. [Choix]
   */
  tailleMin: 1,
  tailleMax: 1000,
  taillesRapides: [1, 10, 50, 100, 500, 1000],
  taillePinceau: 50,
  tailleGomme: 10,
  /** Mémoire des tailles du pinceau et de la gomme. */
  cleOutils: 'rip2.outils.v1',
  /** Pas entre deux coups de pinceau quand on glisse, en fraction du côté du pinceau. */
  pasGlisse: 0.5,
  /** Nombre maximal de coups annulables. */
  annulerMax: 100,
  /** Double-clic / double-tape : délai (ms) et déplacement maximal (pixels CSS). */
  doubleClicMs: 380,
  doubleClicPx: 14,
  /** Champ de bataille de l'écran de préparation, centré sur l'origine. [Choix] */
  champ: { minX: -50, minY: -38, maxX: 50, maxY: 38 } satisfies Zone,
  /** Zones de déploiement (magenta à gauche, cyan à droite). [Choix] */
  zoneJoueur: { minX: -44, minY: -32, maxX: -12, maxY: 32 } satisfies Zone,
  zoneEnnemie: { minX: 12, minY: -32, maxX: 44, maxY: 32 } satisfies Zone,
  /** Durée maximale d'une bataille d'essai avant égalité (s). */
  dureeMax: 300,
  /** Graine des batailles d'essai (même armée + mêmes ordres = même résultat). */
  graine: 20261205,
  /** Délai entre la fin du combat et l'écran de résultat (ms). */
  delaiResultat: 1200,
  /** Formations enregistrées : nombre maximal et clé de stockage local (versionnée). */
  formationsMax: 24,
  cleFormations: 'rip2.formations.v1',
  /** Dernière formation peinte, restaurée au rechargement. */
  cleBrouillon: 'rip2.preparation.v1',
  /** Brouillon de la formation de campagne (séparé de celui des batailles d'essai). */
  cleBrouillonCampagne: 'rip2.preparation.campagne.v1',
} as const;

/**
 * Unités possédées pour les batailles d'essai (avant l'or et le recrutement de l'étape 4) :
 * les capacités de départ du cahier §3.
 */
export const RESERVE_ESSAI: Readonly<Record<ShapeId, number>> = {
  cercle: 100,
  carre: 50,
  triangle: 50,
  losange: 20,
  pentagone: 2,
  hexagone: 4,
  cerfVolant: 4,
  chevron: 1,
};

/**
 * Un bloc d'unités ennemies. (x, y) = centre du bloc en unités de monde ;
 * `profondeur` = unités le long de la marche (axe x), `largeur` = unités sur le front (axe y).
 */
export interface EnemyBlock {
  readonly forme: ShapeId;
  readonly x: number;
  readonly y: number;
  readonly profondeur: number;
  readonly largeur: number;
  /** Ordre propre au bloc (sinon celui de l'armée) : par exemple un flanc qui tient. */
  readonly ordre?: OrderId;
  /** Attente avant de marcher (s, 1-60). */
  readonly attente?: number;
  /** Trajet : points de passage (x, y en monde), au plus 3. */
  readonly trajet?: readonly number[];
}

/** Champ et zones de déploiement d'une bataille. */
export interface BattleLayout {
  readonly champ: Zone;
  readonly zoneJoueur: Zone;
  readonly zoneEnnemie: Zone;
}

export interface PracticeBattle {
  readonly id: string;
  readonly nom: string;
  readonly description: string;
  readonly ordre: OrderId;
  /** Roi ennemi : le Cercle le plus proche du centre de l'armée. */
  readonly roi: boolean;
  readonly blocs: readonly EnemyBlock[];
}

/** Batailles d'essai (création RIP2) en attendant la campagne de l'étape 4. */
export const PRACTICE_BATTLES: readonly PracticeBattle[] = [
  {
    id: 'escarmouche',
    nom: 'Escarmouche',
    description: 'Une petite troupe qui avance droit sur vous.',
    ordre: 'marche',
    roi: false,
    blocs: [
      { forme: 'carre', x: 15, y: 0, profondeur: 2, largeur: 15 },
      { forme: 'cercle', x: 20.5, y: 0, profondeur: 5, largeur: 24 },
      { forme: 'triangle', x: 26, y: 0, profondeur: 2, largeur: 15 },
    ],
  },
  {
    id: 'mur-archers',
    nom: 'Mur et archers',
    description: 'Des Carrés tiennent la ligne devant des archers : il faut aller les chercher.',
    ordre: 'tenir',
    roi: false,
    blocs: [
      { forme: 'carre', x: 15.5, y: 0, profondeur: 3, largeur: 20 },
      { forme: 'triangle', x: 21.5, y: 0, profondeur: 3, largeur: 30 },
      { forme: 'cercle', x: 16.5, y: -16, profondeur: 5, largeur: 6 },
      { forme: 'cercle', x: 16.5, y: 16, profondeur: 5, largeur: 6 },
    ],
  },
  {
    id: 'cavalerie',
    nom: 'Charge de cavalerie',
    description: 'Des Losanges et deux Cerfs-volants foncent devant une masse de Cercles.',
    ordre: 'marche',
    roi: false,
    blocs: [
      { forme: 'losange', x: 15, y: 0, profondeur: 2, largeur: 25 },
      { forme: 'cerfVolant', x: 19, y: -6, profondeur: 1, largeur: 1 },
      { forme: 'cerfVolant', x: 19, y: 6, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 25.5, y: 0, profondeur: 5, largeur: 40 },
    ],
  },
  {
    id: 'grande-bataille',
    nom: 'Grande bataille',
    description: 'Une armée complète menée par un Roi, avec artillerie et colosses.',
    ordre: 'marche',
    roi: true,
    blocs: [
      { forme: 'carre', x: 15, y: 0, profondeur: 4, largeur: 25 },
      { forme: 'hexagone', x: 19, y: -9, profondeur: 1, largeur: 1 },
      { forme: 'hexagone', x: 19, y: 9, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 25.5, y: 0, profondeur: 10, largeur: 40 },
      { forme: 'losange', x: 25, y: -27, profondeur: 4, largeur: 5 },
      { forme: 'losange', x: 25, y: 27, profondeur: 4, largeur: 5 },
      { forme: 'triangle', x: 33, y: 0, profondeur: 4, largeur: 30 },
      { forme: 'pentagone', x: 37.5, y: 0, profondeur: 1, largeur: 1 },
    ],
  },
];
