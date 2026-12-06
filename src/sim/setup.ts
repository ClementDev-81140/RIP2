import { DEMO_COMPOSITION, DEMO_RANKS, FIELD, SIM, type DuelArmy } from '../data/battle.ts';
import { COMBAT, ORDER_MARCHE, ORDER_TENIR, ORDRES_GROUPE } from '../data/combat.ts';
import { TEAM_ENEMY, TEAM_PLAYER } from '../data/colors.ts';
import { COMMANDEMENT } from '../data/commandement.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../data/units.ts';
import type { TeamMods } from './mods.ts';
import type { Rng } from './rng.ts';
import type { WallLayout } from './walls.ts';
import { NO_PATH, type World } from './world.ts';

/** Ordre d'un groupe d'unités peintes (outil Sélection). */
export interface GroupOrder {
  /** ORDER_MARCHE ou ORDER_TENIR. */
  readonly order: number;
  /** Attente avant de marcher (s), 0 = aucune. */
  readonly wait: number;
  /** Trajet : points de passage (x0, y0, x1, y1…), au plus ORDRES_GROUPE.pointsMax ; vide = aucun. */
  readonly path: readonly number[];
}

/** Une armée à placer : nombre d'unités par forme (index = type), ordre, Roi. */
export interface ArmySetup {
  readonly counts: readonly number[];
  /** ORDER_MARCHE ou ORDER_TENIR. */
  readonly order: number;
  readonly king: boolean;
  /**
   * Positions peintes (écran de préparation) : triplets (forme, x, y) en unités de monde.
   * Si présentes, elles remplacent le placement automatique en rangs ; `counts` doit leur correspondre.
   */
  readonly placements?: readonly number[];
  /** Index (dans les triplets) du Cercle couronné, -1 sans Roi. Sans valeur : Cercle central si `king`. */
  readonly kingIndex?: number;
  /** Réserve (compétence Réserves) : unités par forme, déployables pendant les premières secondes. */
  readonly reserve?: readonly number[];
  /** Zone où la réserve peut être déployée. */
  readonly reserveZone?: FieldRect;
  /** Ordres par groupe (au plus ORDRES_GROUPE.groupesMax). */
  readonly groups?: readonly GroupOrder[];
  /** Groupe de chaque unité peinte (même ordre que les triplets), -1 = ordre de l'armée. */
  readonly unitGroups?: readonly number[];
}

/** Rectangle du champ de bataille. */
export interface FieldRect {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** Une vague de renforts : unités (triplets forme, x, y) qui entrent sur le champ à l'instant `time`. */
export interface WaveSetup {
  /** Instant d'arrivée (s de bataille). */
  readonly time: number;
  readonly team: number;
  /** ORDER_MARCHE ou ORDER_TENIR. */
  readonly order: number;
  readonly placements: readonly number[];
}

/** Description complète d'une bataille (objet simple, transmissible au worker). */
export interface BattleSetup {
  readonly seed: number;
  readonly armies: readonly [ArmySetup, ArmySetup];
  /** Durée maximale en secondes avant égalité (0 = illimitée). */
  readonly maxTime: number;
  /** Écart entre les deux fronts au départ (défaut : FIELD.ecartInitial). */
  readonly gap?: number;
  /** Champ imposé (écran de préparation) ; sinon calculé d'après les armées. */
  readonly field?: FieldRect;
  /** Modificateurs de l'arbre de compétences par armée (absent = aucun). */
  readonly mods?: readonly [TeamMods | null, TeamMods | null];
  /** Terrain : murs et portes (villes), bâtiments, rochers, rivières, ponts. */
  readonly walls?: WallLayout;
  /** Vagues de renforts, par instant croissant. */
  readonly waves?: readonly WaveSetup[];
  /** Objectif « tenir » : à maxTime, le joueur gagne s'il lui reste des unités. */
  readonly survive?: boolean;
  /**
   * Mode Commandement : ressource de bataille, ordres en temps réel et pouvoirs pour l'armée magenta
   * (SimEngine.command). Sans ce drapeau, les commandes sont refusées.
   */
  readonly commandement?: boolean;
}

/** Armée décrite par des positions peintes : les effectifs par forme sont recalculés. */
export function armyFromPlacements(placements: readonly number[], order: number, kingIndex: number): ArmySetup {
  const counts = new Array<number>(KIND_COUNT).fill(0);
  for (let i = 0; i + 2 < placements.length; i += 3) {
    const k = placements[i]!;
    if (!Number.isInteger(k) || k < 0 || k >= KIND_COUNT) throw new Error(`Forme invalide : ${k}`);
    counts[k]!++;
  }
  return { counts, order, king: kingIndex >= 0, placements, kingIndex };
}

export function setupUnitCount(s: BattleSetup): number {
  let n = 0;
  for (const a of s.armies) for (const c of a.counts) n += c;
  return n;
}

/** Unités apportées par les vagues. */
export function waveUnitCount(s: BattleSetup): number {
  let n = 0;
  for (const v of s.waves ?? []) n += Math.floor(v.placements.length / 3);
  return n;
}

/**
 * Capacité du monde pour cette bataille : unités placées, réserves, et naissances possibles
 * (mitose : chaque Cercle d'origine peut se diviser une fois, soit une unité de plus au plus).
 */
export function setupCapacity(s: BattleSetup): number {
  let n = setupUnitCount(s) + waveUnitCount(s);
  const circle = kindIndex('cercle');
  s.armies.forEach((a, t) => {
    let reserve = 0;
    for (const c of a.reserve ?? []) reserve += c;
    n += reserve;
    if ((s.mods?.[t]?.mitose ?? 0) > 0) n += (a.counts[circle] ?? 0) + (a.reserve?.[circle] ?? 0);
  });
  return Math.max(1, n);
}

/** Place en plus pour les projectiles : la pluie de flèches du mode Commandement (deux en vol à la fois). */
export function setupExtraProjectiles(s: BattleSetup): number {
  return s.commandement ? 2 * COMMANDEMENT.pouvoirs.pluie.fleches : 0;
}

export function armyValue(a: ArmySetup): number {
  let v = 0;
  for (let k = 0; k < KIND_COUNT; k++) v += (a.counts[k] ?? 0) * UNITS[k]!.or;
  return v;
}

/** Répartit `total` soldats selon DEMO_COMPOSITION ; le reste des arrondis va aux Cercles. */
export function demoComposition(total: number): number[] {
  const counts = new Array<number>(KIND_COUNT).fill(0);
  let used = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const c = Math.floor(total * DEMO_COMPOSITION[UNITS[k]!.id]);
    counts[k] = c;
    used += c;
  }
  counts[kindIndex('cercle')]! += total - used;
  return counts;
}

/** Bataille de démonstration / banc d'essai : deux armées symétriques, MARCHE contre MARCHE. */
export function demoSetup(total: number, seed: number, gap: number = FIELD.ecartInitial): BattleSetup {
  const a = Math.ceil(total / 2);
  return {
    gap,
    seed,
    armies: [
      { counts: demoComposition(a), order: ORDER_MARCHE, king: false },
      { counts: demoComposition(total - a), order: ORDER_MARCHE, king: false },
    ],
    maxTime: 0,
  };
}

export function countsFrom(units: Readonly<Partial<Record<ShapeId, number>>>): number[] {
  const counts = new Array<number>(KIND_COUNT).fill(0);
  for (let k = 0; k < KIND_COUNT; k++) counts[k] = Math.max(0, Math.floor(units[UNITS[k]!.id] ?? 0));
  return counts;
}

/** Duel de test à partir de deux armées décrites par forme. */
export function duelSetup(a: DuelArmy, b: DuelArmy, seed: number, maxTime: number = COMBAT.dureeMaxDuel): BattleSetup {
  const army = (d: DuelArmy): ArmySetup => ({
    counts: countsFrom(d.units),
    order: d.ordre === 'tenir' ? ORDER_TENIR : ORDER_MARCHE,
    king: d.roi,
  });
  return { seed, armies: [army(a), army(b)], maxTime };
}

/**
 * Place une armée en rangs (du front vers l'arrière selon DEMO_RANKS).
 * `side` = +1 pour l'armée de gauche (face à +x), -1 pour celle de droite.
 */
function placeArmy(
  world: World,
  rng: Rng,
  counts: readonly number[],
  team: number,
  side: number,
  gap: number,
): { depth: number; width: number } {
  let area = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const s = FIELD.espacement * UNITS[k]!.rayon;
    area += (counts[k] ?? 0) * s * s;
  }
  const width = Math.max(FIELD.largeurMinFormation, Math.sqrt(area * FIELD.rapportFormation));
  const front = gap / 2;
  let depth = 0;
  for (const id of DEMO_RANKS) {
    const k = kindIndex(id);
    const count = counts[k] ?? 0;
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
        world.add(k, team, -side * along + rng.range(-jitter, jitter), lateral + rng.range(-jitter, jitter));
      }
      placed += inRow;
    }
    depth += rows * s;
  }
  return { depth, width };
}

/** Place une armée à des positions peintes. Renvoie l'étendue occupée. */
function placePainted(world: World, placements: readonly number[], team: number): FieldRect {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 2 < placements.length; i += 3) {
    const x = placements[i + 1]!;
    const y = placements[i + 2]!;
    world.add(placements[i]!, team, x, y);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Ordres par groupe : ordre, fin d'attente (en ticks, arrondie au tick le plus proche) et trajet
 * (un par groupe, centré sur le groupe au départ) recopiés sur chaque unité du groupe.
 */
function applyGroups(world: World, army: ArmySetup, team: number, first: number): void {
  const groups = army.groups!.slice(0, ORDRES_GROUPE.groupesMax);
  const ug = army.unitGroups!;
  const n = Math.min(ug.length, world.count - first);
  const sx = new Float64Array(groups.length);
  const sy = new Float64Array(groups.length);
  const sn = new Int32Array(groups.length);
  for (let p = 0; p < n; p++) {
    const g = ug[p]!;
    if (!(g >= 0 && g < groups.length)) continue;
    sx[g]! += world.posX[first + p]!;
    sy[g]! += world.posY[first + p]!;
    sn[g]!++;
  }
  const pathOf = new Int32Array(groups.length);
  for (let g = 0; g < groups.length; g++) {
    const path = groups[g]!.path;
    pathOf[g] = sn[g]! > 0 && path.length >= 2 ? world.addPath(team, path, sx[g]! / sn[g]!, sy[g]! / sn[g]!) : NO_PATH;
  }
  for (let p = 0; p < n; p++) {
    const g = ug[p]!;
    if (!(g >= 0 && g < groups.length)) continue;
    const def = groups[g]!;
    const i = first + p;
    world.uOrder[i] = def.order === ORDER_TENIR ? ORDER_TENIR : ORDER_MARCHE;
    const wait = Math.min(ORDRES_GROUPE.attenteMax, Math.max(0, def.wait));
    world.waitUntil[i] = Math.round(wait * SIM.tickHz);
    world.pathId[i] = pathOf[g]!;
    world.pathStep[i] = 0;
    world.uGroup[i] = g;
  }
}

/** Couronne le Cercle le plus proche du centre de l'armée `team` (premier index en cas d'égalité). */
function crownCentralCircle(world: World, team: number): void {
  const circle = kindIndex('cercle');
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i < world.count; i++) {
    if (world.team[i] !== team) continue;
    sx += world.posX[i]!;
    sy += world.posY[i]!;
    n++;
  }
  if (n === 0) return;
  const cx = sx / n;
  const cy = sy / n;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < world.count; i++) {
    if (world.team[i] !== team || world.kind[i] !== circle) continue;
    const d = (world.posX[i]! - cx) ** 2 + (world.posY[i]! - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best >= 0) world.crown(best);
}

/** Crée la bataille décrite par `setup` dans `world` (vidé au préalable). */
export function spawnBattle(world: World, setup: BattleSetup, rng: Rng): void {
  world.clear();
  const gap = setup.gap ?? FIELD.ecartInitial;
  let depth = 0;
  let width = 0;
  let minX = 0;
  let minY = 0;
  let maxX = 0;
  let maxY = 0;
  const teams = [TEAM_PLAYER, TEAM_ENEMY] as const;
  for (let t = 0; t < 2; t++) {
    const mods = setup.mods?.[t];
    if (mods) world.applyMods(teams[t]!, mods);
  }
  for (let t = 0; t < 2; t++) {
    const army = setup.armies[t]!;
    const team = teams[t]!;
    const first = world.count;
    world.order[team] = army.order; // ordre par défaut de chaque unité ajoutée
    if (army.placements) {
      const e = placePainted(world, army.placements, team);
      if (world.count > first) {
        minX = Math.min(minX, e.minX);
        minY = Math.min(minY, e.minY);
        maxX = Math.max(maxX, e.maxX);
        maxY = Math.max(maxY, e.maxY);
      }
    } else {
      const d = placeArmy(world, rng, army.counts, team, t === 0 ? 1 : -1, gap);
      depth = Math.max(depth, d.depth);
      width = Math.max(width, d.width);
    }
    if (army.placements && army.groups && army.unitGroups) applyGroups(world, army, team, first);
    const ki = army.kingIndex;
    if (ki !== undefined) {
      if (ki >= 0 && first + ki < world.count) world.crown(first + ki);
    } else if (army.king) {
      crownCentralCircle(world, team);
    }
    world.applyCombinedArms(team);
  }
  // Attaques désynchronisées : premier coup après un délai aléatoire (à graine).
  for (let i = 0; i < world.count; i++) {
    world.cooldown[i] = rng.next() * UNITS[world.kind[i]!]!.intervalle;
  }
  world.maxTime = setup.maxTime;
  world.survive = setup.survive === true && setup.maxTime > 0;
  world.wavesPending = setup.waves?.length ?? 0;
  const halfX = Math.max(FIELD.largeurMin / 2, gap / 2 + depth + FIELD.marge);
  const halfY = Math.max(FIELD.hauteurMin / 2, width / 2 + FIELD.marge);
  const f = setup.field;
  if (f) {
    // Le champ imposé est agrandi si une unité peinte en sort (ne devrait pas arriver).
    world.setBounds(Math.min(f.minX, minX - 1), Math.min(f.minY, minY - 1), Math.max(f.maxX, maxX + 1), Math.max(f.maxY, maxY + 1));
  } else {
    world.setBounds(
      Math.min(-halfX, minX - FIELD.marge),
      Math.min(-halfY, minY - FIELD.marge),
      Math.max(halfX, maxX + FIELD.marge),
      Math.max(halfY, maxY + FIELD.marge),
    );
  }
}

/**
 * Place une réserve en bloc compact autour de (x, y), dans `zone` : rangs du front (vers l'ennemi,
 * +x pour le joueur) vers l'arrière, dans l'ordre DEMO_RANKS. Aucun aléatoire.
 */
export function placeReserve(world: World, counts: readonly number[], team: number, x: number, y: number, zone: FieldRect): number {
  let area = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const s = FIELD.espacement * UNITS[k]!.rayon;
    area += (counts[k] ?? 0) * s * s;
  }
  const width = Math.max(4, Math.sqrt(area));
  const forward = team === TEAM_PLAYER ? 1 : -1;
  // Nombre de rangs total pour centrer le bloc sur (x, y).
  let depthTotal = 0;
  for (const id of DEMO_RANKS) {
    const k = kindIndex(id);
    const c = counts[k] ?? 0;
    if (c <= 0) continue;
    const s = FIELD.espacement * UNITS[k]!.rayon;
    depthTotal += Math.ceil(c / Math.max(1, Math.floor(width / s))) * s;
  }
  let depth = 0;
  let added = 0;
  for (const id of DEMO_RANKS) {
    const k = kindIndex(id);
    const count = counts[k] ?? 0;
    if (count <= 0) continue;
    const r = UNITS[k]!.rayon;
    const s = FIELD.espacement * r;
    const perRow = Math.max(1, Math.floor(width / s));
    const rows = Math.ceil(count / perRow);
    let placed = 0;
    for (let row = 0; row < rows; row++) {
      const inRow = Math.min(perRow, count - placed);
      const along = depthTotal / 2 - depth - (row + 0.5) * s;
      for (let c = 0; c < inRow; c++) {
        if (world.count >= world.capacity) return added;
        const px = Math.min(zone.maxX - r, Math.max(zone.minX + r, x + forward * along));
        const py = Math.min(zone.maxY - r, Math.max(zone.minY + r, y + (c - (inRow - 1) / 2) * s));
        world.add(k, team, px, py);
        added++;
      }
      placed += inRow;
    }
    depth += rows * s;
  }
  return added;
}
