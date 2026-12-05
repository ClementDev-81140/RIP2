import { DEMO_COMPOSITION, DEMO_RANKS, FIELD } from '../data/battle.ts';
import { TEAM_ENEMY, TEAM_PLAYER } from '../data/colors.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../data/units.ts';
import type { Rng } from './rng.ts';
import type { World } from './world.ts';

/**
 * Répartit `total` soldats entre les formes selon DEMO_COMPOSITION.
 * Le reste des arrondis va aux Cercles (l'infanterie de base).
 */
export function demoComposition(total: number): Int32Array {
  const counts = new Int32Array(KIND_COUNT);
  let used = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const def = UNITS[k]!;
    const c = Math.floor(total * DEMO_COMPOSITION[def.id]);
    counts[k] = c;
    used += c;
  }
  counts[kindIndex('cercle')]! += total - used;
  return counts;
}

/**
 * Place une armée en rangs (du front vers l'arrière selon DEMO_RANKS).
 * `side` = +1 pour l'armée de gauche (marche vers +x), -1 pour celle de droite.
 * Renvoie la profondeur occupée.
 */
function placeArmy(
  world: World,
  rng: Rng,
  counts: Int32Array,
  team: number,
  side: number,
): { depth: number; width: number } {
  // Surface estimée -> largeur de la formation.
  let area = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const s = FIELD.espacement * UNITS[k]!.rayon;
    area += counts[k]! * s * s;
  }
  const width = Math.max(4, Math.sqrt(area * FIELD.rapportFormation));
  const front = FIELD.ecartInitial / 2;
  let depth = 0;
  for (const id of DEMO_RANKS) {
    const k = kindIndex(id);
    const count = counts[k]!;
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
        const x = -side * along + rng.range(-jitter, jitter);
        const y = lateral + rng.range(-jitter, jitter);
        world.add(k, team, x, y);
      }
      placed += inRow;
    }
    depth += rows * s;
  }
  return { depth, width };
}

/** Crée la bataille de démonstration : deux armées symétriques de `total / 2` soldats. */
export function spawnDemoBattle(world: World, total: number, rng: Rng): void {
  world.clear();
  const playerCount = Math.ceil(total / 2);
  const enemyCount = total - playerCount;
  const a = placeArmy(world, rng, demoComposition(playerCount), TEAM_PLAYER, 1);
  const b = placeArmy(world, rng, demoComposition(enemyCount), TEAM_ENEMY, -1);
  const halfX = Math.max(
    FIELD.largeurMin / 2,
    FIELD.ecartInitial / 2 + Math.max(a.depth, b.depth) + FIELD.marge,
  );
  const halfY = Math.max(FIELD.hauteurMin / 2, Math.max(a.width, b.width) / 2 + FIELD.marge);
  world.setBounds(-halfX, -halfY, halfX, halfY);
}
