// Batailles de campagne : description pour la simulation (modificateurs, murs, réserve)
// et lecture du résultat (pertes, valeurs) pour l'économie.
import { type CampaignLevel, GRAINE_CAMPAGNE } from '../data/campaign.ts';
import { TEAM_ENEMY, TEAM_PLAYER } from '../data/colors.ts';
import type { OrderId } from '../data/combat.ts';
import { PREP } from '../data/prep.ts';
import { KIND_COUNT } from '../data/units.ts';
import { orderCode } from '../prep/battle.ts';
import type { Formation } from '../prep/formation.ts';
import type { BattleResult } from '../sim/battle.ts';
import { type BattleSetup, armyFromPlacements } from '../sim/setup.ts';
import type { BattleOutcome } from './economy.ts';
import type { Perks } from './perks.ts';

/** Graine d'un niveau (fixe : même armée + mêmes ordres = même bataille). */
export function levelSeed(level: CampaignLevel): number {
  return GRAINE_CAMPAGNE + level.numero;
}

/**
 * Bataille d'un niveau : armée peinte du joueur (avec ses compétences et sa réserve),
 * armée ennemie du niveau (sans compétence), murs éventuels (propriété de l'ennemi).
 */
export function campaignSetup(
  player: Formation,
  enemy: Formation,
  level: CampaignLevel,
  playerOrder: OrderId,
  perks: Perks,
  reserve: readonly number[] = [],
): BattleSetup {
  const a = player.toPlacements();
  const b = enemy.toPlacements();
  const hasReserve = reserve.some((n) => n > 0);
  const army = { ...armyFromPlacements(a.placements, orderCode(playerOrder), perks.roi ? a.king : -1), groups: a.groups, unitGroups: a.unitGroups };
  return {
    seed: levelSeed(level),
    maxTime: level.dureeMax,
    field: PREP.champ,
    mods: [perks.mods, null],
    ...(level.murs ? { walls: { rects: level.murs, owner: TEAM_ENEMY } } : {}),
    armies: [
      hasReserve ? { ...army, reserve: [...reserve], reserveZone: PREP.zoneJoueur } : army,
      armyFromPlacements(b.placements, orderCode(level.ordre), b.king),
    ],
  };
}

/** Résultat d'une bataille jouée sans affichage (script, tests). */
export function outcomeFromResult(result: BattleResult): BattleOutcome {
  const pertes: number[] = [];
  for (let k = 0; k < KIND_COUNT; k++) pertes.push(result.losses[TEAM_ENEMY * KIND_COUNT + k] ?? 0);
  return {
    victoire: result.winner === 'cyan',
    temps: result.time,
    valeurDepart: result.startValue[TEAM_PLAYER],
    valeurFin: result.value[TEAM_PLAYER],
    valeurEnnemie: result.startValue[TEAM_ENEMY],
    pertesEnnemies: pertes,
  };
}
