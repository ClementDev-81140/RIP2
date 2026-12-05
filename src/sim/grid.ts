/**
 * Grille spatiale uniforme reconstruite à chaque tick par tri par comptage.
 * Après build(), les unités de la case c sont cellItems[cellStart[c] .. cellStart[c+1]-1],
 * dans l'ordre croissant de leur index (tri stable : résultat déterministe).
 */
export class SpatialGrid {
  cellSize = 1;
  invCell = 1;
  cols = 1;
  rows = 1;
  originX = 0;
  originY = 0;
  /** Début de chaque case dans cellItems ; taille = nombre de cases + 1. */
  cellStart: Int32Array = new Int32Array(2);
  /** Index des unités, regroupés par case. */
  readonly cellItems: Int32Array;
  /** Case de chaque unité (calculée au build). */
  readonly unitCell: Int32Array;

  constructor(capacity: number) {
    this.cellItems = new Int32Array(capacity);
    this.unitCell = new Int32Array(capacity);
  }

  /** Dimensionne la grille pour couvrir le rectangle donné (à l'initialisation seulement). */
  configure(minX: number, minY: number, maxX: number, maxY: number, cellSize: number): void {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.originX = minX;
    this.originY = minY;
    this.cols = Math.max(1, Math.ceil((maxX - minX) / cellSize));
    this.rows = Math.max(1, Math.ceil((maxY - minY) / cellSize));
    const needed = this.cols * this.rows + 1;
    if (this.cellStart.length !== needed) this.cellStart = new Int32Array(needed);
  }

  cellX(x: number): number {
    const c = Math.floor((x - this.originX) * this.invCell);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  cellY(y: number): number {
    const r = Math.floor((y - this.originY) * this.invCell);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  build(posX: Float32Array, posY: Float32Array, count: number): void {
    const start = this.cellStart;
    const items = this.cellItems;
    const unitCell = this.unitCell;
    const cells = this.cols * this.rows;
    start.fill(0);
    for (let i = 0; i < count; i++) {
      const c = this.cellY(posY[i]!) * this.cols + this.cellX(posX[i]!);
      unitCell[i] = c;
      start[c + 1]!++;
    }
    for (let c = 0; c < cells; c++) start[c + 1]! += start[c]!;
    // Remplissage dans l'ordre des index : start[c] sert de curseur d'écriture.
    for (let i = 0; i < count; i++) {
      const c = unitCell[i]!;
      items[start[c]!++] = i;
    }
    // Les curseurs ont avancé d'une case : on décale pour retrouver les débuts.
    for (let c = cells; c > 0; c--) start[c] = start[c - 1]!;
    start[0] = 0;
  }

  /**
   * Écrit dans `out` les unités dont le centre est à moins de `r` de (x, y).
   * Renvoie le nombre trouvé. Sert aux tests et aux outils, pas à la boucle chaude.
   */
  queryRadius(
    posX: Float32Array,
    posY: Float32Array,
    x: number,
    y: number,
    r: number,
    out: Int32Array,
  ): number {
    const x0 = this.cellX(x - r);
    const x1 = this.cellX(x + r);
    const y0 = this.cellY(y - r);
    const y1 = this.cellY(y + r);
    const r2 = r * r;
    let n = 0;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = cy * this.cols + cx;
        const end = this.cellStart[c + 1]!;
        for (let k = this.cellStart[c]!; k < end; k++) {
          const j = this.cellItems[k]!;
          const dx = posX[j]! - x;
          const dy = posY[j]! - y;
          if (dx * dx + dy * dy < r2 && n < out.length) out[n++] = j;
        }
      }
    }
    return n;
  }
}
