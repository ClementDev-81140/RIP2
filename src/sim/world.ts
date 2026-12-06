import { ORDER_MARCHE, ORDRES_GROUPE, ROI } from '../data/combat.ts';
import { TEAM_COUNT } from '../data/colors.ts';
import { KIND_COUNT, MOVEMENT, UNITS } from '../data/units.ts';
import { CIBLES_COMMANDEMENT } from '../data/commandement.ts';
import type { EventBuffer } from './events.ts';
import { MOD_EFFECT_KEYS, MOD_MULT_KEYS, type ModKey, type TeamMods } from './mods.ts';

const BASE_INTERVAL = Float32Array.from(UNITS, (u) => u.intervalle);
const BASE_RANGE = Float32Array.from(UNITS, (u) => u.portee);
const BASE_DAMAGE = Float32Array.from(UNITS, (u) => u.degats);
const BASE_ZONE = Float32Array.from(UNITS, (u) => u.rayonZone);
const BASE_HP = Float32Array.from(UNITS, (u) => u.pv);
const CIRCLE = UNITS.findIndex((u) => u.peutEtreRoi);

/**
 * Trajets : ordres par groupe des deux armées (ORDRES_GROUPE.groupesMax chacune), puis les trajets
 * réservés aux ordres en temps réel du mode Commandement (un par cible : armée, groupe, forme).
 */
export const MAX_PATHS = 2 * ORDRES_GROUPE.groupesMax + CIBLES_COMMANDEMENT;
export const PATH_POINTS = ORDRES_GROUPE.pointsMax;
/** pathId d'une unité sans trajet. */
export const NO_PATH = 255;
/** uGroup d'une unité hors de tout groupe. */
export const NO_GROUP = 255;

/** État de la bataille (en-tête des instantanés). */
export const PHASE_EN_COURS = 0;
export const PHASE_VICTOIRE_JOUEUR = 1;
export const PHASE_VICTOIRE_ENNEMI = 2;
export const PHASE_EGALITE = 3;

/**
 * État de toutes les unités, en structure de tableaux (SoA).
 * Tout est alloué une seule fois à la construction : aucun objet par soldat.
 * Les morts sont retirées par compactage stable (l'ordre relatif est conservé : déterminisme).
 */
export class World {
  readonly capacity: number;
  count = 0;
  tick = 0;

  // Position et vitesse.
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  readonly prevX: Float32Array;
  readonly prevY: Float32Array;
  // Identité et constantes recopiées depuis src/data à l'apparition.
  readonly kind: Uint8Array;
  readonly team: Uint8Array;
  readonly radius: Float32Array;
  readonly maxSpeed: Float32Array;
  readonly mass: Float32Array;
  // Combat.
  readonly hp: Float32Array;
  readonly cooldown: Float32Array;
  /** Index de la cible (-1 = aucune). Remappé au compactage. */
  readonly target: Int32Array;
  /** Point d'approche quand aucun ennemi n'est assez proche (groupe ennemi le plus proche). */
  readonly approachX: Float32Array;
  readonly approachY: Float32Array;
  readonly hasApproach: Uint8Array;
  /** Position peinte (TENIR). */
  readonly anchorX: Float32Array;
  readonly anchorY: Float32Array;
  /** Cavalerie : distance parcourue lancée, et charge prête. */
  readonly chargeDist: Float32Array;
  readonly charged: Uint8Array;
  /** 1 pour le Roi. */
  readonly king: Uint8Array;
  /** Multiplicateur de dégâts propre (Roi). */
  readonly dmgMult: Float32Array;
  /** Dégâts des flèches en vol qui la visent (répartition du tir des archers). */
  readonly incoming: Float32Array;
  /** 1 si l'unité tient sa position ce tick (masse augmentée face aux alliés). */
  readonly braced: Uint8Array;
  /** Impulsions de recul à ajouter à la vitesse en fin de tick. */
  readonly kickX: Float32Array;
  readonly kickY: Float32Array;
  /** Valeur en or comptée pour l'unité (0 pour un Cercle issu d'une mitose). */
  readonly worth: Float32Array;
  /** 1 si l'unité est née pendant la bataille (mitose). */
  readonly spawned: Uint8Array;
  /** Ralentissement : temps restant (s) et fraction de vitesse retirée. */
  readonly slowT: Float32Array;
  readonly slowF: Float32Array;
  /** Brûlure : temps restant (s) et dégâts par seconde. */
  readonly burnT: Float32Array;
  readonly burnDps: Float32Array;
  /** Multiplicateur des dégâts subis (mur de boucliers, bastion), recalculé périodiquement. */
  readonly guard: Float32Array;
  /** Projectiles encore bloqués (pavois). */
  readonly pavise: Uint8Array;
  /** Cadence accrue après une charge (baptême du sang) : temps restant (s). */
  readonly frenzyT: Float32Array;
  /** Coups de charge renforcés restants (lance). */
  readonly lanceLeft: Uint8Array;
  /** 1 si un mur coupe la ligne de vue vers la cible (navigation). */
  readonly blocked: Uint8Array;
  // Ordres par unité (ordres par groupe ; par défaut, l'ordre de l'armée).
  /** ORDER_MARCHE ou ORDER_TENIR. */
  readonly uOrder: Uint8Array;
  /** Attente : l'unité tient sa place tant que tick < waitUntil. */
  readonly waitUntil: Int32Array;
  /** Identifiant stable de l'unité (ordre d'arrivée), conservé au compactage (diagnostics, tests). */
  readonly uid: Int32Array;
  /** Trajet suivi (index dans path*), NO_PATH sans trajet ; point de passage en cours. */
  readonly pathId: Uint8Array;
  readonly pathStep: Uint8Array;
  /** 1 si un mur coupe la ligne droite vers le point de passage (recalculé périodiquement). */
  readonly pathBlocked: Uint8Array;
  /** Groupe de l'unité (ordres par groupe de la préparation), NO_GROUP sinon : cible des ordres en temps réel. */
  readonly uGroup: Uint8Array;
  /** Pouvoirs du mode Commandement : Ralliement (vitesse) et Rempart (dégâts subis) actifs tant que tick < fin. */
  readonly rallyUntil: Int32Array;
  readonly shieldUntil: Int32Array;
  // Tampons de travail.
  readonly pushX: Float32Array;
  readonly pushY: Float32Array;
  readonly remap: Int32Array;
  /** Colonnes recopiées au compactage (listes construites une fois). */
  private readonly f32Columns: readonly Float32Array[];
  private readonly u8Columns: readonly Uint8Array[];
  private readonly i32Columns: readonly Int32Array[];

  // Trajets : PATH_POINTS points (x, y) par trajet, centre du groupe au départ, équipe.
  readonly pathX = new Float32Array(MAX_PATHS * PATH_POINTS);
  readonly pathY = new Float32Array(MAX_PATHS * PATH_POINTS);
  readonly pathLen = new Uint8Array(MAX_PATHS);
  readonly pathCX = new Float32Array(MAX_PATHS);
  readonly pathCY = new Float32Array(MAX_PATHS);
  readonly pathTeam = new Uint8Array(MAX_PATHS);
  /** Premier champ de navigation (murs) du trajet : un par point de passage, attribués à la suite. */
  readonly pathFlow = new Uint16Array(MAX_PATHS);
  /** 1 pour un trajet d'ordre en temps réel (Commandement) : on s'arrête à l'arrivée. */
  readonly pathCmd = new Uint8Array(MAX_PATHS);
  pathCount = 0;
  /** Champs de navigation attribués aux points de passage. */
  flowSlots = 0;

  // Par équipe.
  readonly order = new Uint8Array(TEAM_COUNT);
  readonly kingIndex = new Int32Array(TEAM_COUNT).fill(-1);
  readonly alive = new Int32Array(TEAM_COUNT);
  /** Valeur en or des survivants. */
  readonly value = new Float64Array(TEAM_COUNT);
  /** Valeur en or au départ (réserve déployée comprise). */
  readonly startValue = new Float64Array(TEAM_COUNT);
  /** Pertes par équipe et par forme (unités d'origine seulement) : losses[team * KIND_COUNT + kind]. */
  readonly losses = new Int32Array(TEAM_COUNT * KIND_COUNT);

  // Statistiques par équipe et par forme ([team * KIND_COUNT + kind]), modificateurs compris.
  readonly tInterval = new Float32Array(TEAM_COUNT * KIND_COUNT);
  readonly tRange = new Float32Array(TEAM_COUNT * KIND_COUNT);
  readonly tDamage = new Float32Array(TEAM_COUNT * KIND_COUNT);
  readonly tZone = new Float32Array(TEAM_COUNT * KIND_COUNT);
  readonly tHp = new Float32Array(TEAM_COUNT * KIND_COUNT);
  /** Effets de l'arbre par équipe et par forme (voir MOD_EFFECT_KEYS). */
  readonly tFx: Readonly<Record<(typeof MOD_EFFECT_KEYS)[number], Float32Array>>;
  /** Effets par équipe. */
  readonly auraMult = new Float32Array(TEAM_COUNT);
  readonly kingArmor = new Float32Array(TEAM_COUNT);
  readonly mitosis = new Float32Array(TEAM_COUNT);
  readonly kegs = new Float32Array(TEAM_COUNT);
  readonly arms = new Float32Array(TEAM_COUNT);
  /** 1 si l'équipe a un effet qui demande de recalculer `guard` (mur de boucliers ou bastion adverse/allié). */
  readonly needGuard = new Uint8Array(TEAM_COUNT);

  /** Cercles tombés ce tick dont l'équipe a mitose ou barils : x, y, équipe, né d'une mitose. */
  readonly fallenX: Float32Array;
  readonly fallenY: Float32Array;
  readonly fallenTeam: Uint8Array;
  readonly fallenSpawned: Uint8Array;
  fallenCount = 0;

  phase = PHASE_EN_COURS;
  /** Temps de bataille écoulé (s). */
  time = 0;
  /** Temps maximal (s) avant égalité ; 0 = illimité. */
  maxTime = 0;
  /** Objectif « tenir » : le chronomètre écoulé donne la victoire au joueur (s'il lui reste des unités). */
  survive = false;
  /** Vagues ennemies encore à venir (la victoire attend la dernière). */
  wavesPending = 0;
  /** Prochain identifiant d'unité. */
  private nextUid = 0;
  /** Morts depuis le début. */
  deaths = 0;

  // Limites du champ de bataille.
  minX = -100;
  maxX = 100;
  minY = -100;
  maxY = 100;

  constructor(capacity: number) {
    this.capacity = capacity;
    const f = (): Float32Array => new Float32Array(capacity);
    const u = (): Uint8Array => new Uint8Array(capacity);
    this.posX = f();
    this.posY = f();
    this.velX = f();
    this.velY = f();
    this.prevX = f();
    this.prevY = f();
    this.kind = u();
    this.team = u();
    this.radius = f();
    this.maxSpeed = f();
    this.mass = f();
    this.hp = f();
    this.cooldown = f();
    this.target = new Int32Array(capacity);
    this.approachX = f();
    this.approachY = f();
    this.hasApproach = u();
    this.anchorX = f();
    this.anchorY = f();
    this.chargeDist = f();
    this.charged = u();
    this.king = u();
    this.dmgMult = f();
    this.braced = u();
    this.incoming = f();
    this.kickX = f();
    this.kickY = f();
    this.worth = f();
    this.spawned = u();
    this.slowT = f();
    this.slowF = f();
    this.burnT = f();
    this.burnDps = f();
    this.guard = f();
    this.pavise = u();
    this.frenzyT = f();
    this.lanceLeft = u();
    this.blocked = u();
    this.uOrder = u();
    this.waitUntil = new Int32Array(capacity);
    this.uid = new Int32Array(capacity);
    this.pathId = u();
    this.pathStep = u();
    this.pathBlocked = u();
    this.uGroup = u();
    this.rallyUntil = new Int32Array(capacity);
    this.shieldUntil = new Int32Array(capacity);
    this.fallenX = f();
    this.fallenY = f();
    this.fallenTeam = u();
    this.fallenSpawned = u();
    const fx = {} as Record<(typeof MOD_EFFECT_KEYS)[number], Float32Array>;
    for (const k of MOD_EFFECT_KEYS) fx[k] = new Float32Array(TEAM_COUNT * KIND_COUNT);
    this.tFx = fx;
    this.pushX = f();
    this.pushY = f();
    this.remap = new Int32Array(capacity);
    this.f32Columns = [
      this.posX, this.posY, this.velX, this.velY, this.prevX, this.prevY, this.radius, this.maxSpeed,
      this.mass, this.hp, this.cooldown, this.approachX, this.approachY, this.anchorX, this.anchorY,
      this.chargeDist, this.dmgMult, this.kickX, this.kickY, this.incoming, this.worth, this.slowT,
      this.slowF, this.burnT, this.burnDps, this.guard, this.frenzyT,
    ];
    this.u8Columns = [
      this.kind, this.team, this.hasApproach, this.charged, this.king, this.braced, this.spawned,
      this.pavise, this.lanceLeft, this.blocked, this.uOrder, this.pathId, this.pathStep, this.pathBlocked,
      this.uGroup,
    ];
    this.i32Columns = [this.waitUntil, this.uid, this.rallyUntil, this.shieldUntil];
    this.resetMods();
  }

  /** Statistiques de base pour les deux équipes (aucune compétence). */
  resetMods(): void {
    for (let t = 0; t < TEAM_COUNT; t++) {
      for (let k = 0; k < KIND_COUNT; k++) {
        const o = t * KIND_COUNT + k;
        this.tInterval[o] = BASE_INTERVAL[k]!;
        this.tRange[o] = BASE_RANGE[k]!;
        this.tDamage[o] = BASE_DAMAGE[k]!;
        this.tZone[o] = BASE_ZONE[k]!;
        this.tHp[o] = BASE_HP[k]!;
      }
    }
    for (const k of MOD_EFFECT_KEYS) this.tFx[k].fill(0);
    this.auraMult.fill(1);
    this.kingArmor.fill(1);
    this.mitosis.fill(0);
    this.kegs.fill(0);
    this.arms.fill(0);
    this.needGuard.fill(0);
  }

  /** Applique les modificateurs d'une armée (avant de placer ses unités). */
  applyMods(team: number, m: TeamMods): void {
    const get = (key: ModKey, k: number): number => m.forme[key][k] ?? (MOD_MULT_KEYS.includes(key as never) ? 1 : 0);
    for (let k = 0; k < KIND_COUNT; k++) {
      const o = team * KIND_COUNT + k;
      // Cadence x c : intervalle / c. Multiplier ou diviser par 1 est exact (aucun écart sans compétence).
      this.tInterval[o] = BASE_INTERVAL[k]! / get('cadence', k);
      this.tRange[o] = BASE_RANGE[k]! * get('portee', k);
      this.tDamage[o] = BASE_DAMAGE[k]! * get('degats', k);
      this.tZone[o] = BASE_ZONE[k]! * get('zone', k);
      this.tHp[o] = BASE_HP[k]! * get('pv', k);
      for (const key of MOD_EFFECT_KEYS) this.tFx[key][o] = get(key, k);
    }
    this.auraMult[team] = m.auraRoi;
    this.kingArmor[team] = m.armureRoi;
    this.mitosis[team] = m.mitose;
    this.kegs[team] = m.barils;
    this.arms[team] = m.armesCombinees;
    let guard = 0;
    for (let k = 0; k < KIND_COUNT; k++) {
      const o = team * KIND_COUNT + k;
      if (this.tFx.mur[o]! > 0 || this.tFx.bastion[o]! > 0) guard = 1;
    }
    this.needGuard[team] = guard;
  }

  /**
   * Armes combinées : cadence + `arms` par type d'unité présent dans l'armée au départ.
   * À appeler une fois l'armée placée.
   */
  applyCombinedArms(team: number): void {
    const bonus = this.arms[team]!;
    if (bonus <= 0) return;
    const present = new Uint8Array(KIND_COUNT);
    for (let i = 0; i < this.count; i++) if (this.team[i] === team) present[this.kind[i]!] = 1;
    let types = 0;
    for (let k = 0; k < KIND_COUNT; k++) types += present[k]!;
    for (let k = 0; k < KIND_COUNT; k++) this.tInterval[team * KIND_COUNT + k]! /= 1 + bonus * types;
  }

  setBounds(minX: number, minY: number, maxX: number, maxY: number): void {
    this.minX = minX;
    this.minY = minY;
    this.maxX = maxX;
    this.maxY = maxY;
  }

  clear(): void {
    this.count = 0;
    this.tick = 0;
    this.time = 0;
    this.deaths = 0;
    this.phase = PHASE_EN_COURS;
    this.survive = false;
    this.wavesPending = 0;
    this.nextUid = 0;
    this.order.fill(ORDER_MARCHE);
    this.kingIndex.fill(-1);
    this.alive.fill(0);
    this.value.fill(0);
    this.startValue.fill(0);
    this.losses.fill(0);
    this.fallenCount = 0;
    this.pathCount = 0;
    this.flowSlots = 0;
    this.pathCmd.fill(0);
    this.resetMods();
  }

  /**
   * Ajoute une unité et renvoie son index. `spawned` : née pendant la bataille (mitose),
   * sans valeur en or (ni pertes, ni valeur de départ).
   */
  add(kind: number, team: number, x: number, y: number, spawned = false): number {
    if (this.count >= this.capacity) throw new Error('Capacité du monde dépassée');
    const def = UNITS[kind];
    if (!def) throw new Error(`Type d'unité inconnu : ${kind}`);
    const i = this.count++;
    this.posX[i] = x;
    this.posY[i] = y;
    this.prevX[i] = x;
    this.prevY[i] = y;
    this.anchorX[i] = x;
    this.anchorY[i] = y;
    this.velX[i] = 0;
    this.velY[i] = 0;
    this.kind[i] = kind;
    this.team[i] = team;
    this.radius[i] = def.rayon;
    this.maxSpeed[i] = def.vitesse * MOVEMENT.echelleVitesse;
    this.mass[i] = def.masse;
    const o = team * KIND_COUNT + kind;
    this.hp[i] = this.tHp[o]!;
    this.cooldown[i] = 0;
    this.target[i] = -1;
    this.hasApproach[i] = 0;
    this.chargeDist[i] = 0;
    this.charged[i] = 0;
    this.king[i] = 0;
    this.braced[i] = 0;
    this.incoming[i] = 0;
    this.dmgMult[i] = 1;
    this.kickX[i] = 0;
    this.kickY[i] = 0;
    this.worth[i] = spawned ? 0 : def.or;
    this.spawned[i] = spawned ? 1 : 0;
    this.slowT[i] = 0;
    this.slowF[i] = 0;
    this.burnT[i] = 0;
    this.burnDps[i] = 0;
    this.guard[i] = 1;
    this.pavise[i] = this.tFx.pavois[o]!;
    this.frenzyT[i] = 0;
    this.lanceLeft[i] = this.tFx.lance[o]!;
    this.blocked[i] = 0;
    this.uOrder[i] = this.order[team]!;
    this.waitUntil[i] = 0;
    this.uid[i] = this.nextUid++;
    this.pathId[i] = NO_PATH;
    this.pathStep[i] = 0;
    this.pathBlocked[i] = 0;
    this.uGroup[i] = NO_GROUP;
    this.rallyUntil[i] = 0;
    this.shieldUntil[i] = 0;
    this.alive[team]!++;
    if (!spawned) {
      this.value[team]! += def.or;
      this.startValue[team]! += def.or;
    }
    return i;
  }

  /** Donne l'ordre `order` à toute l'armée `team` (unités présentes et à venir), sans attente ni trajet. */
  setTeamOrder(team: number, order: number): void {
    this.order[team] = order;
    for (let i = 0; i < this.count; i++) {
      if (this.team[i] !== team) continue;
      this.uOrder[i] = order;
      this.waitUntil[i] = 0;
      this.pathId[i] = NO_PATH;
    }
  }

  /**
   * Ajoute un trajet pour `team` : points (x0, y0, x1, y1…), centre du groupe (cx, cy).
   * Renvoie son index, ou NO_PATH si la table est pleine ou le trajet vide.
   */
  addPath(team: number, points: readonly number[], cx: number, cy: number): number {
    const n = Math.min(PATH_POINTS, Math.floor(points.length / 2));
    if (n <= 0 || this.pathCount >= MAX_PATHS) return NO_PATH;
    const p = this.pathCount++;
    for (let s = 0; s < n; s++) {
      this.pathX[p * PATH_POINTS + s] = points[2 * s]!;
      this.pathY[p * PATH_POINTS + s] = points[2 * s + 1]!;
    }
    this.pathLen[p] = n;
    this.pathCX[p] = cx;
    this.pathCY[p] = cy;
    this.pathTeam[p] = team;
    this.pathCmd[p] = 0;
    this.pathFlow[p] = this.flowSlots;
    this.flowSlots += n;
    return p;
  }

  /**
   * Réserve un trajet d'ordre en temps réel (Commandement) pour `team` : un seul point, vide au
   * départ, réécrit à chaque ordre « Aller ici ». Renvoie son index, ou NO_PATH si la table est pleine.
   */
  reserveCommandPath(team: number): number {
    if (this.pathCount >= MAX_PATHS) return NO_PATH;
    const p = this.pathCount++;
    this.pathLen[p] = 0;
    this.pathCX[p] = 0;
    this.pathCY[p] = 0;
    this.pathTeam[p] = team;
    this.pathCmd[p] = 1;
    this.pathFlow[p] = this.flowSlots;
    this.flowSlots += 1;
    return p;
  }

  /** Couronne l'unité i (un seul Roi par armée ; seul un Cercle peut l'être). */
  crown(i: number): void {
    const def = UNITS[this.kind[i]!]!;
    if (!def.peutEtreRoi) throw new Error(`${def.nom} ne peut pas devenir Roi`);
    const t = this.team[i]!;
    const prev = this.kingIndex[t]!;
    const baseHp = this.tHp[t * KIND_COUNT + this.kind[i]!]!;
    if (prev >= 0) {
      this.king[prev] = 0;
      this.hp[prev] = baseHp;
      this.dmgMult[prev] = 1;
      this.radius[prev] = def.rayon;
    }
    this.king[i] = 1;
    this.hp[i] = baseHp * ROI.multPv;
    this.dmgMult[i] = ROI.multDegats;
    this.radius[i] = ROI.rayon;
    this.kingIndex[t] = i;
  }

  /**
   * Retire les unités sans PV (compactage stable), écrit un événement par mort
   * et remappe les cibles et les Rois. Renvoie le nombre de morts.
   */
  compact(events: EventBuffer): number {
    const n = this.count;
    const hp = this.hp;
    const remap = this.remap;
    let w = 0;
    for (let i = 0; i < n; i++) {
      if (hp[i]! > 0) {
        remap[i] = w++;
      } else {
        remap[i] = -1;
        const t = this.team[i]!;
        const k = this.kind[i]!;
        this.alive[t]!--;
        this.value[t]! -= this.worth[i]!;
        if (this.spawned[i] === 0) this.losses[t * KIND_COUNT + k]!++;
        events.death(this.posX[i]!, this.posY[i]!, t, k, this.king[i]!);
        if (k === CIRCLE && (this.mitosis[t]! > 0 || this.kegs[t]! > 0)) {
          const f = this.fallenCount++;
          this.fallenX[f] = this.posX[i]!;
          this.fallenY[f] = this.posY[i]!;
          this.fallenTeam[f] = t;
          this.fallenSpawned[f] = this.spawned[i]!;
        }
      }
    }
    const dead = n - w;
    if (dead === 0) return 0;
    // Survivants recopiés par plages contiguës (copyWithin = memmove, colonne par colonne) :
    // mêmes valeurs qu'une copie unité par unité, mais bien plus rapide (mesuré, étape 8).
    const f32 = this.f32Columns;
    const u8 = this.u8Columns;
    const i32 = this.i32Columns;
    let dst = 0;
    let i = 0;
    while (i < n) {
      if (remap[i]! < 0) {
        i++;
        continue;
      }
      let end = i + 1;
      while (end < n && remap[end]! >= 0) end++;
      if (dst !== i) {
        for (let a = 0; a < f32.length; a++) f32[a]!.copyWithin(dst, i, end);
        for (let a = 0; a < u8.length; a++) u8[a]!.copyWithin(dst, i, end);
        for (let a = 0; a < i32.length; a++) i32[a]!.copyWithin(dst, i, end);
        this.target.copyWithin(dst, i, end);
      }
      dst += end - i;
      i = end;
    }
    this.count = w;
    for (let i = 0; i < w; i++) {
      const t = this.target[i]!;
      this.target[i] = t >= 0 ? remap[t]! : -1;
    }
    for (let t = 0; t < TEAM_COUNT; t++) {
      const k = this.kingIndex[t]!;
      this.kingIndex[t] = k >= 0 ? remap[k]! : -1;
    }
    this.deaths += dead;
    return dead;
  }
}
