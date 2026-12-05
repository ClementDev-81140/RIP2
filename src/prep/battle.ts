// Passage de l'écran de préparation à la simulation : armée ennemie d'essai et description de bataille.
import { ORDER_MARCHE, ORDER_TENIR, type OrderId } from '../data/combat.ts';
import { PREP, RESERVE_ESSAI, type PracticeBattle } from '../data/prep.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../data/units.ts';
import { type BattleSetup, armyFromPlacements } from '../sim/setup.ts';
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

/** Formation vide du joueur (zone cyan, réserve d'essai). */
export function playerFormation(owned: readonly number[] = ownedArray(RESERVE_ESSAI)): Formation {
  return new Formation(PREP.zoneJoueur, owned);
}

/** Armée ennemie (bataille d'essai ou niveau de campagne), placée dans la zone magenta. */
export function enemyFormation(battle: Pick<PracticeBattle, 'blocs' | 'roi'>): Formation {
  const f = new Formation(PREP.zoneEnnemie, new Array<number>(KIND_COUNT).fill(Infinity));
  for (const b of battle.blocs) f.placeBlock(kindIndex(b.forme), b.x, b.y, b.profondeur, b.largeur);
  if (battle.roi) f.crownCentral();
  return f;
}

/** Bataille décrite par les deux formations peintes (positions exactes, champ de préparation). */
export function prepSetup(
  player: Formation,
  enemy: Formation,
  playerOrder: OrderId,
  enemyOrder: OrderId,
  seed: number = PREP.graine,
  maxTime: number = PREP.dureeMax,
): BattleSetup {
  const a = player.toPlacements();
  const b = enemy.toPlacements();
  return {
    seed,
    maxTime,
    field: PREP.champ,
    armies: [
      { ...armyFromPlacements(a.placements, orderCode(playerOrder), a.king), groups: a.groups, unitGroups: a.unitGroups },
      armyFromPlacements(b.placements, orderCode(enemyOrder), b.king),
    ],
  };
}
