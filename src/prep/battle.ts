// Passage de l'écran de préparation à la simulation : armée ennemie d'essai et description de bataille.
import type { CampaignLevel } from '../data/campaign.ts';
import { TEAM_ENEMY } from '../data/colors.ts';
import { ORDER_MARCHE, ORDER_TENIR, type OrderId } from '../data/combat.ts';
import { type EnemyBlock, PREP, RESERVE_ESSAI, type PracticeBattle, type Zone } from '../data/prep.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../data/units.ts';
import { type ArmySetup, type BattleSetup, type FieldRect, type WaveSetup, armyFromPlacements } from '../sim/setup.ts';
import { Formation } from './formation.ts';

export function orderCode(o: OrderId): number {
  return o === 'tenir' ? ORDER_TENIR : ORDER_MARCHE;
}

/** Réserve par forme (index = type) à partir d'un enregistrement par identifiant. */
export function ownedArray(r: Readonly<Partial<Record<ShapeId, number>>>): number[] {
  const out: number[] = [];
  for (let k = 0; k < KIND_COUNT; k++) out.push(Math.max(0, Math.floor(r[UNITS[k]!.id] ?? 0)));
  return out;
}

/** Formation vide du joueur (zone magenta du champ donné, réserve d'essai par défaut). */
export function playerFormation(owned: readonly number[] = ownedArray(RESERVE_ESSAI), zone: Zone = PREP.zoneJoueur): Formation {
  return new Formation(zone, owned);
}

/** Ce qu'il faut savoir d'une bataille pour placer l'armée ennemie. */
export type EnemyArmyDef = Pick<PracticeBattle, 'blocs' | 'roi'> & { readonly zoneEnnemie?: Zone };

/**
 * Pose les blocs dans `f` ; un bloc qui a son propre ordre (TENIR, attente, trajet) devient un
 * groupe (ordres par groupe). Renvoie le nombre d'unités demandées.
 */
export function placeBlocks(f: Formation, blocs: readonly EnemyBlock[]): number {
  let wanted = 0;
  for (const b of blocs) {
    const first = f.count;
    f.placeBlock(kindIndex(b.forme), b.x, b.y, b.profondeur, b.largeur);
    wanted += b.profondeur * b.largeur;
    if (b.ordre === undefined && b.attente === undefined && b.trajet === undefined) continue;
    const ids: number[] = [];
    for (let i = first; i < f.count; i++) ids.push(i);
    f.setGroupOrder(ids, { ordre: b.ordre ?? 'marche', attente: b.attente ?? 0, trajet: b.trajet ?? [] });
  }
  return wanted;
}

/** Armée ennemie (bataille d'essai ou niveau de campagne), placée dans sa zone cyan. */
export function enemyFormation(battle: EnemyArmyDef): Formation {
  const f = new Formation(battle.zoneEnnemie ?? PREP.zoneEnnemie, new Array<number>(KIND_COUNT).fill(Infinity));
  placeBlocks(f, battle.blocs);
  if (battle.roi) f.crownCentral();
  return f;
}

/** Une vague posée sur le champ (positions exactes). */
export interface PlacedWave {
  readonly time: number;
  readonly order: number;
  readonly formation: Formation;
}

/** Vagues d'un niveau, posées sur tout le champ (elles entrent souvent par le bord). */
export function placedWaves(level: Pick<CampaignLevel, 'vagues' | 'champ'>): PlacedWave[] {
  const champ = level.champ ?? PREP.champ;
  return (level.vagues ?? []).map((v) => {
    const f = new Formation(champ, new Array<number>(KIND_COUNT).fill(Infinity));
    placeBlocks(f, v.blocs);
    return { time: v.temps, order: orderCode(v.ordre ?? 'marche'), formation: f };
  });
}

/** Vagues au format de la simulation (équipe ennemie). */
export function waveSetups(waves: readonly PlacedWave[]): WaveSetup[] {
  return waves.map((v) => ({ time: v.time, team: TEAM_ENEMY, order: v.order, placements: v.formation.toPlacements().placements }));
}

/** Effectif et valeur de l'armée ennemie d'un niveau, vagues comprises (mémorisés). */
export interface EnemySummary {
  readonly count: number;
  readonly value: number;
  readonly waveCount: number;
  readonly waveValue: number;
}

const summaries = new WeakMap<object, EnemySummary>();

/** Effectif et valeur de blocs (chaque bloc est posé en entier : vérifié par tests/levels.test.ts). */
function blocksTotal(blocs: readonly EnemyBlock[]): [number, number] {
  let n = 0;
  let v = 0;
  for (const b of blocs) {
    const c = b.profondeur * b.largeur;
    n += c;
    v += c * UNITS[kindIndex(b.forme)]!.or;
  }
  return [n, v];
}

export function enemySummary(level: Pick<CampaignLevel, 'blocs' | 'vagues'>): EnemySummary {
  const hit = summaries.get(level);
  if (hit) return hit;
  const [count, value] = blocksTotal(level.blocs);
  let waveCount = 0;
  let waveValue = 0;
  for (const v of level.vagues ?? []) {
    const [n, g] = blocksTotal(v.blocs);
    waveCount += n;
    waveValue += g;
  }
  const s = { count: count + waveCount, value: value + waveValue, waveCount, waveValue };
  summaries.set(level, s);
  return s;
}

/** Armée ennemie avec ses ordres par groupe, au format de la simulation. */
export function enemyArmy(enemy: Formation, order: OrderId): ArmySetup {
  const b = enemy.toPlacements();
  return { ...armyFromPlacements(b.placements, orderCode(order), b.king), groups: b.groups, unitGroups: b.unitGroups };
}

/** Bataille décrite par les deux formations peintes (positions exactes, champ de préparation). */
export function prepSetup(
  player: Formation,
  enemy: Formation,
  playerOrder: OrderId,
  enemyOrder: OrderId,
  seed: number = PREP.graine,
  maxTime: number = PREP.dureeMax,
  field: FieldRect = PREP.champ,
): BattleSetup {
  const a = player.toPlacements();
  return {
    seed,
    maxTime,
    field,
    armies: [{ ...armyFromPlacements(a.placements, orderCode(playerOrder), a.king), groups: a.groups, unitGroups: a.unitGroups }, enemyArmy(enemy, enemyOrder)],
  };
}
