// Campagne : règles de l'or et des notes (cahier §6) et 50 niveaux (cahier §9).
// Niveaux, compositions et cartes : créations RIP2, décrites en JSON dans src/data/levels/.
// Valeurs ennemies et primes calées sur les repères du cahier (niveau 1 : 5 or, prime 30 ;
// niveau 2 : 56 / 70 ; niveau 5 : 508 / 185 ; niveau 10 : 1725 / 600 ; 15 : 4620 / 1300 ;
// 20 : 11613 / 2250), puis vérifiées par `npm run progression`.
import type { OrderId } from './combat.ts';
import { LEVELS } from './levels/index.ts';
import { type BattleLayout, type EnemyBlock, PREP, type Zone } from './prep.ts';
import type { WallRect } from './terrain.ts';
import type { ShapeId } from './units.ts';

export const ECONOMIE = {
  /** Départ : 0 or et 5 Cercles gratuits [Fans]. */
  orDepart: 0,
  armeeDepart: { cercle: 5 } as Readonly<Partial<Record<ShapeId, number>>>,
  /** Niveau jamais gagné : part de la valeur des ennemis tués, victoire ou défaite [Fans]. */
  partPremiere: 0.35,
  /** Niveau déjà gagné : part de la valeur des ennemis tués [Fans]. */
  partRejoue: 0.1,
  /** Bonus d'or des notes [Fans, réduits après test : RETOURS_EQUILIBRAGE] : DÉCISIVE, et MAÎTRISÉ (bataille à la fois DÉCISIVE et HÉROÏQUE) [Choix]. */
  bonusDecisive: 0.25,
  bonusMaitrise: 0.25,
  /** DÉCISIVE : victoire avec au moins cette part de la valeur de son armée en vie [Choix]. */
  seuilDecisive: 0.5,
  // HÉROÏQUE : plafond en or propre à chaque niveau (`plafondHeroique`), plus de part fixe de l'ennemi.
} as const;

/** Objectif d'un niveau : détruire l'armée ennemie (défaut), ou tenir jusqu'à la fin du chronomètre. */
export type LevelObjective = 'aneantir' | 'survivre';

/** Une vague : renforts ennemis qui entrent sur le champ à un instant donné. */
export interface EnemyWave {
  /** Instant d'arrivée (s de bataille). */
  readonly temps: number;
  /** Blocs de la vague (centres en unités de monde, n'importe où dans le champ). */
  readonly blocs: readonly EnemyBlock[];
  /** Ordre des unités de la vague (défaut : MARCHE). */
  readonly ordre?: OrderId;
}

export interface CampaignLevel {
  readonly numero: number;
  readonly id: string;
  readonly nom: string;
  readonly description: string;
  /** Ordre de l'armée ennemie (les blocs peuvent avoir le leur). */
  readonly ordre: OrderId;
  readonly roi: boolean;
  readonly blocs: readonly EnemyBlock[];
  /** Prime de première victoire (or). */
  readonly prime: number;
  /**
   * Part d'or du niveau : part de la valeur des ennemis tués reçue tant que le niveau n'a jamais été
   * gagné (défaut : `ECONOMIE.partPremiere`, niveaux 1 à 10). Rejoué : réduite dans le même rapport
   * que `partRejoue` / `partPremiere`. [Choix, après test] Elle baisse progressivement des niveaux
   * 11 à 50 pour que le joueur adroit ne puisse pas tout acheter avant le niveau 45 environ
   * (docs/PROGRESSION.md).
   */
  readonly partOr?: number;
  /**
   * Note HÉROÏQUE : gagner avec une armée placée valant au plus ce plafond (or). Choisi niveau par
   * niveau pour qu'une armée qui le respecte gagne vraiment (docs/PROGRESSION.md, tests/heroique.test.ts).
   */
  readonly plafondHeroique: number;
  /**
   * Chronomètre (s). Objectif `aneantir` : au-delà, égalité (comptée comme une défaite).
   * Objectif `survivre` : victoire si l'armée du joueur tient jusque-là.
   */
  readonly dureeMax: number;
  readonly objectif?: LevelObjective;
  /** Champ et zones de déploiement (défaut : ceux de PREP). */
  readonly champ?: Zone;
  readonly zoneJoueur?: Zone;
  readonly zoneEnnemie?: Zone;
  /** Terrain : murs et portes (propriété de l'ennemi), bâtiments, rochers, rivières, ponts. */
  readonly terrain?: readonly WallRect[];
  /** Vagues de renforts ennemis, par instant croissant. */
  readonly vagues?: readonly EnemyWave[];
  /**
   * Améliorations de l'armée ennemie (identifiants de l'arbre, effets de combat seulement), vagues
   * comprises. [Choix] Dès le niveau 21 le joueur peut avoir tout l'arbre : l'ennemi s'aguerrit aussi.
   */
  readonly ameliorations?: readonly string[];
}

/** Graine des batailles de campagne (même armée + mêmes ordres = même résultat). */
export const GRAINE_CAMPAGNE = 50_101;

/** Les 50 niveaux, décrits en JSON dans src/data/levels/ (validés au chargement). */
export const CAMPAIGN: readonly CampaignLevel[] = LEVELS;

/** Champ et zones d'un niveau (ou ceux de l'écran de préparation par défaut). */
export function levelLayout(battle: object): BattleLayout {
  const l = battle as Partial<Pick<CampaignLevel, 'champ' | 'zoneJoueur' | 'zoneEnnemie'>>;
  return {
    champ: l.champ ?? PREP.champ,
    zoneJoueur: l.zoneJoueur ?? PREP.zoneJoueur,
    zoneEnnemie: l.zoneEnnemie ?? PREP.zoneEnnemie,
  };
}

/** Le niveau contient-il une ville (murs ou portes) ? */
export function hasCity(l: CampaignLevel): boolean {
  return (l.terrain ?? []).some((r) => r.type === 'mur' || r.type === 'porte');
}

export function levelById(id: string): CampaignLevel | undefined {
  return CAMPAIGN.find((l) => l.id === id);
}
