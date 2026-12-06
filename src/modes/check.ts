// Vérifications des puzzles et des défis (tests, scripts) : dispositions automatiques « naïves »,
// coût et effectifs d'une solution.
import { levelLayout } from '../data/campaign.ts';
import type { OrderId } from '../data/combat.ts';
import type { Scenario, ScenarioSolution } from '../data/scenario.ts';
import type { TacticPuzzle } from '../data/tactique.ts';
import { KIND_COUNT, type ShapeId, UNITS, kindIndex } from '../data/units.ts';
import { enemyFormation, ownedArray } from '../prep/battle.ts';
import { Formation } from '../prep/formation.ts';
import { AUTO_VARIANTS, autoFormation } from '../progress/autoformation.ts';
import { type BattleResult, runBattle } from '../sim/battle.ts';
import { GRAINE_TACTIQUE, scenarioSetup, solutionFormation } from './battle.ts';

/** Unités par forme d'une solution. */
export function solutionCounts(sol: ScenarioSolution): number[] {
  if (!('blocs' in sol)) return ownedArray(sol.armee);
  const out = new Array<number>(KIND_COUNT).fill(0);
  for (const b of sol.blocs) out[kindIndex(b.forme)]! += b.profondeur * b.largeur;
  return out;
}

/** Formes employées par une solution. */
export function solutionShapes(sol: ScenarioSolution): ShapeId[] {
  return solutionCounts(sol).flatMap((n, k) => (n > 0 ? [UNITS[k]!.id] : []));
}

/** Valeur en or d'une solution. */
export function solutionCost(sol: ScenarioSolution): number {
  return solutionCounts(sol).reduce((s, n, k) => s + n * UNITS[k]!.or, 0);
}

/**
 * Problèmes de placement d'une solution : unités des blocs qui ne tiennent pas dans la zone du
 * scénario, et (si `armee` est donnée) formes qui dépassent l'armée imposée. Vide = solution valide.
 */
export function solutionIssues(sc: Scenario, sol: ScenarioSolution, armee?: Readonly<Partial<Record<string, number>>>): string[] {
  const issues: string[] = [];
  const want = solutionCounts(sol);
  const f = solutionFormation(sc, sol);
  for (let k = 0; k < KIND_COUNT; k++) {
    const id = UNITS[k]!.id;
    if (f.placed[k]! !== want[k]!) issues.push(`${id} : ${f.placed[k]} posés sur ${want[k]}`);
    if (armee && want[k]! > (armee[id] ?? 0)) issues.push(`${id} : ${want[k]} > ${armee[id] ?? 0} imposés`);
  }
  return issues;
}

export interface NaiveResult {
  readonly label: string;
  readonly result: BattleResult;
}

/**
 * L'armée imposée d'un puzzle, posée sans réfléchir : « Tout placer » et les quatre dispositions
 * automatiques, chacune en MARCHE puis en TENIR, sans ordre par groupe. Aucune ne doit gagner.
 */
export function naiveResults(p: TacticPuzzle): NaiveResult[] {
  const owned = ownedArray(p.armee);
  const zone = levelLayout(p).zoneJoueur;
  const out: NaiveResult[] = [];
  const formations: [string, Formation][] = [];
  const all = new Formation(zone, owned);
  all.placeAll();
  formations.push(['tout placer', all]);
  for (const v of AUTO_VARIANTS) formations.push([v, autoFormation(owned, v, false, zone)]);
  for (const [name, f] of formations) {
    for (const o of ['marche', 'tenir'] as OrderId[]) {
      const s = scenarioSetup(f, enemyFormation(p), p, o, { seed: GRAINE_TACTIQUE + p.numero, king: false });
      out.push({ label: `${name} ${o}`, result: runBattle(s) });
    }
  }
  return out;
}
