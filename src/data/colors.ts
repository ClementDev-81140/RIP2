// Couleurs de RIP2. Règle absolue : joueur = cyan, ennemi = magenta.
// Les neutres (sol, grille, bordures) sont des gris sombres désaturés.

/** Index d'équipe utilisé partout dans la simulation et le rendu. */
export const TEAM_PLAYER = 0;
export const TEAM_ENEMY = 1;
export const TEAM_COUNT = 2;

/** Couleur de chaque équipe, indexée par TEAM_PLAYER / TEAM_ENEMY. */
export const TEAM_COLORS: readonly [string, string] = ['#00E5FF', '#FF2BD6'];

/** Noms affichés dans l'interface (français). */
export const TEAM_NAMES: readonly [string, string] = ['Cyan', 'Magenta'];

export const SCENE_COLORS = {
  /** Fond hors du champ de bataille. */
  background: '#05070a',
  /** Sol du champ de bataille. */
  ground: '#0b0f14',
  /** Lignes fines de la grille au sol. */
  gridMinor: '#121820',
  /** Lignes épaisses de la grille au sol (toutes les 10 cases). */
  gridMajor: '#19212c',
  /** Bordure du champ. */
  border: '#2b3542',
  /** Intensité (0-1) de la teinte des zones de déploiement au sol. */
  zoneTint: 0.035,
} as const;

/** Effets visuels du combat (projectiles, particules, Roi). Les teintes d'équipe restent cyan / magenta. */
export const EFFECT_COLORS = {
  /** Mélange vers le blanc de la couleur d'équipe pour les projectiles (0-1). */
  projectileWhiten: 0.45,
  /** Boulets et éclats d'explosion : gris clair neutre. */
  explosion: '#c8ced6',
  /** Halo du Roi : mélange vers le blanc de la couleur d'équipe (0-1) et opacité. */
  kingWhiten: 0.55,
  kingAuraAlpha: 0.16,
} as const;

/** Convertit « #RRGGBB » en composantes 0-1. */
export function hexToRgb01(hex: string): [number, number, number] {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m || m[1] === undefined) throw new Error(`Couleur invalide : ${hex}`);
  const v = parseInt(m[1], 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
