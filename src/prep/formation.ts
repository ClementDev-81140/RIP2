// Formation peinte sur une grille de cases (écran de préparation). Logique pure, sans DOM :
// testée par Vitest et utilisée pour l'armée du joueur comme pour l'armée ennemie d'essai.
import { PREP, type Zone } from '../data/prep.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../data/units.ts';

/** Côté (en cases) du carré occupé par une forme : 1 pour un Cercle, 3 pour un Hexagone. */
export function footprint(kind: number, cell: number = PREP.case): number {
  return Math.max(1, Math.ceil((2 * UNITS[kind]!.rayon) / cell - 1e-6));
}

/** Rectangle de cases [c0, c1) × [r0, r1). */
export interface CellRect {
  readonly c0: number;
  readonly r0: number;
  readonly c1: number;
  readonly r1: number;
}

/** Normalise deux coins (cases incluses) en rectangle [c0, c1) × [r0, r1). */
export function rectFromCorners(ca: number, ra: number, cb: number, rb: number): CellRect {
  return { c0: Math.min(ca, cb), r0: Math.min(ra, rb), c1: Math.max(ca, cb) + 1, r1: Math.max(ra, rb) + 1 };
}

/**
 * Motif copié ou enregistré : triplets (forme, dc, dr) relatifs au coin du motif,
 * avec l'index (dans les triplets) du Roi éventuel.
 */
export interface Pattern {
  readonly cells: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly king: number;
}

export interface PasteResult {
  readonly placed: number;
  /** Unités du motif non posées (case occupée, hors zone ou plus d'unités en réserve). */
  readonly skipped: number;
}

/** Données transmises à la simulation : triplets (forme, x, y) et index du Roi (-1 sans Roi). */
export interface Placements {
  readonly placements: number[];
  readonly king: number;
}

/**
 * Une armée peinte. Chaque unité occupe un carré de `footprint` cases dont on garde le coin bas-gauche.
 * Les unités sont des tableaux simples (quelques milliers au plus, uniquement en préparation).
 */
export class Formation {
  readonly zone: Zone;
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  /** Case -> index d'unité + 1 (0 = libre). */
  private readonly occ: Int32Array;
  readonly kinds: number[] = [];
  readonly col: number[] = [];
  readonly row: number[] = [];
  /** Index du Roi (-1 sans Roi). */
  king = -1;
  /** Unités placées par forme. */
  readonly placed = new Int32Array(KIND_COUNT);
  /** Unités possédées par forme (Infinity = sans limite). */
  readonly owned: number[];
  /** Incrémenté à chaque modification (sert à l'annulation et au rafraîchissement). */
  version = 0;
  private readonly fp: Int32Array;

  constructor(zone: Zone, owned: readonly number[], cell: number = PREP.case) {
    this.zone = zone;
    this.cell = cell;
    this.cols = Math.max(1, Math.floor((zone.maxX - zone.minX) / cell + 1e-6));
    this.rows = Math.max(1, Math.floor((zone.maxY - zone.minY) / cell + 1e-6));
    this.occ = new Int32Array(this.cols * this.rows);
    this.owned = [];
    for (let k = 0; k < KIND_COUNT; k++) this.owned.push(owned[k] ?? 0);
    this.fp = new Int32Array(KIND_COUNT);
    for (let k = 0; k < KIND_COUNT; k++) this.fp[k] = footprint(k, cell);
  }

  get count(): number {
    return this.kinds.length;
  }

  get totalPlaced(): number {
    return this.kinds.length;
  }

  footprintOf(kind: number): number {
    return this.fp[kind]!;
  }

  /** Case (colonne) sous l'abscisse x (peut sortir de la zone). */
  cellX(x: number): number {
    return Math.floor((x - this.zone.minX) / this.cell);
  }

  cellY(y: number): number {
    return Math.floor((y - this.zone.minY) / this.cell);
  }

  /** Coin bas-gauche d'une case en coordonnées du monde. */
  cellToWorldX(c: number): number {
    return this.zone.minX + c * this.cell;
  }

  cellToWorldY(r: number): number {
    return this.zone.minY + r * this.cell;
  }

  centerX(id: number): number {
    return this.zone.minX + (this.col[id]! + this.fp[this.kinds[id]!]! / 2) * this.cell;
  }

  centerY(id: number): number {
    return this.zone.minY + (this.row[id]! + this.fp[this.kinds[id]!]! / 2) * this.cell;
  }

  /**
   * Change les unités possédées (recrutement, sauvegarde importée). Les unités placées en trop
   * sont retirées, les plus récentes d'abord. Renvoie le nombre d'unités retirées.
   */
  setOwned(owned: readonly number[]): number {
    let removed = 0;
    for (let k = 0; k < KIND_COUNT; k++) {
      this.owned[k] = owned[k] ?? 0;
      for (let id = this.kinds.length - 1; id >= 0 && this.placed[k]! > this.owned[k]!; id--) {
        if (this.kinds[id] !== k) continue;
        this.remove(id);
        removed++;
      }
    }
    this.version++;
    return removed;
  }

  remaining(kind: number): number {
    return this.owned[kind]! - this.placed[kind]!;
  }

  /** Valeur en or des unités placées. */
  value(): number {
    let v = 0;
    for (let k = 0; k < KIND_COUNT; k++) v += this.placed[k]! * UNITS[k]!.or;
    return v;
  }

  inside(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < this.cols && r < this.rows;
  }

  /** Index de l'unité qui occupe la case (c, r), ou -1. */
  unitAt(c: number, r: number): number {
    if (!this.inside(c, r)) return -1;
    return this.occ[r * this.cols + c]! - 1;
  }

  unitAtWorld(x: number, y: number): number {
    return this.unitAt(this.cellX(x), this.cellY(y));
  }

  /** Vrai si une unité de cette forme peut occuper le carré dont le coin est (c, r). */
  canPlace(kind: number, c: number, r: number): boolean {
    const f = this.fp[kind]!;
    if (c < 0 || r < 0 || c + f > this.cols || r + f > this.rows) return false;
    for (let y = r; y < r + f; y++) {
      for (let x = c; x < c + f; x++) if (this.occ[y * this.cols + x] !== 0) return false;
    }
    return true;
  }

  private fill(id: number, value: number): void {
    const f = this.fp[this.kinds[id]!]!;
    const c = this.col[id]!;
    const r = this.row[id]!;
    for (let y = r; y < r + f; y++) for (let x = c; x < c + f; x++) this.occ[y * this.cols + x] = value;
  }

  /** Pose sans vérifier la réserve (annulation, déplacement). Renvoie l'index ou -1. */
  private placeRaw(kind: number, c: number, r: number): number {
    if (!this.canPlace(kind, c, r)) return -1;
    const id = this.kinds.length;
    this.kinds.push(kind);
    this.col.push(c);
    this.row.push(r);
    this.fill(id, id + 1);
    this.placed[kind]!++;
    this.version++;
    return id;
  }

  /** Pose une unité si la case est libre et s'il en reste en réserve. Renvoie l'index ou -1. */
  place(kind: number, c: number, r: number): number {
    if (this.remaining(kind) <= 0) return -1;
    return this.placeRaw(kind, c, r);
  }

  /** Retire l'unité `id` (la dernière unité prend sa place dans les tableaux). */
  remove(id: number): void {
    const last = this.kinds.length - 1;
    if (id < 0 || id > last) return;
    this.fill(id, 0);
    this.placed[this.kinds[id]!]!--;
    if (this.king === id) this.king = -1;
    if (id !== last) {
      this.kinds[id] = this.kinds[last]!;
      this.col[id] = this.col[last]!;
      this.row[id] = this.row[last]!;
      this.fill(id, id + 1);
      if (this.king === last) this.king = id;
    }
    this.kinds.pop();
    this.col.pop();
    this.row.pop();
    this.version++;
  }

  /**
   * Un coup de pinceau carré de `size` cases centré sur (x, y). Les grosses formes sont alignées sur
   * une grille de leur taille pour que les coups successifs s'emboîtent. Quand la réserve ne suffit pas,
   * les cases les plus proches du centre sont servies d'abord. Renvoie le nombre d'unités posées.
   */
  paint(kind: number, x: number, y: number, size: number): number {
    if (this.remaining(kind) <= 0) return 0;
    const f = this.fp[kind]!;
    const cc = (x - this.zone.minX) / this.cell;
    const cr = (y - this.zone.minY) / this.cell;
    const c0 = Math.floor(cc) - Math.floor(size / 2);
    const r0 = Math.floor(cr) - Math.floor(size / 2);
    const cand: number[] = [];
    for (let r = Math.ceil(r0 / f) * f; r + f <= r0 + size; r += f) {
      for (let c = Math.ceil(c0 / f) * f; c + f <= c0 + size; c += f) {
        if (this.canPlace(kind, c, r)) cand.push(c, r);
      }
    }
    if (cand.length === 0) return 0;
    const order: number[] = [];
    for (let i = 0; i < cand.length / 2; i++) order.push(i);
    const d = (i: number): number => {
      const dx = cand[2 * i]! + f / 2 - cc;
      const dy = cand[2 * i + 1]! + f / 2 - cr;
      return dx * dx + dy * dy;
    };
    order.sort((a, b) => d(a) - d(b) || a - b);
    let n = 0;
    for (const i of order) {
      if (this.remaining(kind) <= 0) break;
      if (this.place(kind, cand[2 * i]!, cand[2 * i + 1]!) >= 0) n++;
    }
    return n;
  }

  /** Coups de pinceau le long d'un segment (glisser). */
  paintLine(kind: number, x0: number, y0: number, x1: number, y1: number, size: number): number {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(this.cell, size * this.cell * PREP.pasGlisse);
    const n = Math.max(1, Math.ceil(len / step));
    let placed = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      placed += this.paint(kind, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, size);
    }
    return placed;
  }

  /** Efface l'unité sous (x, y). Renvoie vrai si une unité a été retirée. */
  eraseAt(x: number, y: number): boolean {
    const id = this.unitAtWorld(x, y);
    if (id < 0) return false;
    this.remove(id);
    return true;
  }

  /** Efface les unités traversées par un segment (gomme glissée, une unité à la fois). */
  eraseLine(x0: number, y0: number, x1: number, y1: number): number {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(len / (this.cell * 0.5)));
    let removed = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this.eraseAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) removed++;
    }
    return removed;
  }

  /**
   * Double-clic : couronne le Cercle sous (x, y), ou lui retire la couronne s'il l'a déjà.
   * Renvoie 'roi', 'retire', ou null si la case ne contient pas de Cercle.
   */
  toggleKing(x: number, y: number): 'roi' | 'retire' | null {
    const id = this.unitAtWorld(x, y);
    if (id < 0 || !UNITS[this.kinds[id]!]!.peutEtreRoi) return null;
    this.version++;
    if (this.king === id) {
      this.king = -1;
      return 'retire';
    }
    this.king = id;
    return 'roi';
  }

  /** Couronne le Cercle le plus proche du centre de la formation (armée ennemie d'essai). */
  crownCentral(): void {
    const circle = kindIndex('cercle');
    let sx = 0;
    let sy = 0;
    const n = this.count;
    if (n === 0) return;
    for (let i = 0; i < n; i++) {
      sx += this.centerX(i);
      sy += this.centerY(i);
    }
    sx /= n;
    sy /= n;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (this.kinds[i] !== circle) continue;
      const d = (this.centerX(i) - sx) ** 2 + (this.centerY(i) - sy) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      this.king = best;
      this.version++;
    }
  }

  clear(): void {
    if (this.kinds.length === 0 && this.king < 0) return;
    this.occ.fill(0);
    this.kinds.length = 0;
    this.col.length = 0;
    this.row.length = 0;
    this.placed.fill(0);
    this.king = -1;
    this.version++;
  }

  /** État complet : [roi, forme, colonne, rangée, ...]. */
  serialize(): number[] {
    const out: number[] = [this.king];
    for (let i = 0; i < this.kinds.length; i++) out.push(this.kinds[i]!, this.col[i]!, this.row[i]!);
    return out;
  }

  /** Restaure un état produit par serialize() (annulation). */
  restore(data: readonly number[]): void {
    this.occ.fill(0);
    this.kinds.length = 0;
    this.col.length = 0;
    this.row.length = 0;
    this.placed.fill(0);
    this.king = -1;
    for (let i = 1; i + 2 < data.length; i += 3) this.placeRaw(data[i]!, data[i + 1]!, data[i + 2]!);
    const k = data[0] ?? -1;
    this.king = k >= 0 && k < this.kinds.length ? k : -1;
    this.version++;
  }

  /** Unités dont le coin est dans le rectangle. */
  idsInRect(rect: CellRect): number[] {
    const ids: number[] = [];
    for (let i = 0; i < this.kinds.length; i++) {
      const c = this.col[i]!;
      const r = this.row[i]!;
      if (c >= rect.c0 && c < rect.c1 && r >= rect.r0 && r < rect.r1) ids.push(i);
    }
    return ids;
  }

  /** Motif des unités du rectangle (relatif au coin du rectangle), ou null s'il est vide. */
  copy(rect: CellRect): Pattern | null {
    const ids = this.idsInRect(rect);
    if (ids.length === 0) return null;
    const cells: number[] = [];
    let king = -1;
    for (const id of ids) {
      if (id === this.king) king = cells.length / 3;
      cells.push(this.kinds[id]!, this.col[id]! - rect.c0, this.row[id]! - rect.r0);
    }
    return { cells, width: rect.c1 - rect.c0, height: rect.r1 - rect.r0, king };
  }

  /** Motif de toute la formation, relatif au coin de la zone (formations enregistrées). */
  toPattern(): Pattern {
    return this.copy({ c0: 0, r0: 0, c1: this.cols, r1: this.rows }) ?? { cells: [], width: this.cols, height: this.rows, king: -1 };
  }

  /**
   * Colle un motif avec son coin en (c, r), dans la limite de la réserve et des cases libres.
   * Le Roi du motif n'est repris que si `withKing` (on ne duplique pas un Roi en collant).
   */
  paste(p: Pattern, c: number, r: number, withKing = false): PasteResult {
    let placed = 0;
    let skipped = 0;
    for (let i = 0; i + 2 < p.cells.length; i += 3) {
      const id = this.place(p.cells[i]!, c + p.cells[i + 1]!, r + p.cells[i + 2]!);
      if (id >= 0) {
        placed++;
        if (withKing && p.king === i / 3 && UNITS[p.cells[i]!]!.peutEtreRoi) this.king = id;
      } else {
        skipped++;
      }
    }
    return { placed, skipped };
  }

  /** Remplace la formation par un motif enregistré (relatif au coin de la zone). */
  load(p: Pattern): PasteResult {
    this.clear();
    return this.paste(p, 0, 0, true);
  }

  /** Supprime les unités du rectangle. Renvoie le nombre d'unités retirées. */
  deleteRect(rect: CellRect): number {
    const ids = this.idsInRect(rect).sort((a, b) => b - a);
    for (const id of ids) this.remove(id);
    return ids.length;
  }

  /**
   * Déplace les unités du rectangle de (dc, dr) cases. Une unité qui ne trouve pas de place à
   * l'arrivée reste à son ancienne position ; si celle-ci a été prise, elle retourne en réserve.
   */
  move(rect: CellRect, dc: number, dr: number): { moved: number; kept: number; dropped: number } {
    const ids = this.idsInRect(rect);
    if (ids.length === 0 || (dc === 0 && dr === 0)) return { moved: 0, kept: ids.length, dropped: 0 };
    const items: { kind: number; c: number; r: number; king: boolean }[] = [];
    for (const id of ids) items.push({ kind: this.kinds[id]!, c: this.col[id]!, r: this.row[id]!, king: id === this.king });
    for (const it of items) this.remove(this.unitAt(it.c, it.r));
    const failed: typeof items = [];
    let moved = 0;
    for (const it of items) {
      const id = this.placeRaw(it.kind, it.c + dc, it.r + dr);
      if (id < 0) failed.push(it);
      else {
        moved++;
        if (it.king) this.king = id;
      }
    }
    let kept = 0;
    for (const it of failed) {
      const id = this.placeRaw(it.kind, it.c, it.r);
      if (id >= 0) {
        kept++;
        if (it.king) this.king = id;
      }
    }
    return { moved, kept, dropped: failed.length - kept };
  }

  /**
   * Bloc rectangulaire d'unités (armée ennemie d'essai) : centre (x, y) en unités de monde,
   * `depth` unités le long de x et `width` le long de y. Ignore la réserve.
   */
  placeBlock(kind: number, x: number, y: number, depth: number, width: number): number {
    const f = this.fp[kind]!;
    const c0 = Math.round((x - this.zone.minX) / this.cell - (depth * f) / 2);
    const r0 = Math.round((y - this.zone.minY) / this.cell - (width * f) / 2);
    let n = 0;
    for (let i = 0; i < depth; i++) {
      for (let j = 0; j < width; j++) if (this.placeRaw(kind, c0 + i * f, r0 + j * f) >= 0) n++;
    }
    return n;
  }

  /** Positions (centres des carrés) à transmettre à la simulation. */
  toPlacements(): Placements {
    const placements: number[] = [];
    for (let i = 0; i < this.kinds.length; i++) placements.push(this.kinds[i]!, this.centerX(i), this.centerY(i));
    return { placements, king: this.king };
  }
}

/** Pile d'annulation : un état par coup de pinceau (appui -> relâchement) ou par action. */
export class History {
  private readonly stack: number[][] = [];
  private pending: { state: number[]; version: number } | null = null;
  private readonly max: number;

  constructor(max: number = PREP.annulerMax) {
    this.max = max;
  }

  get size(): number {
    return this.stack.length;
  }

  /** Mémorise l'état avant un coup. */
  begin(f: Formation): void {
    this.pending = { state: f.serialize(), version: f.version };
  }

  /** Termine le coup : l'état n'est gardé que si la formation a changé. */
  end(f: Formation): void {
    const p = this.pending;
    this.pending = null;
    if (!p || p.version === f.version) return;
    this.stack.push(p.state);
    if (this.stack.length > this.max) this.stack.shift();
  }

  /** Abandonne le coup en cours et remet la formation dans l'état d'avant. */
  cancel(f: Formation): void {
    const p = this.pending;
    this.pending = null;
    if (p && p.version !== f.version) f.restore(p.state);
  }

  /** Exécute une action annulable d'un bloc. */
  record(f: Formation, action: () => void): void {
    this.begin(f);
    action();
    this.end(f);
  }

  undo(f: Formation): boolean {
    const s = this.stack.pop();
    if (!s) return false;
    f.restore(s);
    return true;
  }

  clear(): void {
    this.stack.length = 0;
    this.pending = null;
  }
}
