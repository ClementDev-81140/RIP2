// Mode Rassemblement : achats avec le budget d'un défi (logique pure, sans DOM ni stockage).
// L'armée achetée n'existe que le temps du défi : rien n'est écrit nulle part.
import type { Challenge } from '../data/rassemblement.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { footprint } from '../prep/formation.ts';

/** Or dépensé par une armée achetée. */
export function spent(owned: readonly number[]): number {
  let s = 0;
  for (let k = 0; k < KIND_COUNT; k++) s += (owned[k] ?? 0) * UNITS[k]!.or;
  return s;
}

/** Or restant du budget. */
export function budgetLeft(d: Challenge, owned: readonly number[]): number {
  return d.budget - spent(owned);
}

/** La forme k est-elle en vente dans ce défi ? */
export function shapeAllowed(d: Challenge, k: number): boolean {
  return !d.formes || d.formes.includes(UNITS[k]!.id);
}

/** Cases occupées par une armée (empreinte de chaque forme). */
export function cellsOf(owned: readonly number[]): number {
  let c = 0;
  for (let k = 0; k < KIND_COUNT; k++) c += (owned[k] ?? 0) * footprint(k) ** 2;
  return c;
}

/** Nombre maximal d'unités k achetables : budget restant et place libre dans la zone (`cells` cases). */
export function maxBuy(d: Challenge, owned: readonly number[], k: number, cells: number): number {
  if (!shapeAllowed(d, k)) return 0;
  const byGold = Math.floor(budgetLeft(d, owned) / UNITS[k]!.or);
  const byPlace = Math.floor(Math.max(0, cells - cellsOf(owned)) / footprint(k) ** 2);
  return Math.max(0, Math.min(byGold, byPlace));
}

/** Achat de n unités k : nouvelle armée, ou raison du refus. */
export function buyUnits(
  d: Challenge,
  owned: readonly number[],
  k: number,
  n: number,
  cells: number,
): { ok: true; owned: number[] } | { ok: false; raison: string } {
  if (!shapeAllowed(d, k)) return { ok: false, raison: `${UNITS[k]!.nom} : forme interdite dans ce défi` };
  if (!Number.isInteger(n) || n <= 0) return { ok: false, raison: 'Rien à acheter' };
  if (n > maxBuy(d, owned, k, cells)) {
    const gold = budgetLeft(d, owned) < n * UNITS[k]!.or;
    return { ok: false, raison: gold ? `Budget insuffisant : il reste ${budgetLeft(d, owned)} or` : 'Plus de place dans la zone de déploiement' };
  }
  const out = Array.from({ length: KIND_COUNT }, (_, i) => owned[i] ?? 0);
  out[k] = out[k]! + n;
  return { ok: true, owned: out };
}
