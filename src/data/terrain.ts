// Terrain : murs, portes, bâtiments, rochers, rivières et ponts ; navigation autour des obstacles. [Choix]
import type { ShapeId } from './units.ts';

/**
 * Types de terrain :
 * - `mur`, `porte` : fortifications destructibles de l'armée propriétaire (sa porte s'ouvre pour elle) ;
 * - `batiment`, `roc` : obstacles indestructibles, qui arrêtent aussi les tirs ;
 * - `eau` : rivière, infranchissable à pied mais on tire par-dessus ;
 * - `pont` : passage praticable posé sur l'eau (le dernier rectangle décrit l'emporte).
 */
export type WallType = 'mur' | 'porte' | 'batiment' | 'roc' | 'eau' | 'pont';

export const WALL_TYPES: readonly WallType[] = ['mur', 'porte', 'batiment', 'roc', 'eau', 'pont'];

/** Un rectangle de terrain (unités de monde), découpé en blocs de TERRAIN.case. */
export interface WallRect {
  readonly type: WallType;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Propriétés de chaque type : arrête la marche, arrête les tirs, peut être détruit. */
export const TERRAIN_TYPES: Readonly<Record<WallType, { readonly marche: boolean; readonly tir: boolean; readonly destructible: boolean }>> = {
  mur: { marche: true, tir: true, destructible: true },
  porte: { marche: true, tir: true, destructible: true },
  batiment: { marche: true, tir: true, destructible: false },
  roc: { marche: true, tir: true, destructible: false },
  eau: { marche: true, tir: false, destructible: false },
  pont: { marche: false, tir: false, destructible: false },
};

export const TERRAIN = {
  /** Côté d'un bloc de terrain, et des cases du champ de flux (unités de monde). */
  case: 2,
  /** Points de vie d'un bloc destructible. */
  pv: { mur: 2500, porte: 700 } as const,
  /**
   * Coût de navigation d'un bloc ennemi destructible encore debout : 1 + PV / coutParPv cases.
   * Les assaillants préfèrent donc la porte (moins de PV) à un détour très long ou au mur.
   */
  coutParPv: 40,
  /**
   * Le champ de flux de chaque armée est recalculé tous les N ticks (et dès qu'un bloc tombe).
   * Les deux armées sont décalées d'un demi-cycle pour étaler le calcul.
   */
  ticksNavigation: 15,
  /** Distance (bord de l'unité au bloc) en deçà de laquelle une unité de mêlée frappe le mur. */
  allongeMur: 0.3,
  /**
   * Bouchon : une unité qui suit le champ de navigation mais avance à moins de cette part de sa
   * vitesse (foule devant une brèche étroite) frappe une porte ennemie qui la touche (ou un pan de
   * mur entamé jusqu'aux PV d'une porte), au lieu d'attendre son tour. [Choix, étape 5]
   */
  bouchonVitesse: 0.25,
} as const;

/** Formes qui bombardent les murs à distance (artillerie). */
export const SIEGE_A_DISTANCE: readonly ShapeId[] = ['pentagone'];
