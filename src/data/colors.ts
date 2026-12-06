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
  /**
   * Fond hors du champ de bataille : gris moyen, nettement plus clair que le sol, pour que la limite
   * du champ se lise d'un coup d'œil (observation des captures de référence, docs/OBSERVATIONS.md).
   */
  background: '#262b32',
  /** Sol du champ de bataille (sombre, sous les unités). */
  ground: '#0a0d12',
  /** Lignes fines de la grille au sol. */
  gridMinor: '#121820',
  /** Lignes épaisses de la grille au sol (toutes les 10 cases). */
  gridMajor: '#19212c',
  /** Bordure du champ. */
  border: '#4a5563',
  /** Intensité (0-1) de la teinte des zones de déploiement au sol. */
  zoneTint: 0.035,
  /** Zones de déploiement en rectangles (préparation) : teinte du fond et intensité de la bordure. */
  zoneFill: 0.07,
  zoneBorder: 0.6,
  /** Intensité des zones pendant le combat (fraction de celle de la préparation). */
  zoneCombat: 0.3,
} as const;

/**
 * Terrain : gris et teintes sombres désaturées (jamais de bleu ni de rouge d'équipe). [Choix]
 * Murs et portes de ville portent un liseré de la couleur du propriétaire ; le reste est neutre.
 */
export const WALL_COLORS = {
  mur: '#59626e',
  porte: '#3f4650',
  /** Bâtiment : bloc clair, plus haut qu'un mur, indestructible. */
  batiment: '#7a7f86',
  /** Rocher : gris brun, plus bas. */
  roc: '#4d4a45',
  /** Rivière : ardoise très sombre, à plat (infranchissable à pied, les tirs passent). */
  eau: '#1b2a30',
  /** Pont : planches grises, à peine surélevées. */
  pont: '#5b5650',
  /** Bloc détruit : gravats sombres. */
  gravats: '#1d232b',
  /** Intensité du liseré d'équipe sur le dessus des blocs (0-1). */
  lisere: 0.16,
  /** Hauteur d'un bloc en vue 3D (unités de monde). */
  hauteur: 1.6,
  /** Hauteur relative par type, dans l'ordre de WALL_TYPES : mur, porte, bâtiment, rocher, eau, pont. */
  hauteurs: [1, 1, 1.9, 0.7, 0.03, 0.08],
} as const;

/** Calque de l'éditeur du Bac à sable : rectangle tracé, pinceau et gomme de l'armée magenta. [Choix] */
export const EDITOR_COLORS = {
  /** Rectangle de terrain : contour clair neutre, fond teinté de la couleur du terrain. */
  terrain: 'rgba(230, 237, 245, 0.95)',
  terrainFondAlpha: 0.55,
  gomme: 'rgba(220, 226, 234, 0.95)',
  gommeFond: 'rgba(220, 226, 234, 0.18)',
  zoneJoueur: 'rgba(0, 229, 255, 0.95)',
  zoneJoueurFond: 'rgba(0, 229, 255, 0.12)',
  zoneEnnemie: 'rgba(255, 43, 214, 0.95)',
  zoneEnnemieFond: 'rgba(255, 43, 214, 0.12)',
  /** Aperçu du pinceau magenta : unités posées / refusées. */
  pinceau: 'rgba(255, 43, 214, 0.55)',
  refus: 'rgba(125, 138, 153, 0.6)',
} as const;

/** Calque de l'écran de préparation (pinceau, sélection, fantôme du collage). */
export const PREP_COLORS = {
  /** Contour du pinceau et unités fantômes : cyan (couleur du joueur). */
  pinceau: 'rgba(0, 229, 255, 0.9)',
  pinceauFond: 'rgba(0, 229, 255, 0.08)',
  fantome: 'rgba(0, 229, 255, 0.45)',
  /** Gomme et suppression : gris clair neutre (jamais de rouge) ; fond des unités qui seront retirées. */
  gomme: 'rgba(220, 226, 234, 0.95)',
  gommeFond: 'rgba(220, 226, 234, 0.35)',
  /** Sélection : blanc cassé neutre. */
  selection: 'rgba(230, 237, 245, 0.95)',
  selectionFond: 'rgba(230, 237, 245, 0.07)',
  /** Pinceau hors zone ou réserve vide. */
  interdit: 'rgba(125, 138, 153, 0.8)',
  /** Ordres par groupe : flèche du trajet (cyan éclairci), étiquette (fond sombre, texte clair). */
  groupe: 'rgba(150, 242, 255, 0.95)',
  groupeFaible: 'rgba(150, 242, 255, 0.45)',
  groupeChoisi: 'rgba(238, 243, 248, 1)',
  etiquetteFond: 'rgba(9, 13, 19, 0.88)',
  etiquetteTexte: '#eef3f8',
  /** Poignées de la flèche (milieu : courber ; pointe : destination). */
  poignee: 'rgba(255, 210, 90, 1)',
  poigneeFond: 'rgba(9, 13, 19, 0.9)',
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
