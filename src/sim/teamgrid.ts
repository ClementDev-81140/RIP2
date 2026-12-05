import { TEAM_COUNT } from '../data/colors.ts';

/**
 * Grille de ciblage séparée par équipe (tri par comptage sur la clé équipe × case) :
 * la recherche d'ennemis ne parcourt jamais les alliés.
 * S'y ajoute une grille grossière (somme des positions par équipe) pour repérer
 * le groupe ennemi le plus proche quand aucun ennemi n'est à portée de recherche.
 */
export class TeamGrid {
  cellSize = 4;
  invCell = 0.25;
  cols = 1;
  rows = 1;
  cells = 1;
  originX = 0;
  originY = 0;
  /** Début de chaque (équipe, case) dans items ; taille = TEAM_COUNT * cells + 1. */
  cellStart: Int32Array = new Int32Array(TEAM_COUNT + 1);
  readonly items: Int32Array;
  private readonly unitKey: Int32Array;

  // Grille grossière.
  factor = 4;
  coarseCols = 1;
  coarseRows = 1;
  coarseCells = 1;
  coarseCount: Int32Array = new Int32Array(TEAM_COUNT);
  coarseSumX: Float64Array = new Float64Array(TEAM_COUNT);
  coarseSumY: Float64Array = new Float64Array(TEAM_COUNT);

  constructor(capacity: number) {
    this.items = new Int32Array(capacity);
    this.unitKey = new Int32Array(capacity);
  }

  configure(minX: number, minY: number, maxX: number, maxY: number, cellSize: number, factor: number): void {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.originX = minX;
    this.originY = minY;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / cellSize));
    this.rows = Math.max(1, Math.ceil((maxY - minY) / cellSize));
    this.cells = this.cols * this.rows;
    this.cellStart = new Int32Array(TEAM_COUNT * this.cells + 1);
    this.factor = factor;
    this.coarseCols = Math.ceil(this.cols / factor);
    this.coarseRows = Math.ceil(this.rows / factor);
    this.coarseCells = this.coarseCols * this.coarseRows;
    this.coarseCount = new Int32Array(TEAM_COUNT * this.coarseCells);
    this.coarseSumX = new Float64Array(TEAM_COUNT * this.coarseCells);
    this.coarseSumY = new Float64Array(TEAM_COUNT * this.coarseCells);
  }

  cellX(x: number): number {
    const c = Math.floor((x - this.originX) * this.invCell);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  cellY(y: number): number {
    const r = Math.floor((y - this.originY) * this.invCell);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  build(posX: Float32Array, posY: Float32Array, team: Uint8Array, count: number): void {
    const start = this.cellStart;
    const items = this.items;
    const key = this.unitKey;
    const cells = this.cells;
    const total = TEAM_COUNT * cells;
    const f = this.factor;
    const ccols = this.coarseCols;
    const cc = this.coarseCells;
    const cCount = this.coarseCount;
    const cSumX = this.coarseSumX;
    const cSumY = this.coarseSumY;
    start.fill(0);
    cCount.fill(0);
    cSumX.fill(0);
    cSumY.fill(0);
    for (let i = 0; i < count; i++) {
      const x = posX[i]!;
      const y = posY[i]!;
      const cx = this.cellX(x);
      const cy = this.cellY(y);
      const t = team[i]!;
      const k = t * cells + cy * this.cols + cx;
      key[i] = k;
      start[k + 1]!++;
      const ck = t * cc + ((cy / f) | 0) * ccols + ((cx / f) | 0);
      cCount[ck]!++;
      cSumX[ck]! += x;
      cSumY[ck]! += y;
    }
    for (let c = 0; c < total; c++) start[c + 1]! += start[c]!;
    for (let i = 0; i < count; i++) items[start[key[i]!]!++] = i;
    for (let c = total; c > 0; c--) start[c] = start[c - 1]!;
    start[0] = 0;
  }

  /**
   * Unité de l'équipe `team` la plus proche de (x, y), à moins de maxR (distance des centres).
   * Recherche par anneaux de cases, arrêtée dès qu'aucun anneau suivant ne peut faire mieux.
   * `hp` permet d'ignorer les unités déjà mortes pendant ce tick. Renvoie -1 si aucune.
   */
  nearest(
    team: number,
    x: number,
    y: number,
    maxR: number,
    posX: Float32Array,
    posY: Float32Array,
    hp: Float32Array,
    incoming: Float32Array | null = null,
  ): number {
    const cx = this.cellX(x);
    const cy = this.cellY(y);
    const cols = this.cols;
    const rows = this.rows;
    const base = team * this.cells;
    const start = this.cellStart;
    const items = this.items;
    const maxRing = Math.ceil(maxR * this.invCell);
    let best = -1;
    let bestD2 = maxR * maxR;
    for (let k = 0; k <= maxRing; k++) {
      const y0 = cy - k;
      const y1 = cy + k;
      for (let gy = y0 < 0 ? 0 : y0; gy <= (y1 >= rows ? rows - 1 : y1); gy++) {
        const edgeRow = gy === y0 || gy === y1;
        const step = edgeRow ? 1 : 2 * k;
        for (let gx = cx - k; gx <= cx + k; gx += step === 0 ? 1 : step) {
          if (gx < 0 || gx >= cols) continue;
          const c = base + gy * cols + gx;
          const end = start[c + 1]!;
          for (let a = start[c]!; a < end; a++) {
            const j = items[a]!;
            if (hp[j]! <= 0 || (incoming !== null && hp[j]! - incoming[j]! <= 0)) continue;
            const dx = posX[j]! - x;
            const dy = posY[j]! - y;
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2 || (d2 === bestD2 && best >= 0 && j < best)) {
              bestD2 = d2;
              best = j;
            }
          }
        }
      }
      // Tout point d'un anneau k+1 est à au moins k cases de (x, y).
      const reach = k * this.cellSize;
      if (best >= 0 && bestD2 <= reach * reach) break;
    }
    return best;
  }

  /** Écrit dans `out` les unités vivantes de `team` à moins de r de (x, y) ; renvoie leur nombre. */
  query(
    team: number,
    x: number,
    y: number,
    r: number,
    posX: Float32Array,
    posY: Float32Array,
    hp: Float32Array,
    out: Int32Array,
  ): number {
    const x0 = this.cellX(x - r);
    const x1 = this.cellX(x + r);
    const y0 = this.cellY(y - r);
    const y1 = this.cellY(y + r);
    const base = team * this.cells;
    const r2 = r * r;
    let n = 0;
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        const c = base + gy * this.cols + gx;
        const end = this.cellStart[c + 1]!;
        for (let a = this.cellStart[c]!; a < end; a++) {
          const j = this.items[a]!;
          if (hp[j]! <= 0) continue;
          const dx = posX[j]! - x;
          const dy = posY[j]! - y;
          if (dx * dx + dy * dy <= r2 && n < out.length) out[n++] = j;
        }
      }
    }
    return n;
  }

  /**
   * Centre du groupe de `team` (case grossière) le plus proche de (x, y).
   * Écrit dans out[0], out[1] ; renvoie false si l'équipe n'a plus personne.
   */
  nearestGroup(team: number, x: number, y: number, out: Float64Array): boolean {
    const size = this.cellSize * this.factor;
    const cx = Math.min(this.coarseCols - 1, Math.max(0, Math.floor((x - this.originX) / size)));
    const cy = Math.min(this.coarseRows - 1, Math.max(0, Math.floor((y - this.originY) / size)));
    const cols = this.coarseCols;
    const rows = this.coarseRows;
    const base = team * this.coarseCells;
    const maxRing = Math.max(cols, rows);
    let found = false;
    let bestD2 = Infinity;
    for (let k = 0; k <= maxRing; k++) {
      for (let gy = cy - k; gy <= cy + k; gy++) {
        if (gy < 0 || gy >= rows) continue;
        const edgeRow = gy === cy - k || gy === cy + k;
        const step = edgeRow || k === 0 ? 1 : 2 * k;
        for (let gx = cx - k; gx <= cx + k; gx += step) {
          if (gx < 0 || gx >= cols) continue;
          const c = base + gy * cols + gx;
          const n = this.coarseCount[c]!;
          if (n === 0) continue;
          const mx = this.coarseSumX[c]! / n;
          const my = this.coarseSumY[c]! / n;
          const dx = mx - x;
          const dy = my - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            out[0] = mx;
            out[1] = my;
            found = true;
          }
        }
      }
      const reach = k * size;
      if (found && bestD2 <= reach * reach) break;
    }
    return found;
  }
}
