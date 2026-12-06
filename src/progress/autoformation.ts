// Formations automatiques (joueur simulé du script de progression, tests) : rangs simples
// peints dans la zone magenta, du front (x = -12) vers l'arrière.
import { PREP, type Zone } from '../data/prep.ts';
import { KIND_COUNT, type ShapeId, kindIndex } from '../data/units.ts';
import { Formation } from '../prep/formation.ts';

export type AutoVariant = 'rangs' | 'ligne' | 'colonne' | 'ailes';

export const AUTO_VARIANTS: readonly AutoVariant[] = ['rangs', 'ligne', 'colonne', 'ailes'];

/** Ordre des rangs, du front vers l'arrière. */
const RANKS: readonly ShapeId[] = ['carre', 'hexagone', 'cerfVolant', 'cercle', 'losange', 'triangle', 'chevron', 'pentagone'];

/** Largeur du front (en cases) de chaque variante. */
const WIDTH: Readonly<Record<AutoVariant, number>> = { rangs: 36, ligne: 60, colonne: 14, ailes: 36 };
// Sur une zone plus haute que celle par défaut (64 cases), les fronts s'élargissent d'autant.

/**
 * Peint `counts` (unités par forme) en rangs. 'ailes' : les Losanges sont répartis sur les deux
 * flancs au lieu d'un rang. Le Roi (si `king`) est le Cercle le plus central.
 */
export function autoFormation(counts: readonly number[], variant: AutoVariant, king: boolean, zone: Zone = PREP.zoneJoueur): Formation {
  const f = new Formation(zone, counts);
  let width = Math.min(f.rows, Math.round((WIDTH[variant] * Math.max(64, f.rows)) / 64));
  // Grande armée : le front s'élargit pour que les rangs tiennent dans la profondeur de la zone
  // (marge de 10 % pour les rangs incomplets et les grosses formes).
  let area = 0;
  for (let k = 0; k < KIND_COUNT; k++) area += (counts[k] ?? 0) * f.footprintOf(k) ** 2;
  width = Math.min(f.rows, Math.max(width, Math.ceil(area / (0.9 * f.cols))));
  let col = f.cols; // bord avant (exclu)
  const losange = kindIndex('losange');
  for (const id of RANKS) {
    const k = kindIndex(id);
    let left = counts[k] ?? 0;
    if (left <= 0) continue;
    const fp = f.footprintOf(k);
    if (variant === 'ailes' && k === losange) {
      // Deux blocs de 4 de large sur les flancs, depuis le front.
      const perSide = Math.ceil(left / 2);
      for (let side = 0; side < 2; side++) {
        let n = side === 0 ? perSide : left - perSide;
        const w = 4;
        const r0 = side === 0 ? 1 : f.rows - 1 - w * fp;
        for (let c = f.cols - fp; c >= 0 && n > 0; c -= fp) {
          for (let j = 0; j < w && n > 0; j++) if (f.place(k, c, r0 + j * fp) >= 0) n--;
        }
      }
      continue;
    }
    const perRow = Math.max(1, Math.floor(width / fp));
    while (left > 0 && col - fp >= 0) {
      col -= fp;
      const inRow = Math.min(perRow, left);
      const r0 = Math.floor((f.rows - inRow * fp) / 2);
      for (let j = 0; j < inRow; j++) {
        // Les cases déjà prises (ailes) sont sautées.
        let r = r0 + j * fp;
        while (r + fp <= f.rows && !f.canPlace(k, col, r)) r += fp;
        if (f.place(k, col, r) >= 0) left--;
      }
      if (inRow === 0) break;
    }
  }
  // Ce qui ne tient toujours pas : dans les cases libres, du front vers l'arrière, au plus près du centre.
  for (const id of RANKS) {
    const k = kindIndex(id);
    const fp = f.footprintOf(k);
    let left = f.remaining(k);
    for (let c = f.cols - fp; c >= 0 && left > 0; c -= fp) {
      for (let j = 0; j < f.rows && left > 0; j++) {
        const r = Math.floor(f.rows / 2) + (j % 2 === 0 ? j / 2 : -(j + 1) / 2);
        if (r >= 0 && r + fp <= f.rows && f.canPlace(k, c, r) && f.place(k, c, r) >= 0) left--;
      }
    }
  }
  // Dernier recours : toute case libre (les grosses formes d'abord) ; si la place est trop
  // morcelée pour les grosses formes, toute l'armée est reposée en bloc (« Tout placer »).
  f.placeAll();
  if (king) f.crownCentral();
  return f;
}

/** Unités par forme réduites à une part de leur nombre (au moins une si la forme est présente). */
export function scaleCounts(counts: readonly number[], fraction: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < KIND_COUNT; k++) {
    const n = counts[k] ?? 0;
    out.push(n > 0 ? Math.max(0, Math.floor(n * fraction)) : 0);
  }
  return out;
}
