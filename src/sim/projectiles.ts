import { PROJ_CARREAU } from '../data/combat.ts';

/**
 * Projectiles en vol (flèches, boulets, carreaux), en structure de tableaux.
 * Capacité fixe : si elle est atteinte, le tir est perdu (comportement déterministe).
 */
export class Projectiles {
  readonly capacity: number;
  count = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly prevX: Float32Array;
  readonly prevY: Float32Array;
  /** Tirs en cloche : départ, point visé, temps écoulé, durée de vol. */
  readonly startX: Float32Array;
  readonly startY: Float32Array;
  readonly endX: Float32Array;
  readonly endY: Float32Array;
  readonly time: Float32Array;
  readonly duration: Float32Array;
  /** Carreaux : direction, distance parcourue, distance maximale, ennemis encore traversables. */
  readonly dirX: Float32Array;
  readonly dirY: Float32Array;
  readonly traveled: Float32Array;
  readonly maxDist: Float32Array;
  readonly pierce: Uint8Array;
  readonly team: Uint8Array;
  readonly type: Uint8Array;
  /** Forme du tireur (pour les multiplicateurs de dégâts). */
  readonly kind: Uint8Array;
  /** Dégâts de base, multiplicateur du tireur (Roi) inclus. */
  readonly damage: Float32Array;
  /** Flèches : unité visée (index du monde, remappé au compactage ; -1 = aucune) et dégâts attendus. */
  readonly target: Int32Array;
  readonly expected: Float32Array;
  /** Tir sur un mur : index du bloc visé (-1 = tir sur une unité). */
  readonly wall: Int32Array;
  /** 0 = à retirer en fin de tick. */
  readonly live: Uint8Array;
  /** Tirs perdus faute de place. */
  dropped = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
    const f = (): Float32Array => new Float32Array(capacity);
    this.x = f();
    this.y = f();
    this.z = f();
    this.prevX = f();
    this.prevY = f();
    this.startX = f();
    this.startY = f();
    this.endX = f();
    this.endY = f();
    this.time = f();
    this.duration = f();
    this.dirX = f();
    this.dirY = f();
    this.traveled = f();
    this.maxDist = f();
    this.damage = f();
    this.expected = f();
    this.target = new Int32Array(capacity);
    this.wall = new Int32Array(capacity);
    this.pierce = new Uint8Array(capacity);
    this.team = new Uint8Array(capacity);
    this.type = new Uint8Array(capacity);
    this.kind = new Uint8Array(capacity);
    this.live = new Uint8Array(capacity);
  }

  clear(): void {
    this.count = 0;
    this.dropped = 0;
  }

  private alloc(type: number, team: number, kind: number, damage: number, sx: number, sy: number): number {
    if (this.count >= this.capacity) {
      this.dropped++;
      return -1;
    }
    const p = this.count++;
    this.type[p] = type;
    this.team[p] = team;
    this.kind[p] = kind;
    this.damage[p] = damage;
    this.x[p] = sx;
    this.y[p] = sy;
    this.prevX[p] = sx;
    this.prevY[p] = sy;
    this.z[p] = 0;
    this.live[p] = 1;
    this.target[p] = -1;
    this.expected[p] = 0;
    this.wall[p] = -1;
    return p;
  }

  /** Tir en cloche (flèche, boulet) de (sx, sy) vers le point visé (ex, ey) à la vitesse donnée. */
  spawnArc(
    type: number,
    team: number,
    kind: number,
    damage: number,
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    speed: number,
    target = -1,
    expected = 0,
  ): boolean {
    const p = this.alloc(type, team, kind, damage, sx, sy);
    if (p < 0) return false;
    const dx = ex - sx;
    const dy = ey - sy;
    this.startX[p] = sx;
    this.startY[p] = sy;
    this.endX[p] = ex;
    this.endY[p] = ey;
    this.time[p] = 0;
    this.duration[p] = Math.max(0.05, Math.sqrt(dx * dx + dy * dy) / speed);
    this.target[p] = target;
    this.expected[p] = expected;
    return true;
  }

  /** Carreau rectiligne et perçant. (dirX, dirY) doit être unitaire. */
  spawnBolt(
    team: number,
    kind: number,
    damage: number,
    sx: number,
    sy: number,
    dirX: number,
    dirY: number,
    maxDist: number,
    pierce: number,
  ): void {
    const p = this.alloc(PROJ_CARREAU, team, kind, damage, sx, sy);
    if (p < 0) return;
    this.dirX[p] = dirX;
    this.dirY[p] = dirY;
    this.traveled[p] = 0;
    this.maxDist[p] = maxDist;
    this.pierce[p] = pierce;
  }

  /** Après le compactage du monde : remappe les cibles des flèches (morte → -1). */
  remapTargets(remap: Int32Array): void {
    for (let p = 0; p < this.count; p++) {
      const t = this.target[p]!;
      if (t >= 0) this.target[p] = remap[t]!;
    }
  }

  /** Retire les projectiles terminés (compactage stable). */
  compact(): void {
    const n = this.count;
    let w = 0;
    for (let p = 0; p < n; p++) {
      if (!this.live[p]) continue;
      if (w !== p) {
        this.x[w] = this.x[p]!;
        this.y[w] = this.y[p]!;
        this.z[w] = this.z[p]!;
        this.prevX[w] = this.prevX[p]!;
        this.prevY[w] = this.prevY[p]!;
        this.startX[w] = this.startX[p]!;
        this.startY[w] = this.startY[p]!;
        this.endX[w] = this.endX[p]!;
        this.endY[w] = this.endY[p]!;
        this.time[w] = this.time[p]!;
        this.duration[w] = this.duration[p]!;
        this.dirX[w] = this.dirX[p]!;
        this.dirY[w] = this.dirY[p]!;
        this.traveled[w] = this.traveled[p]!;
        this.maxDist[w] = this.maxDist[p]!;
        this.pierce[w] = this.pierce[p]!;
        this.team[w] = this.team[p]!;
        this.type[w] = this.type[p]!;
        this.kind[w] = this.kind[p]!;
        this.damage[w] = this.damage[p]!;
        this.target[w] = this.target[p]!;
        this.expected[w] = this.expected[p]!;
        this.wall[w] = this.wall[p]!;
        this.live[w] = 1;
      }
      w++;
    }
    this.count = w;
  }
}
