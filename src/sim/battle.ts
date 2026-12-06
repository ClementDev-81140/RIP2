import { SIM } from '../data/battle.ts';
import { COMBAT } from '../data/combat.ts';
import { SimEngine } from './engine.ts';
import type { BattleSetup } from './setup.ts';
import { PHASE_EGALITE, PHASE_EN_COURS, PHASE_VICTOIRE_JOUEUR, PHASE_VICTOIRE_ENNEMI } from './world.ts';

export type Winner = 'joueur' | 'ennemi' | 'egalite';

export interface BattleResult {
  readonly winner: Winner;
  /** Durée de la bataille (s de jeu). */
  readonly time: number;
  readonly ticks: number;
  readonly alive: readonly [number, number];
  /** Valeur en or des survivants, puis au départ. */
  readonly value: readonly [number, number];
  readonly startValue: readonly [number, number];
  /** Pertes (unités d'origine) par équipe et par forme : losses[team * KIND_COUNT + kind]. */
  readonly losses: readonly number[];
}

export function winnerOf(phase: number): Winner {
  if (phase === PHASE_VICTOIRE_JOUEUR) return 'joueur';
  if (phase === PHASE_VICTOIRE_ENNEMI) return 'ennemi';
  return 'egalite';
}

/**
 * Joue une bataille jusqu'au bout, sans affichage.
 * Limite : setup.maxTime, ou COMBAT.dureeMaxDuel si la bataille n'en a pas.
 */
export function runBattle(setup: BattleSetup, onTick?: (e: SimEngine) => void): BattleResult {
  const e = SimEngine.fromSetup(setup);
  const w = e.world;
  const limit = setup.maxTime > 0 ? setup.maxTime : COMBAT.dureeMaxDuel;
  const maxTicks = Math.ceil(limit * SIM.tickHz) + 1;
  while (w.phase === PHASE_EN_COURS && w.tick < maxTicks) {
    e.step();
    onTick?.(e);
    e.events.clear(); // pas d'affichage : les événements ne servent qu'aux effets visuels
  }
  const phase = w.phase === PHASE_EN_COURS ? PHASE_EGALITE : w.phase;
  return {
    winner: winnerOf(phase),
    time: w.time,
    ticks: w.tick,
    alive: [w.alive[0]!, w.alive[1]!],
    value: [w.value[0]!, w.value[1]!],
    startValue: [w.startValue[0]!, w.startValue[1]!],
    losses: Array.from(w.losses),
  };
}
