// Options d'affichage et de son (étape 8). Réglages de confort : aucune influence sur la simulation.

export type QualityId = 'basse' | 'moyenne' | 'haute';
export type ParticlesId = 'aucune' | 'reduites' | 'normales' | 'abondantes';

export interface QualityDef {
  readonly id: QualityId;
  readonly nom: string;
  readonly aide: string;
  /** Rapport pixels de l'écran / pixels CSS au plus (écrans à haute densité). */
  readonly densiteMax: number;
  /** Échelle appliquée ensuite à la résolution de rendu (1 = pleine résolution). */
  readonly echelle: number;
}

/** Qualité : résolution du rendu. « Basse » soulage les appareils modestes (moins de pixels à dessiner). [Choix] */
export const QUALITES: readonly QualityDef[] = [
  { id: 'basse', nom: 'Basse', aide: 'Résolution réduite : pour les appareils modestes et les très grandes batailles', densiteMax: 1, echelle: 0.6 },
  { id: 'moyenne', nom: 'Moyenne', aide: 'Résolution intermédiaire', densiteMax: 1.5, echelle: 0.85 },
  { id: 'haute', nom: 'Haute', aide: 'Pleine résolution (jusqu’à 2 pixels par pixel CSS)', densiteMax: 2, echelle: 1 },
];

export interface ParticlesDef {
  readonly id: ParticlesId;
  readonly nom: string;
  /** Multiplicateur du nombre d'éclats (morts, explosions, pouvoirs, victoire). 0 : aucun éclat. */
  readonly mult: number;
}

export const PARTICULES: readonly ParticlesDef[] = [
  { id: 'aucune', nom: 'Aucune', mult: 0 },
  { id: 'reduites', nom: 'Réduites', mult: 0.35 },
  { id: 'normales', nom: 'Normales', mult: 1 },
  { id: 'abondantes', nom: 'Abondantes', mult: 2 },
];

export interface Options {
  /** Volumes de 0 à 100. */
  readonly volume: number;
  readonly volumeBataille: number;
  readonly volumeInterface: number;
  readonly muet: boolean;
  readonly qualite: QualityId;
  readonly particules: ParticlesId;
  /** Secousses de l'écran (explosions, chute d'un Roi). */
  readonly secousses: boolean;
}

export const OPTIONS_DEFAUT: Options = {
  volume: 70,
  volumeBataille: 80,
  volumeInterface: 60,
  muet: false,
  qualite: 'haute',
  particules: 'normales',
  secousses: true,
};

export const OPTIONS_STOCKAGE = {
  cle: 'rip2.options.v1',
} as const;

/** Secousses de l'écran (pixels de l'écran, durée en s). [Choix] */
export const SECOUSSES = {
  /** Amplitude ajoutée par explosion, et par chute de Roi. */
  explosion: 2.5,
  roi: 9,
  /** Amplitude maximale (pixels) et décroissance (fraction perdue par seconde). */
  max: 12,
  amortissement: 6,
  /** Fréquence d'oscillation (Hz). */
  frequence: 23,
} as const;
