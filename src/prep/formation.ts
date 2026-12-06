// Formation peinte sur une grille de cases (écran de préparation). Logique pure, sans DOM :
// testée par Vitest et utilisée pour l'armée du joueur comme pour l'armée ennemie d'essai.
import { ORDER_MARCHE, ORDER_TENIR, ORDRES_GROUPE, type OrderId } from '../data/combat.ts';
import { PREP, type Zone } from '../data/prep.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../data/units.ts';
import type { GroupOrder } from '../sim/setup.ts';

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
 * Ordre d'un groupe d'unités peintes : MARCHE ou TENIR, attente (s), et sa flèche :
 * `fleche` = [poignée x, y, pointe x, y] (monde), une courbe qui part du centre du groupe, passe par
 * la poignée et finit à la pointe. `trajet` (points de passage, monde) ne sert plus qu'aux anciens
 * trajets enregistrés (3 points au plus), suivis tels quels tant qu'on ne touche pas à leur flèche.
 */
export interface GroupDef {
  readonly ordre: OrderId;
  readonly attente: number;
  readonly trajet: readonly number[];
  readonly fleche?: readonly number[] | undefined;
}

/** Ordre d'un groupe dans un motif : trajet et flèche en cases, relatifs au coin du motif. */
export interface PatternGroup {
  readonly ordre: OrderId;
  readonly attente: number;
  readonly trajet: readonly number[];
  readonly fleche?: readonly number[];
}

// ---------------------------------------------------------------- flèche (courbe à une poignée)

/**
 * Point de la flèche au paramètre t (0 = départ, 1 = pointe) : courbe de Bézier quadratique qui passe
 * par la poignée (mx, my) à t = 0,5 (point de contrôle = 2 × poignée − milieu de la corde).
 */
export function arrowAt(sx: number, sy: number, fl: readonly number[], t: number, out: number[] | Float64Array): void {
  const mx = fl[0]!;
  const my = fl[1]!;
  const ex = fl[2]!;
  const ey = fl[3]!;
  const qx = 2 * mx - (sx + ex) / 2;
  const qy = 2 * my - (sy + ey) / 2;
  const u = 1 - t;
  out[0] = u * u * sx + 2 * u * t * qx + t * t * ex;
  out[1] = u * u * sy + 2 * u * t * qy + t * t * ey;
}

/** Écart entre la poignée et le milieu de la corde (0 = flèche droite). */
export function arrowBend(sx: number, sy: number, fl: readonly number[]): number {
  return Math.hypot(fl[0]! - (sx + fl[2]!) / 2, fl[1]! - (sy + fl[3]!) / 2);
}

/**
 * Points de passage donnés à la simulation pour une flèche partant de (sx, sy) : la pointe seule si
 * elle est droite, sinon la courbe échantillonnée régulièrement (au plus ORDRES_GROUPE.pointsMax,
 * plus il y a de courbure), sans le point de départ (le groupe part de sa place).
 */
export function arrowPoints(sx: number, sy: number, fl: readonly number[]): number[] {
  const bend = arrowBend(sx, sy, fl);
  const n = Math.min(ORDRES_GROUPE.pointsMax, 1 + Math.ceil(bend / ORDRES_GROUPE.courbureParPoint));
  const out: number[] = [];
  const pt = [0, 0];
  for (let i = 1; i <= n; i++) {
    arrowAt(sx, sy, fl, i / n, pt);
    out.push(pt[0]!, pt[1]!);
  }
  return out;
}

/**
 * Flèche équivalente à un ancien trajet (points de passage) : pointe = dernier point, poignée = point
 * à mi-longueur du trajet depuis (sx, sy).
 */
export function arrowFromTrajet(sx: number, sy: number, trajet: readonly number[]): number[] {
  const n = Math.floor(trajet.length / 2);
  if (n === 0) return [];
  const xs = [sx];
  const ys = [sy];
  for (let i = 0; i < n; i++) {
    xs.push(trajet[2 * i]!);
    ys.push(trajet[2 * i + 1]!);
  }
  let total = 0;
  for (let i = 1; i < xs.length; i++) total += Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!);
  let half = total / 2;
  let mx = (sx + xs[n]!) / 2;
  let my = (sy + ys[n]!) / 2;
  for (let i = 1; i < xs.length; i++) {
    const d = Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!);
    if (d >= half && d > 0) {
      const t = half / d;
      mx = xs[i - 1]! + (xs[i]! - xs[i - 1]!) * t;
      my = ys[i - 1]! + (ys[i]! - ys[i - 1]!) * t;
      break;
    }
    half -= d;
  }
  return [mx, my, xs[n]!, ys[n]!];
}

/** Flèche valide : 4 nombres finis. */
function validArrow(fl: readonly number[] | undefined): fl is readonly number[] {
  return Array.isArray(fl) && fl.length === 4 && fl.every((v) => Number.isFinite(v));
}

/** Plan d'un coup (pinceau, collage, formation) : cases acceptées et refusées, dans l'ordre. */
export interface PlacePlan {
  /** Triplets (forme, colonne, rangée) qui seront posés. */
  readonly ok: number[];
  /** Triplets refusés (hors zone, case prise ou plus de réserve) : aperçu gris. */
  readonly bad: number[];
}

/** Côté (en emplacements) d'un bloc à peu près carré de n unités. */
export function blockSide(n: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(Math.max(1, n)) - 1e-9));
}

/**
 * Motif copié ou enregistré : triplets (forme, dc, dr) relatifs au coin du motif,
 * avec l'index (dans les triplets) du Roi éventuel. Les ordres par groupe sont facultatifs
 * (les motifs enregistrés avant leur ajout restent lisibles) : `groupes`, et pour chaque unité
 * l'index de son groupe dans `groupeCases` (-1 = ordre de l'armée).
 */
export interface Pattern {
  readonly cells: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly king: number;
  readonly groupes?: readonly PatternGroup[];
  readonly groupeCases?: readonly number[];
}

/** État complet d'une formation (annulation). */
export interface FormationState {
  readonly king: number;
  /** Quadruplets (forme, colonne, rangée, groupe). */
  readonly units: readonly number[];
  readonly groups: readonly (GroupDef | null)[];
}

/**
 * Réduit un tracé à main levée (x, y, x, y… en monde) à au plus `maxPts` points de passage :
 * le point d'arrivée, précédé des points qui s'écartent le plus de la corde (plus de `tol`).
 * Le point de départ du tracé n'est pas gardé : le groupe part de sa place.
 */
export function simplifyTrace(pts: readonly number[], maxPts: number = ORDRES_GROUPE.pointsMax, tol = 0): number[] {
  const n = Math.floor(pts.length / 2);
  if (n === 0 || maxPts <= 0) return [];
  const last = n - 1;
  const keep = [0, last];
  // Ajoute à chaque fois le point le plus éloigné de son segment, tant qu'il reste de la place.
  while (keep.length - 1 < maxPts) {
    let best = -1;
    let bestD = tol;
    for (let s = 0; s + 1 < keep.length; s++) {
      const a = keep[s]!;
      const b = keep[s + 1]!;
      const ax = pts[2 * a]!;
      const ay = pts[2 * a + 1]!;
      const dx = pts[2 * b]! - ax;
      const dy = pts[2 * b + 1]! - ay;
      const len2 = dx * dx + dy * dy;
      for (let i = a + 1; i < b; i++) {
        const px = pts[2 * i]! - ax;
        const py = pts[2 * i + 1]! - ay;
        const t = len2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
        const d = Math.hypot(px - t * dx, py - t * dy);
        if (d > bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    if (best < 0) break;
    keep.push(best);
    keep.sort((x, y) => x - y);
  }
  const out: number[] = [];
  for (let s = 1; s < keep.length; s++) out.push(pts[2 * keep[s]!]!, pts[2 * keep[s]! + 1]!);
  return out;
}

/** Ramène une durée d'attente dans les bornes (0 = aucune attente). */
export function clampWait(s: number): number {
  if (!(s > 0)) return 0;
  return Math.min(ORDRES_GROUPE.attenteMax, Math.max(ORDRES_GROUPE.attenteMin, Math.round(s)));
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
  /** Ordres par groupe (index compactés) et groupe de chaque triplet (-1 = ordre de l'armée). */
  readonly groups: GroupOrder[];
  readonly unitGroups: number[];
  /** Groupe de la préparation (index de `Formation.groups`) de chaque groupe compacté. */
  readonly groupIds: number[];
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
  /** Groupe de chaque unité (-1 = ordre de l'armée). */
  readonly grp: number[] = [];
  /** Ordres par groupe (index = numéro du groupe - 1) ; un groupe sans unité est libre. */
  readonly groups: (GroupDef | null)[] = new Array<GroupDef | null>(ORDRES_GROUPE.groupesMax).fill(null);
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
  private placeRaw(kind: number, c: number, r: number, g = -1): number {
    if (!this.canPlace(kind, c, r)) return -1;
    const id = this.kinds.length;
    this.kinds.push(kind);
    this.col.push(c);
    this.row.push(r);
    this.grp.push(g);
    this.fill(id, id + 1);
    this.placed[kind]!++;
    this.version++;
    return id;
  }

  /** Pose une unité si la case est libre et s'il en reste en réserve. Renvoie l'index ou -1. */
  place(kind: number, c: number, r: number, g = -1): number {
    if (this.remaining(kind) <= 0) return -1;
    return this.placeRaw(kind, c, r, g);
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
      this.grp[id] = this.grp[last]!;
      this.fill(id, id + 1);
      if (this.king === last) this.king = id;
    }
    this.kinds.pop();
    this.col.pop();
    this.row.pop();
    this.grp.pop();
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
   * Emplacements d'un coup de pinceau de `n` unités centré sur (x, y) : bloc à peu près carré de
   * `blockSide(n)` emplacements de côté (une grosse forme = un emplacement de sa taille), aligné sur
   * une grille de sa taille pour que les coups successifs s'emboîtent ; les `n` plus proches du centre.
   * Renvoie des paires (colonne, rangée), les plus proches du centre d'abord. Peut sortir de la zone.
   */
  brushSlots(kind: number, x: number, y: number, n: number): number[] {
    const f = this.fp[kind]!;
    const side = blockSide(n);
    const depth = Math.ceil(n / side);
    const cc = (x - this.zone.minX) / this.cell / f;
    const cr = (y - this.zone.minY) / this.cell / f;
    const c0 = Math.round(cc - depth / 2);
    const r0 = Math.round(cr - side / 2);
    const slots: number[] = [];
    const dist: number[] = [];
    for (let i = 0; i < depth; i++) {
      for (let j = 0; j < side; j++) {
        slots.push((c0 + i) * f, (r0 + j) * f);
        const dx = c0 + i + 0.5 - cc;
        const dy = r0 + j + 0.5 - cr;
        dist.push(dx * dx + dy * dy);
      }
    }
    const order = dist.map((_, i) => i).sort((a, b) => dist[a]! - dist[b]! || a - b);
    const out: number[] = [];
    for (let k = 0; k < Math.min(n, order.length); k++) out.push(slots[2 * order[k]!]!, slots[2 * order[k]! + 1]!);
    return out;
  }

  /**
   * Plan d'un coup de pinceau de `n` unités (aperçu et pose) : emplacements libres dans la zone, tant
   * qu'il reste des unités en réserve (les plus proches du centre d'abord) ; le reste est refusé.
   */
  brushPlan(kind: number, x: number, y: number, n: number): PlacePlan {
    const ok: number[] = [];
    const bad: number[] = [];
    let stock = this.remaining(kind);
    const slots = this.brushSlots(kind, x, y, n);
    for (let i = 0; i + 1 < slots.length; i += 2) {
      const c = slots[i]!;
      const r = slots[i + 1]!;
      if (stock > 0 && this.canPlace(kind, c, r)) {
        ok.push(kind, c, r);
        stock--;
      } else {
        bad.push(kind, c, r);
      }
    }
    return { ok, bad };
  }

  /** Applique un plan (pinceau, collage) : pose les unités acceptées. Renvoie le nombre posé. */
  private applyPlan(plan: PlacePlan, groups?: readonly number[]): number {
    let n = 0;
    for (let i = 0; i + 2 < plan.ok.length; i += 3) if (this.place(plan.ok[i]!, plan.ok[i + 1]!, plan.ok[i + 2]!, groups?.[i / 3] ?? -1) >= 0) n++;
    return n;
  }

  /** Un coup de pinceau de `n` unités centré sur (x, y) (exactement n si la place et la réserve le permettent). */
  stamp(kind: number, x: number, y: number, n: number): number {
    if (this.remaining(kind) <= 0) return 0;
    return this.applyPlan(this.brushPlan(kind, x, y, n));
  }

  /** Coups de pinceau de `n` unités le long d'un segment (glisser). */
  stampLine(kind: number, x0: number, y0: number, x1: number, y1: number, n: number): number {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(this.cell, blockSide(n) * this.fp[kind]! * this.cell * PREP.pasGlisse);
    const k = Math.max(1, Math.ceil(len / step));
    let placed = 0;
    for (let i = 1; i <= k; i++) {
      const t = i / k;
      placed += this.stamp(kind, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, n);
    }
    return placed;
  }

  /**
   * Unités qu'un coup de gomme de `n` unités retire en (x, y) : les `n` plus proches (distance au carré
   * qu'elles occupent, 0 sous le curseur), dans un rayon qui grandit avec √n et la taille des formes
   * présentes ; une grosse forme compte pour 1. Taille 1 : l'unité sous le curseur.
   */
  erasePlan(x: number, y: number, n: number): number[] {
    if (this.kinds.length === 0 || n <= 0) return [];
    let maxFp = 1;
    for (let k = 0; k < KIND_COUNT; k++) if (this.placed[k]! > 0) maxFp = Math.max(maxFp, this.fp[k]!);
    // Rayon : la demi-diagonale d'un bloc carré de n unités (un coup de pinceau de même taille est
    // entièrement à portée), puis les n plus proches.
    const radius = Math.max(0, 0.75 * Math.sqrt(n) - 0.5) * maxFp * this.cell;
    const ids: number[] = [];
    const dist: number[] = [];
    const px = x;
    const py = y;
    for (let id = 0; id < this.kinds.length; id++) {
      const f = this.fp[this.kinds[id]!]! * this.cell;
      const x0 = this.cellToWorldX(this.col[id]!);
      const y0 = this.cellToWorldY(this.row[id]!);
      const dx = px < x0 ? x0 - px : px > x0 + f ? px - x0 - f : 0;
      const dy = py < y0 ? y0 - py : py > y0 + f ? py - y0 - f : 0;
      const d = Math.hypot(dx, dy);
      if (d > radius) continue;
      ids.push(id);
      // Départage : centre le plus proche.
      dist.push(d * 1e3 + Math.hypot(px - x0 - f / 2, py - y0 - f / 2));
    }
    const order = ids.map((_, i) => i).sort((a, b) => dist[a]! - dist[b]! || ids[a]! - ids[b]!);
    return order.slice(0, n).map((i) => ids[i]!);
  }

  /** Un coup de gomme de `n` unités. Renvoie le nombre d'unités retirées. */
  eraseN(x: number, y: number, n: number): number {
    return this.deleteIds(this.erasePlan(x, y, n));
  }

  /** Coups de gomme de `n` unités le long d'un segment (glisser). */
  eraseNLine(x0: number, y0: number, x1: number, y1: number, n: number): number {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(this.cell * 0.5, blockSide(n) * this.cell * PREP.pasGlisse);
    const k = Math.max(1, Math.ceil(len / step));
    let removed = 0;
    for (let i = 1; i <= k; i++) {
      const t = i / k;
      removed += this.eraseN(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, n);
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

  /**
   * Pose ce qui reste en réserve dans les cases libres : les grosses formes d'abord (elles ont
   * besoin d'un carré libre), du front (+x) vers l'arrière, au plus près du centre. Les petites
   * comblent ensuite n'importe quelle case. Renvoie le nombre d'unités posées.
   */
  placeRemaining(): number {
    const kinds = Array.from({ length: KIND_COUNT }, (_, k) => k).sort((a, b) => this.fp[b]! - this.fp[a]! || a - b);
    const mid = Math.floor(this.rows / 2);
    let n = 0;
    for (const k of kinds) {
      const f = this.fp[k]!;
      let left = this.remaining(k);
      for (let c = this.cols - f; c >= 0 && left > 0; c--) {
        for (let j = 0; j < this.rows && left > 0; j++) {
          const r = mid + (j % 2 === 0 ? j / 2 : -(j + 1) / 2);
          if (r >= 0 && r + f <= this.rows && this.placeRaw(k, c, r) >= 0) {
            left--;
            n++;
          }
        }
      }
    }
    return n;
  }

  /**
   * « Tout placer » : pose toute la réserve. Si la place libre est trop morcelée pour les grosses
   * formes, toute l'armée est reposée en bloc (le Roi est rendu au Cercle le plus central).
   * Renvoie 'pose' (ajout seul), 'repose' (armée reposée) ou 'impossible' (trop d'unités pour la zone).
   */
  placeAll(): 'pose' | 'repose' | 'impossible' {
    this.placeRemaining();
    if (this.allPlaced()) return 'pose';
    const hadKing = this.king >= 0;
    this.clear();
    this.placeRemaining();
    if (hadKing) this.crownCentral();
    return this.allPlaced() ? 'repose' : 'impossible';
  }

  allPlaced(): boolean {
    for (let k = 0; k < KIND_COUNT; k++) if (this.remaining(k) > 0) return false;
    return true;
  }

  clear(): void {
    if (this.kinds.length === 0 && this.king < 0 && this.groups.every((g) => g === null)) return;
    this.occ.fill(0);
    this.kinds.length = 0;
    this.col.length = 0;
    this.row.length = 0;
    this.grp.length = 0;
    this.groups.fill(null);
    this.placed.fill(0);
    this.king = -1;
    this.version++;
  }

  // ---------------------------------------------------------------- ordres par groupe

  /** Nombre d'unités du groupe g. */
  groupSize(g: number): number {
    let n = 0;
    for (let i = 0; i < this.grp.length; i++) if (this.grp[i] === g) n++;
    return n;
  }

  /** Groupes qui ont au moins une unité (numéros 0…groupesMax-1). */
  activeGroups(): number[] {
    const used = new Uint8Array(this.groups.length);
    for (const g of this.grp) if (g >= 0) used[g] = 1;
    const out: number[] = [];
    for (let g = 0; g < used.length; g++) if (used[g] && this.groups[g]) out.push(g);
    return out;
  }

  /** Premier numéro de groupe libre (aucune unité), ou -1 si les groupesMax sont pris. */
  private freeGroup(): number {
    const used = new Uint8Array(this.groups.length);
    for (const g of this.grp) if (g >= 0) used[g] = 1;
    for (let g = 0; g < used.length; g++) if (!used[g]) return g;
    return -1;
  }

  /**
   * Groupe commun aux unités `ids` (-1 s'il n'y en a pas un seul), et vrai si elles en sont
   * toutes les unités (le groupe entier est choisi).
   */
  groupOf(ids: readonly number[]): { g: number; whole: boolean } {
    if (ids.length === 0) return { g: -1, whole: false };
    const g = this.grp[ids[0]!]!;
    for (const id of ids) if (this.grp[id] !== g) return { g: -1, whole: false };
    return { g, whole: g >= 0 && this.groupSize(g) === ids.length };
  }

  /**
   * Donne l'ordre `def` aux unités `ids`. Si elles forment exactement un groupe, il est modifié ;
   * sinon elles forment un nouveau groupe. Renvoie le numéro du groupe, ou -1 (plus de groupe libre).
   */
  setGroupOrder(ids: readonly number[], def: GroupDef): number {
    if (ids.length === 0) return -1;
    const cur = this.groupOf(ids);
    let g = cur.whole ? cur.g : -1;
    if (g < 0) {
      // Les unités choisies quittent leurs groupes : on cherche une place après ce départ.
      const saved = ids.map((id) => this.grp[id]!);
      for (const id of ids) this.grp[id] = -1;
      g = this.freeGroup();
      if (g < 0) {
        ids.forEach((id, n) => (this.grp[id] = saved[n]!));
        return -1;
      }
    }
    const pts = Math.min(ORDRES_GROUPE.pointsMax, Math.floor(def.trajet.length / 2)) * 2;
    const base = { ordre: def.ordre, attente: clampWait(def.attente), trajet: def.trajet.slice(0, pts) };
    this.groups[g] = validArrow(def.fleche) ? { ...base, trajet: [], fleche: def.fleche.slice() } : base;
    for (const id of ids) this.grp[id] = g;
    this.version++;
    return g;
  }

  /** Les unités `ids` reprennent l'ordre de l'armée. */
  clearGroupOrder(ids: readonly number[]): void {
    let changed = false;
    for (const id of ids) {
      if (this.grp[id]! >= 0) {
        this.grp[id] = -1;
        changed = true;
      }
    }
    if (changed) this.version++;
  }

  /** Toute l'armée reprend l'ordre de l'armée (aucun groupe). */
  clearAllGroups(): void {
    if (this.grp.every((g) => g < 0) && this.groups.every((g) => g === null)) return;
    this.grp.fill(-1);
    this.groups.fill(null);
    this.version++;
  }

  /**
   * Centres de tous les groupes en un passage : out[3g] = x, out[3g+1] = y, out[3g+2] = nombre d'unités.
   */
  groupCenters(out: Float64Array): void {
    out.fill(0);
    for (let i = 0; i < this.grp.length; i++) {
      const g = this.grp[i]!;
      if (g < 0) continue;
      out[3 * g] = out[3 * g]! + this.centerX(i);
      out[3 * g + 1] = out[3 * g + 1]! + this.centerY(i);
      out[3 * g + 2] = out[3 * g + 2]! + 1;
    }
    for (let g = 0; 3 * g + 2 < out.length; g++) {
      const n = out[3 * g + 2]!;
      if (n > 0) {
        out[3 * g] = out[3 * g]! / n;
        out[3 * g + 1] = out[3 * g + 1]! / n;
      }
    }
  }

  /** Centre (monde) des unités du groupe g, ou null s'il est vide. */
  groupCenter(g: number): [number, number] | null {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let i = 0; i < this.grp.length; i++) {
      if (this.grp[i] !== g) continue;
      sx += this.centerX(i);
      sy += this.centerY(i);
      n++;
    }
    return n > 0 ? [sx / n, sy / n] : null;
  }

  /**
   * Points de passage du groupe g pour la simulation (monde) : sa flèche échantillonnée depuis le
   * centre actuel du groupe, ou son ancien trajet tel quel.
   */
  pathOf(g: number): number[] {
    const def = this.groups[g];
    if (!def) return [];
    if (validArrow(def.fleche)) {
      const c = this.groupCenter(g);
      return c ? arrowPoints(c[0], c[1], def.fleche) : [];
    }
    return def.trajet.slice();
  }

  /** État complet (annulation). */
  serialize(): FormationState {
    const units: number[] = [];
    for (let i = 0; i < this.kinds.length; i++) units.push(this.kinds[i]!, this.col[i]!, this.row[i]!, this.grp[i]!);
    return { king: this.king, units, groups: this.groups.slice() };
  }

  /** Restaure un état produit par serialize() (annulation). */
  restore(data: FormationState): void {
    this.occ.fill(0);
    this.kinds.length = 0;
    this.col.length = 0;
    this.row.length = 0;
    this.grp.length = 0;
    this.placed.fill(0);
    this.king = -1;
    const u = data.units;
    for (let i = 0; i + 3 < u.length; i += 4) this.placeRaw(u[i]!, u[i + 1]!, u[i + 2]!, u[i + 3]!);
    for (let g = 0; g < this.groups.length; g++) this.groups[g] = data.groups[g] ?? null;
    const k = data.king;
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
    return this.copyIds(this.idsInRect(rect), rect);
  }

  /** Unités du groupe g. */
  groupIds(g: number): number[] {
    const ids: number[] = [];
    if (g < 0) return ids;
    for (let i = 0; i < this.grp.length; i++) if (this.grp[i] === g) ids.push(i);
    return ids;
  }

  /** Rectangle de cases qui contient entièrement les unités `ids` (null si vide). */
  boundsOf(ids: readonly number[]): CellRect | null {
    if (ids.length === 0) return null;
    let c0 = Infinity;
    let r0 = Infinity;
    let c1 = -Infinity;
    let r1 = -Infinity;
    for (const id of ids) {
      const f = this.fp[this.kinds[id]!]!;
      c0 = Math.min(c0, this.col[id]!);
      r0 = Math.min(r0, this.row[id]!);
      c1 = Math.max(c1, this.col[id]! + f);
      r1 = Math.max(r1, this.row[id]! + f);
    }
    return { c0, r0, c1, r1 };
  }

  /** Motif des unités `ids`, relatif au coin de `rect` (par défaut le rectangle qui les contient). */
  copyIds(ids: readonly number[], rect: CellRect | null = this.boundsOf(ids)): Pattern | null {
    if (ids.length === 0 || !rect) return null;
    const cells: number[] = [];
    const groupeCases: number[] = [];
    const groupes: PatternGroup[] = [];
    const local = new Map<number, number>();
    const toCol = (x: number): number => (x - this.zone.minX) / this.cell - rect.c0;
    const toRow = (y: number): number => (y - this.zone.minY) / this.cell - rect.r0;
    let king = -1;
    for (const id of ids) {
      if (id === this.king) king = cells.length / 3;
      cells.push(this.kinds[id]!, this.col[id]! - rect.c0, this.row[id]! - rect.r0);
      const g = this.grp[id]!;
      const def = g >= 0 ? this.groups[g] : null;
      if (!def) {
        groupeCases.push(-1);
        continue;
      }
      let lg = local.get(g);
      if (lg === undefined) {
        lg = groupes.length;
        local.set(g, lg);
        // Trajet et flèche en cases, relatifs au coin du rectangle (ils suivent le motif collé ailleurs).
        const trajet: number[] = [];
        for (let i = 0; i + 1 < def.trajet.length; i += 2) trajet.push(toCol(def.trajet[i]!), toRow(def.trajet[i + 1]!));
        const fl = def.fleche;
        groupes.push(
          validArrow(fl)
            ? { ordre: def.ordre, attente: def.attente, trajet, fleche: [toCol(fl[0]!), toRow(fl[1]!), toCol(fl[2]!), toRow(fl[3]!)] }
            : { ordre: def.ordre, attente: def.attente, trajet },
        );
      }
      groupeCases.push(lg);
    }
    const base = { cells, width: rect.c1 - rect.c0, height: rect.r1 - rect.r0, king };
    return groupes.length > 0 ? { ...base, groupes, groupeCases } : base;
  }

  /** Motif de toute la formation, relatif au coin de la zone (formations enregistrées). */
  toPattern(): Pattern {
    return this.copy({ c0: 0, r0: 0, c1: this.cols, r1: this.rows }) ?? { cells: [], width: this.cols, height: this.rows, king: -1 };
  }

  /**
   * Plan d'un collage (aperçu et pose) : unités du motif posées avec son coin en (c, r), tant que la
   * case est libre et dans la zone et qu'il reste des unités en réserve. `replace` : la formation
   * actuelle sera d'abord vidée (chargement d'une formation) ; seules comptent la zone et les unités
   * possédées. `ok` et `bad` gardent l'index de chaque unité du motif dans `idx`.
   */
  pastePlan(p: Pattern, c: number, r: number, replace = false): PlacePlan & { readonly idx: number[] } {
    const ok: number[] = [];
    const bad: number[] = [];
    const idx: number[] = [];
    const stock = new Int32Array(KIND_COUNT);
    for (let k = 0; k < KIND_COUNT; k++) stock[k] = Math.max(0, Math.min(2 ** 30, replace ? this.owned[k]! : this.remaining(k)));
    // Cases déjà prises par le motif lui-même (un motif valide ne se chevauche pas, mais on reste exact).
    const taken = new Set<number>();
    for (let i = 0; i + 2 < p.cells.length; i += 3) {
      const k = p.cells[i]!;
      const cc = c + p.cells[i + 1]!;
      const rr = r + p.cells[i + 2]!;
      const f = this.fp[k] ?? 1;
      let free = k >= 0 && k < KIND_COUNT && stock[k]! > 0 && cc >= 0 && rr >= 0 && cc + f <= this.cols && rr + f <= this.rows;
      for (let y = rr; free && y < rr + f; y++) {
        for (let x = cc; x < cc + f; x++) {
          if (taken.has(y * this.cols + x) || (!replace && this.occ[y * this.cols + x] !== 0)) {
            free = false;
            break;
          }
        }
      }
      if (free) {
        for (let y = rr; y < rr + f; y++) for (let x = cc; x < cc + f; x++) taken.add(y * this.cols + x);
        stock[k]!--;
        ok.push(k, cc, rr);
        idx.push(i / 3);
      } else {
        bad.push(k, cc, rr);
      }
    }
    return { ok, bad, idx };
  }

  /**
   * Colle un motif avec son coin en (c, r), dans la limite de la réserve et des cases libres
   * (exactement le plan `pastePlan`). Le Roi du motif n'est repris que si `withKing`.
   */
  paste(p: Pattern, c: number, r: number, withKing = false): PasteResult {
    // Chaque groupe du motif devient un nouveau groupe (s'il en reste de libres), trajet décalé.
    const map: number[] = [];
    const pg = p.groupes ?? [];
    const used = new Uint8Array(this.groups.length);
    for (const g of this.grp) if (g >= 0) used[g] = 1;
    const toX = (v: number): number => this.zone.minX + (c + v) * this.cell;
    const toY = (v: number): number => this.zone.minY + (r + v) * this.cell;
    for (const def of pg) {
      let g = -1;
      for (let s = 0; s < used.length; s++) {
        if (!used[s]) {
          g = s;
          used[s] = 1;
          break;
        }
      }
      map.push(g);
      if (g < 0) continue;
      const trajet: number[] = [];
      const n = Math.min(ORDRES_GROUPE.pointsMax, Math.floor(def.trajet.length / 2));
      for (let i = 0; i < n; i++) trajet.push(toX(def.trajet[2 * i]!), toY(def.trajet[2 * i + 1]!));
      const base = { ordre: def.ordre === 'tenir' ? ('tenir' as const) : ('marche' as const), attente: clampWait(def.attente), trajet };
      const fl = def.fleche;
      this.groups[g] = validArrow(fl) ? { ...base, trajet: [], fleche: [toX(fl[0]!), toY(fl[1]!), toX(fl[2]!), toY(fl[3]!)] } : base;
    }
    const plan = this.pastePlan(p, c, r);
    let placed = 0;
    for (let n = 0; n < plan.idx.length; n++) {
      const i = plan.idx[n]!;
      const lg = p.groupeCases?.[i] ?? -1;
      const g = lg >= 0 && lg < map.length ? map[lg]! : -1;
      const id = this.place(plan.ok[3 * n]!, plan.ok[3 * n + 1]!, plan.ok[3 * n + 2]!, g);
      if (id >= 0) {
        placed++;
        if (withKing && p.king === i && UNITS[p.cells[3 * i]!]!.peutEtreRoi) this.king = id;
      }
    }
    return { placed, skipped: p.cells.length / 3 - placed };
  }

  /** Remplace la formation par un motif enregistré (relatif au coin de la zone). */
  load(p: Pattern): PasteResult {
    this.clear();
    return this.paste(p, 0, 0, true);
  }

  /**
   * Charge un motif enregistré sur une zone d'une autre taille (niveau au champ différent) :
   * son bord avant (côté ennemi, +x) est aligné sur celui de la zone et il est centré en y.
   * Sur une zone de même taille, revient à `load`.
   */
  loadAligned(p: Pattern): PasteResult {
    this.clear();
    return this.paste(p, this.cols - p.width, Math.round((this.rows - p.height) / 2), true);
  }

  /** Supprime les unités du rectangle. Renvoie le nombre d'unités retirées. */
  deleteRect(rect: CellRect): number {
    return this.deleteIds(this.idsInRect(rect));
  }

  /** Supprime les unités `ids`. Renvoie le nombre d'unités retirées. */
  deleteIds(ids: readonly number[]): number {
    // Du plus grand index au plus petit : `remove` déplace la dernière unité à la place retirée.
    const sorted = [...new Set(ids)].filter((id) => id >= 0 && id < this.kinds.length).sort((a, b) => b - a);
    for (const id of sorted) this.remove(id);
    return sorted.length;
  }

  /**
   * Plan d'un déplacement de (dc, dr) cases (aperçu) : triplets acceptés et refusés à l'arrivée,
   * comme `moveIds` (les unités déplacées libèrent leurs propres cases).
   */
  movePlan(ids: readonly number[], dc: number, dr: number): PlacePlan {
    const moving = new Set(ids);
    const ok: number[] = [];
    const bad: number[] = [];
    const taken = new Set<number>();
    for (const id of ids) {
      const k = this.kinds[id]!;
      const f = this.fp[k]!;
      const c = this.col[id]! + dc;
      const r = this.row[id]! + dr;
      let free = c >= 0 && r >= 0 && c + f <= this.cols && r + f <= this.rows;
      for (let y = r; free && y < r + f; y++) {
        for (let x = c; x < c + f; x++) {
          const o = this.occ[y * this.cols + x]!;
          if (taken.has(y * this.cols + x) || (o !== 0 && !moving.has(o - 1))) {
            free = false;
            break;
          }
        }
      }
      if (free) for (let y = r; y < r + f; y++) for (let x = c; x < c + f; x++) taken.add(y * this.cols + x);
      (free ? ok : bad).push(k, c, r);
    }
    return { ok, bad };
  }

  /**
   * Déplace les unités du rectangle de (dc, dr) cases. Une unité qui ne trouve pas de place à
   * l'arrivée reste à son ancienne position ; si celle-ci a été prise, elle retourne en réserve.
   */
  move(rect: CellRect, dc: number, dr: number): { moved: number; kept: number; dropped: number } {
    return this.moveIds(this.idsInRect(rect), dc, dr);
  }

  /** Déplace les unités `ids` de (dc, dr) cases (voir `move`). */
  moveIds(ids: readonly number[], dc: number, dr: number): { moved: number; kept: number; dropped: number } {
    if (ids.length === 0 || (dc === 0 && dr === 0)) return { moved: 0, kept: ids.length, dropped: 0 };
    const items: { kind: number; c: number; r: number; g: number; king: boolean }[] = [];
    for (const id of ids) items.push({ kind: this.kinds[id]!, c: this.col[id]!, r: this.row[id]!, g: this.grp[id]!, king: id === this.king });
    // Un groupe déplacé en entier emporte son trajet.
    const moving = new Int32Array(this.groups.length);
    for (const it of items) if (it.g >= 0) moving[it.g]!++;
    for (let g = 0; g < this.groups.length; g++) {
      const def = this.groups[g];
      if (!def || moving[g] === 0 || moving[g] !== this.groupSize(g)) continue;
      const t = def.trajet.slice();
      for (let i = 0; i + 1 < t.length; i += 2) {
        t[i] = t[i]! + dc * this.cell;
        t[i + 1] = t[i + 1]! + dr * this.cell;
      }
      const fl = def.fleche;
      this.groups[g] = validArrow(fl)
        ? { ...def, trajet: t, fleche: [fl[0]! + dc * this.cell, fl[1]! + dr * this.cell, fl[2]! + dc * this.cell, fl[3]! + dr * this.cell] }
        : { ...def, trajet: t };
    }
    this.deleteIds(ids);
    const failed: typeof items = [];
    let moved = 0;
    for (const it of items) {
      const id = this.placeRaw(it.kind, it.c + dc, it.r + dr, it.g);
      if (id < 0) failed.push(it);
      else {
        moved++;
        if (it.king) this.king = id;
      }
    }
    let kept = 0;
    for (const it of failed) {
      const id = this.placeRaw(it.kind, it.c, it.r, it.g);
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
    const unitGroups: number[] = [];
    const groups: GroupOrder[] = [];
    const groupIds: number[] = [];
    const local = new Int32Array(this.groups.length).fill(-1);
    for (let i = 0; i < this.kinds.length; i++) {
      placements.push(this.kinds[i]!, this.centerX(i), this.centerY(i));
      const g = this.grp[i]!;
      const def = g >= 0 ? this.groups[g] : null;
      if (!def) {
        unitGroups.push(-1);
        continue;
      }
      if (local[g]! < 0) {
        local[g] = groups.length;
        groupIds.push(g);
        groups.push({ order: def.ordre === 'tenir' ? ORDER_TENIR : ORDER_MARCHE, wait: def.attente, path: this.pathOf(g) });
      }
      unitGroups.push(local[g]!);
    }
    return { placements, king: this.king, groups, unitGroups, groupIds };
  }
}

/** Pile d'annulation : un état par coup de pinceau (appui -> relâchement) ou par action. */
export class History {
  private readonly stack: FormationState[] = [];
  private pending: { state: FormationState; version: number } | null = null;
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
