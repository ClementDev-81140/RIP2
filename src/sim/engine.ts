import { SIM } from '../data/battle.ts';
import { TEAM_PLAYER } from '../data/colors.ts';
import { KIND_COUNT, MAX_UNIT_RADIUS } from '../data/units.ts';
import { SpatialGrid } from './grid.ts';
import {
  H_COUNT,
  H_DROPPED,
  H_GENERATION,
  H_KIND_COUNTS,
  H_MAX_X,
  H_MAX_Y,
  H_MIN_X,
  H_MIN_Y,
  H_SIM_MS,
  H_SIM_TIME,
  H_STEPS,
  H_TEAM0,
  H_TEAM1,
  H_TICK,
  HEADER_FLOATS,
  INSTANCE_FLOATS,
} from './protocol.ts';
import { Rng } from './rng.ts';
import { spawnDemoBattle } from './spawn.ts';
import { stepWorld } from './step.ts';
import { World } from './world.ts';

/**
 * Simulation pure (sans API de worker ni de DOM) : utilisable dans le worker,
 * dans les tests et dans un script Node sans affichage.
 */
export class SimEngine {
  readonly world: World;
  readonly grid: SpatialGrid;
  readonly dt = 1 / SIM.tickHz;
  private readonly kindCursor = new Int32Array(KIND_COUNT);

  constructor(capacity: number) {
    this.world = new World(capacity);
    this.grid = new SpatialGrid(capacity);
  }

  /** Recrée la bataille de démonstration. Même (units, seed) = même bataille. */
  reset(units: number, seed: number): void {
    const w = this.world;
    spawnDemoBattle(w, Math.min(units, w.capacity), new Rng(seed));
    // Cases de 2 x rayon max : les voisins en contact sont toujours dans les 3x3 cases.
    this.grid.configure(w.minX, w.minY, w.maxX, w.maxY, 2 * MAX_UNIT_RADIUS);
  }

  step(): void {
    stepWorld(this.world, this.grid, this.dt);
  }

  /**
   * Écrit l'état visible dans `out` (voir protocol.ts), instances regroupées par forme.
   */
  pack(
    out: Float32Array,
    simMs: number,
    steps: number,
    dropped: number,
    generation: number,
    simTimeS = 0,
  ): void {
    const w = this.world;
    const n = w.count;
    const cursor = this.kindCursor;
    cursor.fill(0);
    let team0 = 0;
    for (let i = 0; i < n; i++) {
      cursor[w.kind[i]!]!++;
      if (w.team[i] === TEAM_PLAYER) team0++;
    }
    let offset = 0;
    for (let k = 0; k < KIND_COUNT; k++) {
      const c = cursor[k]!;
      out[H_KIND_COUNTS + k] = c;
      cursor[k] = offset;
      offset += c;
    }
    out[H_TICK] = w.tick;
    out[H_COUNT] = n;
    out[H_SIM_MS] = simMs;
    out[H_TEAM0] = team0;
    out[H_TEAM1] = n - team0;
    out[H_MIN_X] = w.minX;
    out[H_MIN_Y] = w.minY;
    out[H_MAX_X] = w.maxX;
    out[H_MAX_Y] = w.maxY;
    out[H_DROPPED] = dropped;
    out[H_GENERATION] = generation;
    out[H_STEPS] = steps;
    out[H_SIM_TIME] = simTimeS;

    const posX = w.posX;
    const posY = w.posY;
    const velX = w.velX;
    const velY = w.velY;
    for (let i = 0; i < n; i++) {
      const slot = cursor[w.kind[i]!]!++;
      const o = HEADER_FLOATS + slot * INSTANCE_FLOATS;
      const t = w.team[i]!;
      const forward = t === TEAM_PLAYER ? 1 : -1;
      // Orientation (affichage seulement) : toujours tournée vers l'adversaire,
      // inclinée selon le déplacement latéral.
      let fx = velX[i]! * forward;
      const minF = 0.5 * w.maxSpeed[i]!;
      if (fx < minF) fx = minF;
      out[o] = w.prevX[i]!;
      out[o + 1] = w.prevY[i]!;
      out[o + 2] = posX[i]!;
      out[o + 3] = posY[i]!;
      out[o + 4] = Math.atan2(velY[i]!, fx * forward);
      out[o + 5] = t;
    }
  }
}
