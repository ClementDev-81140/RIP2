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
} as const;
