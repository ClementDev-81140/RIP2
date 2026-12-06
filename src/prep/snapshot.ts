// Instantané « immobile » de l'écran de préparation, au même format que ceux du worker
// (voir sim/protocol.ts) : le moteur de rendu affiche les formations peintes sans simulation.
import { TEAM_ENEMY, TEAM_PLAYER } from '../data/colors.ts';
import { KIND_COUNT } from '../data/units.ts';
import {
  H_COUNT,
  H_EVENT_COUNT,
  H_EVENT_OFFSET,
  H_KIND_COUNTS,
  H_PROJ_COUNT,
  H_PROJ_OFFSET,
  H_TEAM0,
  H_TEAM1,
  HEADER_FLOATS,
  INSTANCE_FLOATS,
} from '../sim/protocol.ts';
import type { Formation } from './formation.ts';

/** Écrit les deux formations dans un instantané (réutilise `out` s'il est assez grand). */
export function packFormations(player: Formation, enemy: Formation, out?: Float32Array): Float32Array {
  const n = player.count + enemy.count;
  const floats = HEADER_FLOATS + Math.max(1, n) * INSTANCE_FLOATS;
  const snap = out && out.length >= floats ? out : new Float32Array(floats + 64 * INSTANCE_FLOATS);
  const cursor = new Int32Array(KIND_COUNT);
  for (const f of [player, enemy]) for (let i = 0; i < f.count; i++) cursor[f.kinds[i]!]!++;
  let offset = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const c = cursor[k]!;
    snap[H_KIND_COUNTS + k] = c;
    cursor[k] = offset;
    offset += c;
  }
  const teams = [TEAM_PLAYER, TEAM_ENEMY] as const;
  const forms = [player, enemy] as const;
  for (let t = 0; t < 2; t++) {
    const f = forms[t]!;
    const team = teams[t]!;
    const facing = team === TEAM_PLAYER ? 0 : Math.PI;
    for (let i = 0; i < f.count; i++) {
      const o = HEADER_FLOATS + cursor[f.kinds[i]!]!++ * INSTANCE_FLOATS;
      const x = f.centerX(i);
      const y = f.centerY(i);
      snap[o] = x;
      snap[o + 1] = y;
      snap[o + 2] = x;
      snap[o + 3] = y;
      snap[o + 4] = facing;
      snap[o + 5] = team + (f.king === i ? 2 : 0);
    }
  }
  snap[H_COUNT] = n;
  snap[H_TEAM0] = player.count;
  snap[H_TEAM1] = enemy.count;
  snap[H_PROJ_COUNT] = 0;
  snap[H_EVENT_COUNT] = 0;
  snap[H_PROJ_OFFSET] = HEADER_FLOATS + n * INSTANCE_FLOATS;
  snap[H_EVENT_OFFSET] = HEADER_FLOATS + n * INSTANCE_FLOATS;
  return snap;
}
