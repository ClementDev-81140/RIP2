import { DEMO_COMPOSITION, DEMO_RANKS, FIELD, type DuelArmy } from '../data/battle.ts';
import { COMBAT, ORDER_MARCHE, ORDER_TENIR } from '../data/combat.ts';
import { TEAM_ENEMY, TEAM_PLAYER } from '../data/colors.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../data/units.ts';
import type { Rng } from './rng.ts';
import type { World } from './world.ts';

/** Une armée à placer : nombre d'unités par forme (index = type), ordre, Roi. */
export interface ArmySetup {
  readonly counts: readonly number[];
  /** ORDER_MARCHE ou ORDER_TENIR. */
  readonly order: number;
  readonly king: boolean;
}

/** Description complète d'une bataille (objet simple, transmissible au worker). */
export interface BattleSetup {
  readonly seed: number;
  readonly armies: readonly [ArmySetup, ArmySetup];
  /** Durée maximale en secondes avant égalité (0 = illimitée). */
  readonly maxTime: number;
  /** Écart entre les deux fronts au départ (défaut : FIELD.ecartInitial). */
  readonly gap?: number;
}

export function setupUnitCount(s: BattleSetup): number {
  let n = 0;
  for (const a of s.armies) for (const c of a.counts) n += c;
  return n;
}

export function armyValue(a: ArmySetup): number {
  let v = 0;
  for (let k = 0; k < KIND_COUNT; k++) v += (a.counts[k] ?? 0) * UNITS[k]!.or;
  return v;
}

/** Répartit `total` soldats selon DEMO_COMPOSITION ; le reste des arrondis va aux Cercles. */
export function demoComposition(total: number): number[] {
  const counts = new Array<number>(KIND_COUNT).fill(0);
  let used = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const c = Math.floor(total * DEMO_COMPOSITION[UNITS[k]!.id]);
    counts[k] = c;
    used += c;
  }
  counts[kindIndex('cercle')]! += total - used;
  return counts;
}

/** Bataille de démonstration / banc d'essai : deux armées symétriques, MARCHE contre MARCHE. */
export function demoSetup(total: number, seed: number, gap: number = FIELD.ecartInitial): BattleSetup {
  const a = Math.ceil(total / 2);
  return {
    gap,
    seed,
    armies: [
      { counts: demoComposition(a), order: ORDER_MARCHE, king: false },
      { counts: demoComposition(total - a), order: ORDER_MARCHE, king: false },
    ],
    maxTime: 0,
  };
}

export function countsFrom(units: Readonly<Partial<Record<ShapeId, number>>>): number[] {
  const counts = new Array<number>(KIND_COUNT).fill(0);
  for (let k = 0; k < KIND_COUNT; k++) counts[k] = Math.max(0, Math.floor(units[UNITS[k]!.id] ?? 0));
  return counts;
}

/** Duel de test à partir de deux armées décrites par forme. */
export function duelSetup(a: DuelArmy, b: DuelArmy, seed: number, maxTime: number = COMBAT.dureeMaxDuel): BattleSetup {
  const army = (d: DuelArmy): ArmySetup => ({
    counts: countsFrom(d.units),
    order: d.ordre === 'tenir' ? ORDER_TENIR : ORDER_MARCHE,
    king: d.roi,
  });
  return { seed, armies: [army(a), army(b)], maxTime };
}

/**
 * Place une armée en rangs (du front vers l'arrière selon DEMO_RANKS).
 * `side` = +1 pour l'armée de gauche (face à +x), -1 pour celle de droite.
 */
function placeArmy(
  world: World,
  rng: Rng,
  counts: readonly number[],
  team: number,
  side: number,
  gap: number,
): { depth: number; width: number } {
  let area = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const s = FIELD.espacement * UNITS[k]!.rayon;
    area += (counts[k] ?? 0) * s * s;
  }
  const width = Math.max(FIELD.largeurMinFormation, Math.sqrt(area * FIELD.rapportFormation));
  const front = gap / 2;
  let depth = 0;
  for (const id of DEMO_RANKS) {
    const k = kindIndex(id);
    const count = counts[k] ?? 0;
    if (count <= 0) continue;
    const r = UNITS[k]!.rayon;
    const s = FIELD.espacement * r;
    const perRow = Math.max(1, Math.floor(width / s));
    const rows = Math.ceil(count / perRow);
    const jitter = FIELD.desordre * r;
    let placed = 0;
    for (let row = 0; row < rows; row++) {
      const inRow = Math.min(perRow, count - placed);
      const along = front + depth + (row + 0.5) * s;
      for (let c = 0; c < inRow; c++) {
        const lateral = (c - (inRow - 1) / 2) * s;
        world.add(k, team, -side * along + rng.range(-jitter, jitter), lateral + rng.range(-jitter, jitter));
      }
      placed += inRow;
    }
    depth += rows * s;
  }
  return { depth, width };
}

/** Couronne le Cercle le plus proche du centre de l'armée `team` (premier index en cas d'égalité). */
function crownCentralCircle(world: World, team: number): void {
  const circle = kindIndex('cercle');
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i < world.count; i++) {
    if (world.team[i] !== team) continue;
    sx += world.posX[i]!;
    sy += world.posY[i]!;
    n++;
  }
  if (n === 0) return;
  const cx = sx / n;
  const cy = sy / n;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < world.count; i++) {
    if (world.team[i] !== team || world.kind[i] !== circle) continue;
    const d = (world.posX[i]! - cx) ** 2 + (world.posY[i]! - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best >= 0) world.crown(best);
}

/** Crée la bataille décrite par `setup` dans `world` (vidé au préalable). */
export function spawnBattle(world: World, setup: BattleSetup, rng: Rng): void {
  world.clear();
  const gap = setup.gap ?? FIELD.ecartInitial;
  const a = placeArmy(world, rng, setup.armies[0].counts, TEAM_PLAYER, 1, gap);
  const b = placeArmy(world, rng, setup.armies[1].counts, TEAM_ENEMY, -1, gap);
  world.order[TEAM_PLAYER] = setup.armies[0].order;
  world.order[TEAM_ENEMY] = setup.armies[1].order;
  if (setup.armies[0].king) crownCentralCircle(world, TEAM_PLAYER);
  if (setup.armies[1].king) crownCentralCircle(world, TEAM_ENEMY);
  // Attaques désynchronisées : premier coup après un délai aléatoire (à graine).
  for (let i = 0; i < world.count; i++) {
    world.cooldown[i] = rng.next() * UNITS[world.kind[i]!]!.intervalle;
  }
  world.maxTime = setup.maxTime;
  const halfX = Math.max(FIELD.largeurMin / 2, gap / 2 + Math.max(a.depth, b.depth) + FIELD.marge);
  const halfY = Math.max(FIELD.hauteurMin / 2, Math.max(a.width, b.width) / 2 + FIELD.marge);
  world.setBounds(-halfX, -halfY, halfX, halfY);
}
