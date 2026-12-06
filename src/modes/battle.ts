// Batailles des modes Tactique et Rassemblement : description pour la simulation, formation magenta
// d'une solution (tests, scripts). Aucun accès à la sauvegarde de campagne.
import { levelLayout } from '../data/campaign.ts';
import { TEAM_ENEMY } from '../data/colors.ts';
import type { OrderId } from '../data/combat.ts';
import type { Scenario, ScenarioSolution } from '../data/scenario.ts';
import { KIND_COUNT } from '../data/units.ts';
import { enemyArmy, enemyFormation, orderCode, ownedArray, placeBlocks, placedWaves, waveSetups } from '../prep/battle.ts';
import { Formation } from '../prep/formation.ts';
import { autoFormation } from '../progress/autoformation.ts';
import { runBattle, type BattleResult } from '../sim/battle.ts';
import type { TeamMods } from '../sim/mods.ts';
import { type BattleSetup, armyFromPlacements } from '../sim/setup.ts';

/** Graines fixes : même armée + mêmes ordres = même bataille. */
export const GRAINE_TACTIQUE = 60_101;
export const GRAINE_RASSEMBLEMENT = 70_101;

export interface ScenarioOptions {
  readonly seed: number;
  /** Le Cercle couronné compte-t-il ? (Tactique : jamais de Roi.) */
  readonly king: boolean;
  readonly mods?: TeamMods | null;
}

/** Bataille d'un scénario : armée peinte du joueur contre l'armée, le terrain et les vagues du scénario. */
export function scenarioSetup(player: Formation, enemy: Formation, sc: Scenario, playerOrder: OrderId, opt: ScenarioOptions): BattleSetup {
  const a = player.toPlacements();
  const layout = levelLayout(sc);
  const waves = placedWaves(sc);
  return {
    seed: opt.seed,
    maxTime: sc.dureeMax,
    field: layout.champ,
    ...(opt.mods ? { mods: [opt.mods, null] as const } : {}),
    ...(sc.terrain && sc.terrain.length > 0 ? { walls: { rects: sc.terrain, owner: TEAM_ENEMY } } : {}),
    ...(waves.length > 0 ? { waves: waveSetups(waves) } : {}),
    ...(sc.objectif === 'survivre' ? { survive: true } : {}),
    armies: [
      { ...armyFromPlacements(a.placements, orderCode(playerOrder), opt.king ? a.king : -1), groups: a.groups, unitGroups: a.unitGroups },
      enemyArmy(enemy, sc.ordre),
    ],
  };
}

/** Formation magenta décrite par des blocs (solution d'un puzzle ou d'un défi), dans la zone du scénario. */
export function solutionFormation(sc: Scenario, sol: ScenarioSolution): Formation {
  const zone = levelLayout(sc).zoneJoueur;
  if ('blocs' in sol) {
    const f = new Formation(zone, new Array<number>(KIND_COUNT).fill(Infinity));
    placeBlocks(f, sol.blocs);
    return f;
  }
  const owned = ownedArray(sol.armee);
  if (sol.disposition !== 'tout') return autoFormation(owned, sol.disposition, false, zone);
  const f = new Formation(zone, owned);
  f.placeAll();
  return f;
}

/** Joue une solution sans affichage (tests, scripts). */
export function playSolution(sc: Scenario, sol: ScenarioSolution, seed: number): BattleResult {
  const f = solutionFormation(sc, sol);
  return runBattle(scenarioSetup(f, enemyFormation(sc), sc, sol.ordre, { seed, king: false }));
}
