// Batailles des modes Tactique et Rassemblement (cahier §8) : même description qu'un niveau de
// campagne (armée ennemie, champ, zones, terrain, vagues, chronomètre), sans or ni progression.
import type { EnemyWave, LevelObjective } from './campaign.ts';
import type { OrderId } from './combat.ts';
import type { EnemyBlock, Zone } from './prep.ts';
import type { AutoVariant } from '../progress/autoformation.ts';
import type { WallRect } from './terrain.ts';
import type { ShapeId } from './units.ts';

export interface Scenario {
  readonly numero: number;
  readonly id: string;
  readonly nom: string;
  /** Situation, affichée dans la liste. */
  readonly description: string;
  /** Ordre de l'armée ennemie (les blocs peuvent avoir le leur). */
  readonly ordre: OrderId;
  readonly roi: boolean;
  readonly blocs: readonly EnemyBlock[];
  /** Chronomètre (s) : au-delà, égalité (objectif `aneantir`) ou victoire (objectif `survivre`). */
  readonly dureeMax: number;
  readonly objectif?: LevelObjective;
  readonly champ?: Zone;
  readonly zoneJoueur?: Zone;
  readonly zoneEnnemie?: Zone;
  readonly terrain?: readonly WallRect[];
  readonly vagues?: readonly EnemyWave[];
}

/** Disposition automatique d'une solution : « Tout placer » ou une des dispositions de la Préparation. */
export type SolutionLayout = 'tout' | AutoVariant;

/**
 * Une solution vérifiée par les tests (tests/modes.test.ts) : l'ordre de l'armée, et soit des blocs
 * d'unités magenta (mêmes champs que les blocs ennemis : centre, profondeur, largeur, ordre, attente,
 * trajet), soit une armée posée par une disposition automatique (ce que fait le joueur qui achète puis
 * appuie sur « Tout placer » ou une disposition).
 */
export type ScenarioSolution =
  | { readonly ordre: OrderId; readonly blocs: readonly EnemyBlock[] }
  | { readonly ordre: OrderId; readonly armee: Readonly<Partial<Record<ShapeId, number>>>; readonly disposition: SolutionLayout };
