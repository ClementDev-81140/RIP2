// Mode Commandement (cahier §8) : ordres en temps réel et pouvoirs payés avec une ressource de bataille.
// [Choix] Toutes les valeurs ci-dessous sont des choix RIP2 (le cahier ne donne que les trois pouvoirs).
import { ORDRES_GROUPE } from './combat.ts';
import { KIND_COUNT } from './units.ts';

export type PouvoirId = 'ralliement' | 'pluie' | 'rempart';
export const POUVOIRS_IDS: readonly PouvoirId[] = ['ralliement', 'pluie', 'rempart'];

export interface PouvoirDef {
  readonly nom: string;
  /** Description affichée sur le bouton. */
  readonly effet: string;
  /** Prix en points de Bataille. */
  readonly cout: number;
  /** Rayon de la zone visée (unités de monde). */
  readonly rayon: number;
}

export const COMMANDEMENT = {
  /** Ressource « Bataille » : points au départ, plafond, gain par seconde de combat. */
  bataille: { depart: 40, max: 100, parSeconde: 2.5 },
  pouvoirs: {
    /** Ralliement : les unités magenta de la zone vont plus vite pendant `duree` secondes. */
    ralliement: {
      nom: 'Ralliement',
      effet: 'vitesse ×1,6 pendant 8 s',
      cout: 30,
      rayon: 12,
      duree: 8,
      vitesse: 1.6,
    },
    /**
     * Pluie de flèches : `fleches` flèches simulées tombent sur la zone (points tirés au sort avec la
     * graine de la bataille), lancées depuis l'arrière, comme celles des Triangles (mêmes multiplicateurs).
     */
    pluie: {
      nom: 'Pluie de flèches',
      effet: '70 flèches sur la zone',
      cout: 45,
      rayon: 6,
      fleches: 70,
      degats: 8,
      /** Distance (vers la gauche, côté magenta) d'où partent les flèches. */
      recul: 18,
    },
    /** Rempart : les unités magenta de la zone subissent moins de dégâts pendant `duree` secondes. */
    rempart: {
      nom: 'Rempart',
      effet: 'dégâts subis ×0,5 pendant 10 s',
      cout: 40,
      rayon: 10,
      duree: 10,
      degatsSubis: 0.5,
    },
  } satisfies Record<PouvoirId, PouvoirDef & Record<string, number | string>>,
  /** Ordre « Aller ici » : un point de passage est atteint à moins de cette distance. */
  arrivee: 2,
} as const;

// Cibles des ordres en temps réel : toute l'armée, un groupe de la préparation, ou une forme.
/** Toute l'armée magenta. */
export const CIBLE_ARMEE = -1;
/** Groupe g : g (0 à ORDRES_GROUPE.groupesMax - 1). Forme k : CIBLE_FORME + k. */
export const CIBLE_FORME = 100;
/** Nombre de cibles possibles (un trajet réservé par cible). */
export const CIBLES_COMMANDEMENT = 1 + ORDRES_GROUPE.groupesMax + KIND_COUNT;

/** Index du trajet réservé à une cible (0 à CIBLES_COMMANDEMENT - 1), -1 si la cible est invalide. */
export function cibleSlot(cible: number): number {
  if (cible === CIBLE_ARMEE) return 0;
  if (Number.isInteger(cible) && cible >= 0 && cible < ORDRES_GROUPE.groupesMax) return 1 + cible;
  const k = cible - CIBLE_FORME;
  if (Number.isInteger(k) && k >= 0 && k < KIND_COUNT) return 1 + ORDRES_GROUPE.groupesMax + k;
  return -1;
}
