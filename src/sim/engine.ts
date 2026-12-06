import { SIM } from '../data/battle.ts';
import { COMBAT, ORDRES_GROUPE } from '../data/combat.ts';
import { TEAM_COUNT, TEAM_PLAYER } from '../data/colors.ts';
import { CIBLES_COMMANDEMENT, COMMANDEMENT } from '../data/commandement.ts';
import { EFFETS } from '../data/skills.ts';
import { KIND_COUNT, MAX_UNIT_RADIUS, UNITS } from '../data/units.ts';
import { CombatScratch } from './combat.ts';
import { type Command, type CommandContext, type CommandRecord, applyCommand } from './command.ts';
import { EVENT_FLOATS, EventBuffer } from './events.ts';
import { SpatialGrid } from './grid.ts';
import { Projectiles } from './projectiles.ts';
import {
  EVENT_CAPACITY,
  H_BATAILLE,
  H_BATTLE_TIME,
  H_COUNT,
  H_GROUPS,
  H_DEATHS,
  H_DROPPED,
  H_EVENT_COUNT,
  H_EVENT_OFFSET,
  H_GENERATION,
  H_KIND_COUNTS,
  H_LOSSES,
  H_RESERVE_LEFT,
  H_RESERVE_TIME,
  H_WALL_COUNT,
  H_WALL_OFFSET,
  H_WAVES_LEFT,
  H_NEXT_WAVE,
  H_WAVE_UNITS,
  H_MAX_X,
  H_MAX_Y,
  H_MIN_X,
  H_MIN_Y,
  H_PHASE,
  H_PROJ_COUNT,
  H_PROJ_OFFSET,
  H_SIM_MS,
  H_SIM_TIME,
  H_START_VALUE0,
  H_START_VALUE1,
  H_STEPS,
  H_TEAM0,
  H_TEAM1,
  H_TICK,
  H_VALUE0,
  H_VALUE1,
  HEADER_FLOATS,
  INSTANCE_FLOATS,
  PROJ_FLOATS,
  projectileCapacity,
} from './protocol.ts';
import { Rng } from './rng.ts';
import { type BattleSetup, type FieldRect, type WaveSetup, placeReserve, setupCapacity, setupExtraProjectiles, spawnBattle } from './setup.ts';
import { type StepContext, stepWorld } from './step.ts';
import { TeamGrid } from './teamgrid.ts';
import { Walls } from './walls.ts';
import { NO_GROUP, NO_PATH, World } from './world.ts';

/**
 * Simulation pure (sans API de worker ni de DOM) : utilisable dans le worker,
 * dans les tests et dans un script Node sans affichage.
 */
export class SimEngine implements StepContext, CommandContext {
  readonly world: World;
  readonly grid: SpatialGrid;
  readonly teamGrid: TeamGrid;
  readonly projectiles: Projectiles;
  readonly events = new EventBuffer(EVENT_CAPACITY);
  readonly scratch = new CombatScratch();
  readonly walls = new Walls();
  rng = new Rng(1);
  /** Réserves non déployées par équipe (unités par forme) et zone de déploiement. */
  readonly reserve: number[][] = [];
  readonly reserveZone: (FieldRect | null)[] = [];
  readonly dt = 1 / SIM.tickHz;
  private readonly kindCursor = new Int32Array(KIND_COUNT);
  /** Vagues de la bataille et index de la prochaine. */
  private waves: readonly WaveSetup[] = [];
  private waveIndex = 0;
  /** Unités apparues avec les vagues depuis le début. */
  waveUnits = 0;
  // Mode Commandement : ressource, trajets réservés par cible, commandes en attente et journal.
  /** Vrai si la bataille accepte les commandes (BattleSetup.commandement). */
  commandMode = false;
  /** Points de Bataille de l'armée magenta. */
  bataille = 0;
  readonly commandPaths = new Uint8Array(CIBLES_COMMANDEMENT).fill(NO_PATH);
  /** Commandes à appliquer : chacune au début du tick indiqué (ou du suivant s'il est passé). */
  private readonly pending: CommandRecord[] = [];
  /** Commandes appliquées, avec leur tick. */
  readonly commandLog: CommandRecord[] = [];
  /** Centres des groupes magenta (x, y, nombre) pour l'instantané. */
  private readonly groupSums = new Float64Array(3 * ORDRES_GROUPE.groupesMax);

  /** `extraProjectiles` : place en plus pour les projectiles (pluie de flèches du mode Commandement). */
  constructor(capacity: number, extraProjectiles = 0) {
    this.world = new World(capacity);
    this.grid = new SpatialGrid(capacity);
    this.teamGrid = new TeamGrid(capacity);
    this.projectiles = new Projectiles(projectileCapacity(capacity) + extraProjectiles);
  }

  /** Crée un moteur dimensionné pour cette bataille et la met en place. */
  static fromSetup(setup: BattleSetup): SimEngine {
    const e = new SimEngine(setupCapacity(setup), setupExtraProjectiles(setup));
    e.reset(setup);
    return e;
  }

  /** Met en place la bataille. Même setup (graine comprise) = même bataille. */
  reset(setup: BattleSetup): void {
    const w = this.world;
    this.rng = new Rng(setup.seed);
    spawnBattle(w, setup, this.rng);
    // Commandement : un trajet réservé par cible (armée, groupe, forme), après ceux des ordres par groupe.
    this.commandMode = setup.commandement === true;
    this.commandPaths.fill(NO_PATH);
    if (this.commandMode) {
      for (let c = 0; c < CIBLES_COMMANDEMENT; c++) this.commandPaths[c] = w.reserveCommandPath(TEAM_PLAYER);
    }
    this.bataille = this.commandMode ? COMMANDEMENT.bataille.depart : 0;
    this.pending.length = 0;
    this.commandLog.length = 0;
    this.projectiles.clear();
    this.events.clear();
    // Cases de 2 x rayon max : les voisins en contact sont toujours dans les 3x3 cases.
    this.grid.configure(w.minX, w.minY, w.maxX, w.maxY, 2 * MAX_UNIT_RADIUS);
    this.teamGrid.configure(w.minX, w.minY, w.maxX, w.maxY, COMBAT.caseCiblage, COMBAT.facteurGrossier);
    this.walls.configure(w.minX, w.minY, w.maxX, w.maxY, setup.walls);
    this.walls.configurePaths(w.flowSlots);
    for (let t = 0; t < TEAM_COUNT; t++) {
      const a = setup.armies[t];
      this.reserve[t] = a?.reserve ? [...a.reserve] : [];
      this.reserveZone[t] = a?.reserveZone ?? null;
    }
    this.waves = setup.waves ?? [];
    this.waveIndex = 0;
    this.waveUnits = 0;
  }

  /** Vagues encore à venir. */
  wavesLeft(): number {
    return this.waves.length - this.waveIndex;
  }

  /** Secondes avant la prochaine vague (-1 = plus aucune). */
  nextWaveIn(): number {
    const v = this.waves[this.waveIndex];
    return v ? Math.max(0, v.time - this.world.time) : -1;
  }

  /**
   * Fait entrer les vagues dont l'instant est venu (au début du tick, ordre fixe : déterministe).
   * Chaque unité reçoit l'ordre de la vague et un premier coup désynchronisé (aléatoire à graine).
   */
  private spawnWaves(): void {
    const w = this.world;
    while (this.waveIndex < this.waves.length && w.phase === 0 && this.waves[this.waveIndex]!.time <= w.time) {
      const v = this.waves[this.waveIndex++]!;
      const p = v.placements;
      for (let a = 0; a + 2 < p.length && w.count < w.capacity; a += 3) {
        const k = p[a]!;
        const i = w.add(k, v.team, p[a + 1]!, p[a + 2]!);
        w.uOrder[i] = v.order;
        w.cooldown[i] = this.rng.next() * UNITS[k]!.intervalle;
        this.waveUnits++;
      }
      w.wavesPending = this.waves.length - this.waveIndex;
    }
  }

  /** Unités encore en réserve pour `team`. */
  reserveLeft(team: number): number {
    let n = 0;
    for (const c of this.reserve[team] ?? []) n += c;
    return n;
  }

  /** Secondes restantes pour déployer la réserve (0 = trop tard ou rien à déployer). */
  reserveTime(team: number): number {
    if (this.reserveLeft(team) === 0 || this.world.phase !== 0) return 0;
    return Math.max(0, EFFETS.reserves.duree - this.world.time);
  }

  /**
   * Déploie la réserve de `team` autour de (x, y), ramené dans sa zone. Possible une fois,
   * pendant les EFFETS.reserves.duree premières secondes. Renvoie le nombre d'unités posées.
   */
  deployReserve(team: number, x: number, y: number): number {
    const zone = this.reserveZone[team];
    if (!zone || this.reserveTime(team) <= 0) return 0;
    const counts = this.reserve[team]!;
    const n = placeReserve(this.world, counts, team, x, y, zone);
    this.reserve[team] = [];
    return n;
  }

  /**
   * Commande du joueur (mode Commandement), appliquée au début du prochain tick, ou au début du tick
   * `atTick` s'il est donné (rejeu d'un journal). Ignorée hors du mode Commandement.
   */
  command(c: Command, atTick: number = this.world.tick): void {
    if (!this.commandMode) return;
    this.pending.push({ tick: atTick, command: c });
  }

  private applyPending(): void {
    const w = this.world;
    let kept = 0;
    for (let a = 0; a < this.pending.length; a++) {
      const r = this.pending[a]!;
      if (r.tick > w.tick) {
        this.pending[kept++] = r;
        continue;
      }
      if (applyCommand(this, r.command)) this.commandLog.push({ tick: w.tick, command: r.command });
    }
    this.pending.length = kept;
  }

  step(): void {
    if (this.pending.length > 0) this.applyPending();
    if (this.waveIndex < this.waves.length) this.spawnWaves();
    stepWorld(this, this.dt);
    // Ressource de bataille : gagnée à chaque tick tant que le combat dure.
    if (this.commandMode && this.world.phase === 0) {
      const b = COMMANDEMENT.bataille;
      this.bataille = Math.min(b.max, this.bataille + b.parSeconde * this.dt);
    }
  }

  /**
   * Écrit l'état visible dans `out` (voir protocol.ts) : unités regroupées par forme,
   * projectiles, puis événements accumulés depuis le dernier instantané (vidés ensuite).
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
    for (let i = 0; i < n; i++) cursor[w.kind[i]!]!++;
    let offset = 0;
    for (let k = 0; k < KIND_COUNT; k++) {
      const c = cursor[k]!;
      out[H_KIND_COUNTS + k] = c;
      cursor[k] = offset;
      offset += c;
    }
    const projOffset = HEADER_FLOATS + w.capacity * INSTANCE_FLOATS;
    const eventOffset = projOffset + this.projectiles.capacity * PROJ_FLOATS;
    out[H_TICK] = w.tick;
    out[H_COUNT] = n;
    out[H_SIM_MS] = simMs;
    out[H_TEAM0] = w.alive[0]!;
    out[H_TEAM1] = w.alive[1]!;
    out[H_MIN_X] = w.minX;
    out[H_MIN_Y] = w.minY;
    out[H_MAX_X] = w.maxX;
    out[H_MAX_Y] = w.maxY;
    out[H_DROPPED] = dropped;
    out[H_GENERATION] = generation;
    out[H_STEPS] = steps;
    out[H_SIM_TIME] = simTimeS;
    out[H_PHASE] = w.phase;
    out[H_PROJ_OFFSET] = projOffset;
    out[H_EVENT_OFFSET] = eventOffset;
    out[H_BATTLE_TIME] = w.time;
    out[H_VALUE0] = w.value[0]!;
    out[H_VALUE1] = w.value[1]!;
    out[H_START_VALUE0] = w.startValue[0]!;
    out[H_START_VALUE1] = w.startValue[1]!;
    out[H_DEATHS] = w.deaths;
    for (let a = 0; a < w.losses.length; a++) out[H_LOSSES + a] = w.losses[a]!;
    out[H_RESERVE_LEFT] = this.reserveLeft(TEAM_PLAYER);
    out[H_RESERVE_TIME] = this.reserveTime(TEAM_PLAYER);
    out[H_WAVES_LEFT] = this.wavesLeft();
    out[H_NEXT_WAVE] = this.nextWaveIn();
    out[H_WAVE_UNITS] = this.waveUnits;
    out[H_BATAILLE] = this.commandMode ? this.bataille : -1;
    // Centres des groupes magenta (sélection des groupes en Commandement).
    const gs = this.groupSums;
    gs.fill(0);
    const gMax = ORDRES_GROUPE.groupesMax;
    for (let i = 0; i < n; i++) {
      const g = w.uGroup[i]!;
      if (g === NO_GROUP || g >= gMax || w.team[i] !== TEAM_PLAYER) continue;
      gs[3 * g] = gs[3 * g]! + w.posX[i]!;
      gs[3 * g + 1] = gs[3 * g + 1]! + w.posY[i]!;
      gs[3 * g + 2] = gs[3 * g + 2]! + 1;
    }
    for (let g = 0; g < gMax; g++) {
      const c = gs[3 * g + 2]!;
      out[H_GROUPS + 3 * g] = c > 0 ? gs[3 * g]! / c : 0;
      out[H_GROUPS + 3 * g + 1] = c > 0 ? gs[3 * g + 1]! / c : 0;
      out[H_GROUPS + 3 * g + 2] = c;
    }
    const walls = this.walls;
    const wallOffset = eventOffset + EVENT_CAPACITY * EVENT_FLOATS;
    out[H_WALL_OFFSET] = wallOffset;
    out[H_WALL_COUNT] = walls.list.length;
    for (let b = 0; b < walls.list.length; b++) {
      const c = walls.list[b]!;
      out[wallOffset + b] = walls.hp[c]! / walls.maxHp[c]!;
    }

    const posX = w.posX;
    const posY = w.posY;
    const velX = w.velX;
    const velY = w.velY;
    for (let i = 0; i < n; i++) {
      const slot = cursor[w.kind[i]!]!++;
      const o = HEADER_FLOATS + slot * INSTANCE_FLOATS;
      const t = w.team[i]!;
      const forward = t === TEAM_PLAYER ? 1 : -1;
      // Orientation (affichage seulement) : dans le sens du déplacement, ou vers la cible à l'arrêt.
      let hx = velX[i]!;
      let hy = velY[i]!;
      if (hx * hx + hy * hy < 0.04 * w.maxSpeed[i]! * w.maxSpeed[i]!) {
        const tg = w.target[i]!;
        if (tg >= 0) {
          hx = posX[tg]! - posX[i]!;
          hy = posY[tg]! - posY[i]!;
        } else {
          hx = forward;
          hy = 0;
        }
      }
      out[o] = w.prevX[i]!;
      out[o + 1] = w.prevY[i]!;
      out[o + 2] = posX[i]!;
      out[o + 3] = posY[i]!;
      out[o + 4] = Math.atan2(hy, hx);
      out[o + 5] = t + 2 * w.king[i]!;
    }

    const p = this.projectiles;
    out[H_PROJ_COUNT] = p.count;
    for (let q = 0; q < p.count; q++) {
      const o = projOffset + q * PROJ_FLOATS;
      out[o] = p.prevX[q]!;
      out[o + 1] = p.prevY[q]!;
      out[o + 2] = p.x[q]!;
      out[o + 3] = p.y[q]!;
      out[o + 4] = p.z[q]!;
      out[o + 5] = p.team[q]! + 2 * p.type[q]!;
    }

    const ev = this.events;
    out[H_EVENT_COUNT] = ev.count;
    const evFloats = ev.count * EVENT_FLOATS;
    for (let a = 0; a < evFloats; a++) out[eventOffset + a] = ev.data[a]!;
    ev.clear();
  }
}
