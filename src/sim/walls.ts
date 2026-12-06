// Terrain sur une grille de blocs : murs et portes destructibles, bâtiments et rochers, rivières et
// ponts. Collisions, ligne de vue (tirs) et ligne de marche, et **champ de flux** par armée pour
// contourner les obstacles avec des milliers d'unités :
//  1. champ d'intégration : Dijkstra multi-sources depuis toutes les cases occupées par l'ennemi
//     (coût d'une case = 1, ou 1 + PV / coutParPv pour un bloc destructible à abattre) ;
//  2. champ de directions : chaque case garde la case suivante et un point de visée (deux cases plus
//     loin quand la ligne est libre), si bien qu'une unité lit sa direction en O(1), sans recherche
//     de chemin individuelle ;
//  3. recalcul périodique, étalé entre les deux armées, et immédiat quand un bloc tombe.
// Tout est alloué à la configuration ; aucune allocation par tick.
import { TEAM_COUNT } from '../data/colors.ts';
import { TERRAIN, TERRAIN_TYPES, WALL_TYPES, type WallRect } from '../data/terrain.ts';
import type { EventBuffer } from './events.ts';

export const WALL_NONE = 0;
export const WALL_MUR = 1;
export const WALL_PORTE = 2;
export const WALL_BATIMENT = 3;
export const WALL_ROC = 4;
export const WALL_EAU = 5;
export const WALL_PONT = 6;

/** Code (1 à 6) d'un type de terrain : ordre de WALL_TYPES. */
export function wallCode(type: WallRect['type']): number {
  return WALL_TYPES.indexOf(type) + 1;
}

/** Propriétés par code (index 0 = case libre). */
const BLOCKS_WALK = Uint8Array.from([0, ...WALL_TYPES.map((t) => (TERRAIN_TYPES[t].marche ? 1 : 0))]);
const BLOCKS_SHOT = Uint8Array.from([0, ...WALL_TYPES.map((t) => (TERRAIN_TYPES[t].tir ? 1 : 0))]);
const DESTRUCTIBLE = Uint8Array.from([0, ...WALL_TYPES.map((t) => (TERRAIN_TYPES[t].destructible ? 1 : 0))]);

/** PV d'un bloc selon son code (1 pour un bloc indestructible ou praticable : jamais frappé). */
function blockHp(code: number): number {
  if (code === WALL_MUR) return TERRAIN.pv.mur;
  if (code === WALL_PORTE) return TERRAIN.pv.porte;
  return 1;
}

/** Bloc de mur décrit pour l'affichage et l'instantané (ordre stable). */
export interface WallCell {
  readonly x: number;
  readonly y: number;
  readonly type: number;
}

export interface WallLayout {
  readonly rects: readonly WallRect[];
  /** Équipe propriétaire (ses unités passent la porte ; elle ne frappe pas ses murs). */
  readonly owner: number;
}

/** Blocs couverts par des rectangles de mur, dans un champ donné (centres des cases incluses). */
export function wallCells(rects: readonly WallRect[], minX: number, minY: number, maxX: number, maxY: number): WallCell[] {
  const size = TERRAIN.case;
  const cols = Math.max(1, Math.ceil((maxX - minX) / size));
  const rows = Math.max(1, Math.ceil((maxY - minY) / size));
  const type = new Uint8Array(cols * rows);
  for (const r of rects) {
    const t = wallCode(r.type);
    for (let cy = 0; cy < rows; cy++) {
      const y = minY + (cy + 0.5) * size;
      if (y < Math.min(r.y0, r.y1) || y > Math.max(r.y0, r.y1)) continue;
      for (let cx = 0; cx < cols; cx++) {
        const x = minX + (cx + 0.5) * size;
        if (x < Math.min(r.x0, r.x1) || x > Math.max(r.x0, r.x1)) continue;
        type[cy * cols + cx] = t; // le dernier rectangle l'emporte (porte sur un mur, pont sur l'eau)
      }
    }
  }
  const out: WallCell[] = [];
  for (let c = 0; c < type.length; c++) {
    if (type[c] === WALL_NONE) continue;
    out.push({ x: minX + ((c % cols) + 0.5) * size, y: minY + (Math.floor(c / cols) + 0.5) * size, type: type[c]! });
  }
  return out;
}

const SQRT2 = Math.SQRT2;

export class Walls {
  /** Vrai si le champ contient au moins un bloc (sinon tout le reste est ignoré). */
  any = false;
  readonly size = TERRAIN.case;
  cols = 1;
  rows = 1;
  cells = 1;
  originX = 0;
  originY = 0;
  owner = 1;
  type = new Uint8Array(1);
  hp = new Float32Array(1);
  maxHp = new Float32Array(1);
  /** Index de case de chaque bloc, dans l'ordre de wallCells (instantané, affichage). */
  list = new Int32Array(0);
  /**
   * Champ de flux par équipe : coût jusqu'à l'ennemi (Infinity = inatteignable), case suivante et
   * case visée (-1 = aucune). `aim` vaut la case d'après quand le passage est libre (trajet plus lisse).
   */
  dist = new Float32Array(TEAM_COUNT);
  next = new Int32Array(TEAM_COUNT);
  aim = new Int32Array(TEAM_COUNT);
  /**
   * Champs vers les points de passage des trajets (ordres par groupe) : un par point,
   * index (trajet x PATH_POINTS + point) x cases. Recalculés quand un bloc tombe.
   */
  wpNext = new Int32Array(0);
  wpAim = new Int32Array(0);
  private wpDist = new Float32Array(0);
  wpSlots = 0;
  /** Un bloc est tombé depuis le dernier calcul du champ. */
  dirty = true;
  /** Ticks depuis le dernier calcul du champ. */
  age = 0;
  // Tas binaire (Dijkstra) et marqueurs de sources.
  private heap = new Int32Array(1);
  private heapKey = new Float32Array(1);
  private done = new Uint8Array(1);
  private source = new Uint8Array(1);

  configure(minX: number, minY: number, maxX: number, maxY: number, layout: WallLayout | undefined): void {
    const size = this.size;
    this.originX = minX;
    this.originY = minY;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / size));
    this.rows = Math.max(1, Math.ceil((maxY - minY) / size));
    this.cells = this.cols * this.rows;
    const cells = this.cells;
    this.type = new Uint8Array(cells);
    this.hp = new Float32Array(cells);
    this.maxHp = new Float32Array(cells);
    this.owner = layout?.owner ?? 1;
    const blocks = layout ? wallCells(layout.rects, minX, minY, maxX, maxY) : [];
    this.list = new Int32Array(blocks.length);
    blocks.forEach((b, i) => {
      const c = this.cellAt(b.x, b.y);
      this.list[i] = c;
      this.type[c] = b.type;
      const pv = blockHp(b.type);
      this.hp[c] = pv;
      this.maxHp[c] = pv;
    });
    this.any = blocks.length > 0;
    if (this.any) {
      this.dist = new Float32Array(TEAM_COUNT * cells);
      this.next = new Int32Array(TEAM_COUNT * cells).fill(-1);
      this.aim = new Int32Array(TEAM_COUNT * cells).fill(-1);
      this.heap = new Int32Array(cells * 8 + 8);
      this.heapKey = new Float32Array(cells * 8 + 8);
      this.done = new Uint8Array(cells);
      this.source = new Uint8Array(cells);
    }
    this.wpSlots = 0;
    this.wpNext = new Int32Array(0);
    this.wpAim = new Int32Array(0);
    this.wpDist = new Float32Array(0);
    this.dirty = true;
    this.age = 0;
  }

  /** Réserve les champs des points de passage (après configure, si le champ a des murs). */
  configurePaths(slots: number): void {
    this.wpSlots = this.any ? slots : 0;
    this.wpNext = new Int32Array(this.wpSlots * this.cells).fill(-1);
    this.wpAim = new Int32Array(this.wpSlots * this.cells).fill(-1);
    this.wpDist = new Float32Array(this.wpSlots * this.cells);
  }

  cellX(x: number): number {
    const c = Math.floor((x - this.originX) / this.size);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  cellY(y: number): number {
    const r = Math.floor((y - this.originY) / this.size);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  cellAt(x: number, y: number): number {
    return this.cellY(y) * this.cols + this.cellX(x);
  }

  centerX(c: number): number {
    return this.originX + ((c % this.cols) + 0.5) * this.size;
  }

  centerY(c: number): number {
    return this.originY + (Math.floor(c / this.cols) + 0.5) * this.size;
  }

  /** Le bloc c arrête-t-il la marche des unités de `team` ? (la porte s'ouvre pour son propriétaire) */
  solidFor(team: number, c: number): boolean {
    const t = this.type[c]!;
    if (BLOCKS_WALK[t] === 0 || this.hp[c]! <= 0) return false;
    return !(t === WALL_PORTE && team === this.owner);
  }

  /** Le bloc c arrête-t-il les tirs (et la vue) de `team` ? L'eau et les ponts, non. */
  blocksShot(team: number, c: number): boolean {
    const t = this.type[c]!;
    if (BLOCKS_SHOT[t] === 0 || this.hp[c]! <= 0) return false;
    return !(t === WALL_PORTE && team === this.owner);
  }

  /** Le bloc c peut-il être frappé par `team` ? (murs et portes de l'autre armée) */
  attackableBy(team: number, c: number): boolean {
    return team !== this.owner && DESTRUCTIBLE[this.type[c]!] === 1 && this.hp[c]! > 0;
  }

  /** Distance du point (x, y) au bord du bloc c (0 si dedans). */
  edgeDistance(c: number, x: number, y: number): number {
    const h = this.size / 2;
    const dx = Math.max(0, Math.abs(x - this.centerX(c)) - h);
    const dy = Math.max(0, Math.abs(y - this.centerY(c)) - h);
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Ligne libre au sol de (x0, y0) à (x1, y1) pour `team` : faux si un bloc la coupe.
   * `walk` : ligne de marche (l'eau la coupe) ; sinon ligne de tir. Parcours des cases (DDA).
   */
  lineClear(team: number, x0: number, y0: number, x1: number, y1: number, walk = false): boolean {
    const size = this.size;
    let cx = this.cellX(x0);
    let cy = this.cellY(y0);
    const ex = this.cellX(x1);
    const ey = this.cellY(y1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const invX = dx !== 0 ? Math.abs(size / dx) : Infinity;
    const invY = dy !== 0 ? Math.abs(size / dy) : Infinity;
    const fx = (x0 - this.originX) / size - cx;
    const fy = (y0 - this.originY) / size - cy;
    let tMaxX = dx !== 0 ? (dx > 0 ? 1 - fx : fx) * invX : Infinity;
    let tMaxY = dy !== 0 ? (dy > 0 ? 1 - fy : fy) * invY : Infinity;
    for (let guard = 0; guard < this.cols + this.rows + 2; guard++) {
      const c = cy * this.cols + cx;
      if (walk ? this.solidFor(team, c) : this.blocksShot(team, c)) return false;
      if (cx === ex && cy === ey) return true;
      if (tMaxX < tMaxY) {
        tMaxX += invX;
        cx += stepX;
      } else {
        tMaxY += invY;
        cy += stepY;
      }
      if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return true;
    }
    return true;
  }

  /** Inflige des dégâts au bloc c ; renvoie vrai s'il tombe. */
  damage(c: number, amount: number, events: EventBuffer): boolean {
    if (this.type[c] === WALL_NONE || this.hp[c]! <= 0) return false;
    const left = this.hp[c]! - amount;
    this.hp[c] = left > 0 ? left : 0;
    if (left > 0) return false;
    this.dirty = true;
    events.explosion(this.centerX(c), this.centerY(c), this.owner, this.size * 0.75);
    return true;
  }

  /** Dégâts de zone sur les blocs dont le bord est à moins de `radius` de (x, y). */
  damageZone(team: number, x: number, y: number, radius: number, amount: number, events: EventBuffer): void {
    const x0 = this.cellX(x - radius);
    const x1 = this.cellX(x + radius);
    const y0 = this.cellY(y - radius);
    const y1 = this.cellY(y + radius);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = cy * this.cols + cx;
        if (this.attackableBy(team, c) && this.edgeDistance(c, x, y) <= radius) this.damage(c, amount, events);
      }
    }
  }

  /** Coût d'entrée dans la case c pour `team` (Infinity = infranchissable). */
  private cost(team: number, c: number): number {
    if (!this.solidFor(team, c)) return 1;
    // Eau, bâtiments, rochers, et ses propres murs : on ne passe pas.
    if (!this.attackableBy(team, c)) return Infinity;
    return 1 + this.hp[c]! / TERRAIN.coutParPv;
  }

  /**
   * Champ de navigation de `team` : depuis chaque case, coût du chemin vers la case la plus
   * proche occupée par l'ennemi (posX/posY des unités de l'autre équipe), et case suivante.
   */
  buildFlow(team: number, posX: Float32Array, posY: Float32Array, teams: Uint8Array, count: number): void {
    const cells = this.cells;
    const base = team * cells;
    const dist = this.dist;
    const next = this.next;
    const done = this.done;
    const source = this.source;
    dist.fill(Infinity, base, base + cells);
    next.fill(-1, base, base + cells);
    done.fill(0);
    source.fill(0);
    let size = 0;
    for (let i = 0; i < count; i++) {
      if (teams[i] === team) continue;
      const c = this.cellAt(posX[i]!, posY[i]!);
      if (source[c]) continue;
      source[c] = 1;
      dist[base + c] = 0;
      size = this.push(size, c, 0);
    }
    this.run(team, dist, next, base, size);
    this.buildAim(team, next, this.aim, base);
  }

  /**
   * Points de visée : la case d'après si elle et la suivante sont praticables (on coupe les angles
   * sans raser les obstacles), sinon la case suivante.
   */
  private buildAim(team: number, next: Int32Array, aim: Int32Array, base: number): void {
    for (let c = 0; c < this.cells; c++) {
      const n = next[base + c]!;
      if (n < 0) {
        aim[base + c] = -1;
        continue;
      }
      const after = next[base + n]!;
      aim[base + c] = after >= 0 && !this.solidFor(team, after) && !this.solidFor(team, n) ? after : n;
    }
  }

  /** Champ du point de passage `slot` pour `team` : chemin vers la case de (x, y). */
  buildFlowTo(slot: number, team: number, x: number, y: number): void {
    const cells = this.cells;
    const base = slot * cells;
    this.wpDist.fill(Infinity, base, base + cells);
    this.wpNext.fill(-1, base, base + cells);
    this.done.fill(0);
    this.source.fill(0);
    const c = this.cellAt(x, y);
    this.source[c] = 1;
    this.wpDist[base + c] = 0;
    this.run(team, this.wpDist, this.wpNext, base, this.push(0, c, 0));
    this.buildAim(team, this.wpNext, this.wpAim, base);
  }

  /** Dijkstra depuis les sources déjà poussées dans le tas. */
  private run(team: number, dist: Float32Array, next: Int32Array, base: number, size: number): void {
    const cols = this.cols;
    const rows = this.rows;
    const done = this.done;
    const source = this.source;
    while (size > 0) {
      const u = this.heap[0]!;
      const du = this.heapKey[0]!;
      size = this.pop(size);
      if (done[u]) continue;
      done[u] = 1;
      // Aller de v vers u coûte l'entrée dans u (sauf si u est une source : l'ennemi est là).
      const enter = source[u] ? 1 : this.cost(team, u);
      if (enter === Infinity) continue;
      const ux = u % cols;
      const uy = (u - ux) / cols;
      for (let oy = -1; oy <= 1; oy++) {
        const vy = uy + oy;
        if (vy < 0 || vy >= rows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const vx = ux + ox;
          if (vx < 0 || vx >= cols) continue;
          const v = vy * cols + vx;
          if (done[v]) continue;
          let len = 1;
          if (ox !== 0 && oy !== 0) {
            // Pas de diagonale entre deux coins solides.
            if (this.solidFor(team, uy * cols + vx) || this.solidFor(team, vy * cols + ux)) continue;
            len = SQRT2;
          }
          const d = du + len * enter;
          if (d < dist[base + v]!) {
            dist[base + v] = d;
            next[base + v] = u;
            size = this.push(size, v, d);
          }
        }
      }
    }
  }

  private push(size: number, c: number, key: number): number {
    if (size >= this.heap.length) return size; // ne peut pas arriver (taille 8 x cases)
    let i = size++;
    const heap = this.heap;
    const keys = this.heapKey;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p]! < key || (keys[p] === key && heap[p]! < c)) break;
      heap[i] = heap[p]!;
      keys[i] = keys[p]!;
      i = p;
    }
    heap[i] = c;
    keys[i] = key;
    return size;
  }

  private pop(size: number): number {
    const heap = this.heap;
    const keys = this.heapKey;
    const last = --size;
    if (last <= 0) return size < 0 ? 0 : size;
    const c = heap[last]!;
    const key = keys[last]!;
    let i = 0;
    for (;;) {
      let m = 2 * i + 1;
      if (m >= last) break;
      if (m + 1 < last && (keys[m + 1]! < keys[m]! || (keys[m + 1] === keys[m] && heap[m + 1]! < heap[m]!))) m++;
      if (keys[m]! > key || (keys[m] === key && heap[m]! > c)) break;
      heap[i] = heap[m]!;
      keys[i] = keys[m]!;
      i = m;
    }
    heap[i] = c;
    keys[i] = key;
    return size;
  }

  /**
   * Repousse hors des blocs solides les unités qui y pénètrent (cercle contre carré).
   * Renvoie le nombre d'unités déplacées.
   */
  resolve(posX: Float32Array, posY: Float32Array, radius: Float32Array, teams: Uint8Array, count: number): void {
    const h = this.size / 2;
    for (let i = 0; i < count; i++) {
      const r = radius[i]!;
      let x = posX[i]!;
      let y = posY[i]!;
      const team = teams[i]!;
      const x0 = this.cellX(x - r);
      const x1 = this.cellX(x + r);
      const y0 = this.cellY(y - r);
      const y1 = this.cellY(y + r);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const c = cy * this.cols + cx;
          if (!this.solidFor(team, c)) continue;
          const bx = this.originX + (cx + 0.5) * this.size;
          const by = this.originY + (cy + 0.5) * this.size;
          const ddx = x - bx;
          const ddy = y - by;
          const qx = ddx < -h ? -h : ddx > h ? h : ddx;
          const qy = ddy < -h ? -h : ddy > h ? h : ddy;
          const ox = ddx - qx;
          const oy = ddy - qy;
          const d2 = ox * ox + oy * oy;
          if (d2 >= r * r) continue;
          if (d2 > 1e-12) {
            const d = Math.sqrt(d2);
            const push = (r - d) / d;
            x += ox * push;
            y += oy * push;
          } else {
            // Centre dans le bloc : sortie par le côté le plus proche.
            const px = h + r - Math.abs(ddx);
            const py = h + r - Math.abs(ddy);
            if (px < py) x += ddx >= 0 ? px : -px;
            else y += ddy >= 0 ? py : -py;
          }
        }
      }
      posX[i] = x;
      posY[i] = y;
    }
  }
}
