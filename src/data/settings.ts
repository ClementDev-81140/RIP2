// Réglages de confort (caméras, interface, banc d'essai). Aucun impact sur la simulation.

export const CAMERA = {
  /** Vue 2D : hauteur visible minimale / maximale (unités de monde). */
  zoom2dMin: 8,
  zoom2dMax: 1200,
  /** Vue 3D : distance minimale / maximale à la cible. */
  dist3dMin: 6,
  dist3dMax: 1400,
  /** Vue 3D : inclinaison (radians) min / max / départ. */
  pitchMin: 0.2,
  pitchMax: 1.45,
  pitchStart: 0.75,
  /** Champ de vision vertical de la vue 3D (radians). */
  fov: 0.85,
  /** Facteur de zoom par cran de molette. */
  wheelStep: 1.15,
  /** Vitesse de déplacement au clavier, en fraction de la vue par seconde. */
  keyPanSpeed: 0.9,
  /** Vitesse de rotation au clavier (radians par seconde). */
  keyRotateSpeed: 1.6,
  /** Sensibilité de rotation à la souris (radians par pixel). */
  mouseRotateSpeed: 0.006,
  /** Taille minimale d'une forme à l'écran en vue 2D (pixels de rayon), pour rester lisible. */
  minPixelRadius: 1.6,
  /** SURVOL : rotation automatique (rad/s), inclinaison visée, suivi de l'action (1/s). [Choix] */
  survolVitesse: 0.1,
  survolInclinaison: 0.42,
  survolSuivi: 0.7,
  /** SURVOL : recul par rapport à l'étendue des armées, et pause (s) après une action du joueur. */
  survolRecul: 0.75,
  survolReprise: 4,
  /**
   * Orientation de la vue (radians) : cap de la caméra 3D au cadrage et sens « haut » de la vue 2D.
   * -π/2 : l'armée magenta (x < 0) en bas de l'écran, l'armée cyan en haut, fronts étalés en largeur
   * (disposition des captures de référence, docs/OBSERVATIONS.md). 0 : magenta à gauche.
   */
  capVue: -Math.PI / 2,
} as const;

export const HUD = {
  /** Rafraîchissement du texte du compteur (ms). */
  refreshMs: 250,
} as const;

export const BENCH = {
  /** Préchauffage avant mesure (s). */
  warmupS: 3,
  /** Durée de la mesure (s). */
  measureS: 10,
  /** Banc d'essai d'un niveau de campagne (?bench=n48) : préchauffage puis mesure, pendant la mêlée (s). */
  niveauPrechauffageS: 20,
  niveauMesureS: 20,
} as const;

/** Effets visuels (affichage seulement, aucune influence sur la simulation). */
export const EFFECTS = {
  /** Particules simultanées au maximum (au-delà, les nouvelles sont ignorées). */
  particleCapacity: 12000,
  /** Éclats par mort (Roi : multiplié par kingBurst). */
  deathFragments: 4,
  kingBurst: 8,
  /** Durée de vie d'un éclat (s), min / max. */
  fragmentLife: [0.35, 0.8] as const,
  /** Vitesse initiale d'un éclat (unités/s), min / max. */
  fragmentSpeed: [1.5, 4.5] as const,
  /** Taille d'un éclat en fraction du rayon de l'unité morte. */
  fragmentSize: 0.35,
  /** Freinage des éclats (fraction de vitesse perdue par seconde). */
  fragmentDrag: 3,
  /** Explosion : durée de l'onde (s) et nombre d'éclats. */
  explosionLife: 0.4,
  explosionFragments: 8,
  /** Pouvoirs du mode Commandement : durée de l'onde (s) et éclats. */
  pouvoirLife: 0.9,
  pouvoirFragments: 24,
  /** Chute d'un Roi : durée de la double onde (s). [Choix, étape 8] */
  roiLife: 1.1,
  /** Salve de victoire : ondes au plus, éclats par onde, durée (s). [Choix, étape 8] */
  victoireOndes: 18,
  victoireEclats: 6,
  victoireLife: 0.9,
  /** Projectiles : demi-longueur et demi-largeur affichées, par type (flèche, boulet, carreau). */
  projectileHalfLength: [0.45, 0.32, 0.9] as const,
  projectileHalfWidth: [0.06, 0.32, 0.1] as const,
  /** Taille minimale d'un projectile à l'écran (pixels), pour rester visible en dézoomant. */
  projectileMinPixels: 1.2,
} as const;
