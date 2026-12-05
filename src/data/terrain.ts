// Terrain : murs et portes de ville (destructibles), navigation autour des obstacles. [Choix]
import type { ShapeId } from './units.ts';

export type WallType = 'mur' | 'porte';

/** Un rectangle de mur ou de porte (unités de monde), découpé en blocs de TERRAIN.case. */
export interface WallRect {
  readonly type: WallType;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export const TERRAIN = {
  /** Côté d'un bloc de mur, et des cases de navigation (unités de monde). */
  case: 2,
  /** Points de vie d'un bloc. */
  pv: { mur: 2500, porte: 700 } satisfies Record<WallType, number>,
  /**
   * Coût de navigation d'un bloc ennemi encore debout : 1 + PV / coutParPv cases.
   * Les assaillants préfèrent donc la porte (moins de PV) à un détour très long ou au mur.
   */
  coutParPv: 40,
  /** Le champ de navigation est recalculé tous les N ticks (et dès qu'un bloc tombe). */
  ticksNavigation: 15,
  /** Distance (bord de l'unité au bloc) en deçà de laquelle une unité de mêlée frappe le mur. */
  allongeMur: 0.3,
} as const;

/** Formes qui bombardent les murs à distance (artillerie). */
export const SIEGE_A_DISTANCE: readonly ShapeId[] = ['pentagone'];
