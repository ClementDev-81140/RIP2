import { ORDER_MARCHE, ROI } from '../data/combat.ts';
import { TEAM_COUNT } from '../data/colors.ts';
import { MOVEMENT, UNITS } from '../data/units.ts';
import type { EventBuffer } from './events.ts';

/** État de la bataille (en-tête des instantanés). */
export const PHASE_EN_COURS = 0;
export const PHASE_VICTOIRE_CYAN = 1;
export const PHASE_VICTOIRE_MAGENTA = 2;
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
  // Tampons de travail.
  readonly pushX: Float32Array;
  readonly pushY: Float32Array;
  readonly remap: Int32Array;
  /** Colonnes recopiées au compactage (listes construites une fois). */
  private readonly f32Columns: readonly Float32Array[];
  private readonly u8Columns: readonly Uint8Array[];

  // Par équipe.
  readonly order = new Uint8Array(TEAM_COUNT);
  readonly kingIndex = new Int32Array(TEAM_COUNT).fill(-1);
  readonly alive = new Int32Array(TEAM_COUNT);
  /** Valeur en or des survivants. */
  readonly value = new Float64Array(TEAM_COUNT);
  /** Valeur en or au départ. */
  readonly startValue = new Float64Array(TEAM_COUNT);

  phase = PHASE_EN_COURS;
  /** Temps de bataille écoulé (s). */
  time = 0;
  /** Temps maximal (s) avant égalité ; 0 = illimité. */
  maxTime = 0;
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
    this.pushX = f();
    this.pushY = f();
    this.remap = new Int32Array(capacity);
    this.f32Columns = [
      this.posX, this.posY, this.velX, this.velY, this.prevX, this.prevY, this.radius, this.maxSpeed,
      this.mass, this.hp, this.cooldown, this.approachX, this.approachY, this.anchorX, this.anchorY,
      this.chargeDist, this.dmgMult, this.kickX, this.kickY, this.incoming,
    ];
    this.u8Columns = [this.kind, this.team, this.hasApproach, this.charged, this.king, this.braced];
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
    this.order.fill(ORDER_MARCHE);
    this.kingIndex.fill(-1);
    this.alive.fill(0);
    this.value.fill(0);
    this.startValue.fill(0);
  }

  /** Ajoute une unité et renvoie son index. */
  add(kind: number, team: number, x: number, y: number): number {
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
    this.hp[i] = def.pv;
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
    this.alive[team]!++;
    this.value[team]! += def.or;
    this.startValue[team]! += def.or;
    return i;
  }

  /** Couronne l'unité i (un seul Roi par armée ; seul un Cercle peut l'être). */
  crown(i: number): void {
    const def = UNITS[this.kind[i]!]!;
    if (!def.peutEtreRoi) throw new Error(`${def.nom} ne peut pas devenir Roi`);
    const t = this.team[i]!;
    const prev = this.kingIndex[t]!;
    if (prev >= 0) {
      this.king[prev] = 0;
      this.hp[prev] = def.pv;
      this.dmgMult[prev] = 1;
      this.radius[prev] = def.rayon;
    }
    this.king[i] = 1;
    this.hp[i] = def.pv * ROI.multPv;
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
        this.value[t]! -= UNITS[k]!.or;
        events.death(this.posX[i]!, this.posY[i]!, t, k, this.king[i]!);
      }
    }
    const dead = n - w;
    if (dead === 0) return 0;
    const f32 = this.f32Columns;
    const u8 = this.u8Columns;
    for (let i = 0; i < n; i++) {
      const j = remap[i]!;
      if (j < 0 || j === i) continue;
      for (let a = 0; a < f32.length; a++) f32[a]![j] = f32[a]![i]!;
      for (let a = 0; a < u8.length; a++) u8[a]![j] = u8[a]![i]!;
      this.target[j] = this.target[i]!;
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
