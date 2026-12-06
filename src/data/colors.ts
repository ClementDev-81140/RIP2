// Couleurs de RIP2. Règle absolue : joueur = magenta, ennemi = cyan (inversées à la demande du
// propriétaire, docs/RETOURS_COULEURS.md) ; l'interface (boutons, sélection, accents) est magenta,
// comme le joueur ; l'or est réservé à l'argent, aux pouvoirs du Commandement et aux erreurs.
// Les neutres (sol, grille, bordures) sont des gris sombres désaturés.
// Toutes les couleurs d'équipe dérivent de TEAM_COLORS : changer ces deux valeurs suffit.

/** Index d'équipe utilisé partout dans la simulation et le rendu. */
export const TEAM_PLAYER = 0;
export const TEAM_ENEMY = 1;
export const TEAM_COUNT = 2;

/** Couleur de chaque équipe, indexée par TEAM_PLAYER / TEAM_ENEMY : joueur magenta, ennemi cyan. */
export const TEAM_COLORS: readonly [string, string] = ['#FF2BD6', '#00E5FF'];

/** Noms affichés dans l'interface (français), en tête de phrase ou seuls (« Magenta : 120 »). */
export const TEAM_NAMES: readonly [string, string] = ['Magenta', 'Cyan'];

/** Convertit « #RRGGBB » en « r, g, b » (0-255), pour les rgba() du CSS et des calques. */
export function hexToRgbList(hex: string): string {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  if (!m || m[1] === undefined) throw new Error(`Couleur invalide : ${hex}`);
  const v = parseInt(m[1], 16);
  return `${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}`;
}

/** Couleur `hex` éclaircie vers le blanc (0 = telle quelle, 1 = blanc), en « r, g, b ». */
export function tintRgb(hex: string, whiten: number): string {
  const [r, g, b] = hexToRgbList(hex).split(', ').map(Number) as [number, number, number];
  const w = (c: number): number => Math.round(c + (255 - c) * whiten);
  return `${w(r)}, ${w(g)}, ${w(b)}`;
}

/** Couleur `hex` éclaircie vers le blanc, en « #RRGGBB ». */
export function tintHex(hex: string, whiten: number): string {
  return '#' + tintRgb(hex, whiten).split(', ').map((c) => Number(c).toString(16).padStart(2, '0').toUpperCase()).join('');
}

/** Luminance relative WCAG 2.x d'une couleur « #RRGGBB ». */
export function luminance(hex: string): number {
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = hexToRgb01(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Rapport de contraste WCAG entre deux couleurs « #RRGGBB » (1 à 21 ; AA texte normal : 4,5). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Couleur `hex` éclaircie vers le blanc, en rgba() d'opacité `alpha`. */
export function tint(hex: string, whiten: number, alpha: number): string {
  return `rgba(${tintRgb(hex, whiten)}, ${alpha})`;
}

const JOUEUR = TEAM_COLORS[TEAM_PLAYER];
const ENNEMI = TEAM_COLORS[TEAM_ENEMY];

/**
 * Couleurs de l'interface HTML, recopiées dans les variables CSS au démarrage par
 * src/ui/theme.ts (`--accent`, `--accent-clair`, `--texte-sur-accent`, `--joueur`, `--ennemi`,
 * `--or` et les versions `-rgb`). Le CSS garde les mêmes valeurs par défaut (vérifié par un test)
 * pour le tout premier affichage.
 */
export const UI_COLORS = {
  /**
   * Interface : menus, COMBATTRE, tuile choisie, boutons actifs, bordures, jauges, titres, survols,
   * focus clavier, options, succès. Magenta, comme l'armée du joueur. [RETOURS_COULEURS]
   */
  accent: JOUEUR,
  /** Accent éclairci : COMBATTRE survolé. */
  accentClair: tintHex(JOUEUR, 0.3),
  /** Texte posé sur un fond d'accent (COMBATTRE) : quasi noir, contraste WCAG AA vérifié par un test. */
  texteSurAccent: '#08060A',
  joueur: JOUEUR,
  ennemi: ENNEMI,
  /** Or : argent (or, prix, étoiles), pouvoirs du Commandement, alertes et erreurs. Jamais l'interface. */
  or: '#E6C86E',
} as const;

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

/** Calque de l'éditeur du Bac à sable : rectangle tracé, pinceau et gomme de l'armée ennemie. [Choix] */
export const EDITOR_COLORS = {
  /** Rectangle de terrain : contour clair neutre, fond teinté de la couleur du terrain. */
  terrain: 'rgba(230, 237, 245, 0.95)',
  terrainFondAlpha: 0.55,
  gomme: 'rgba(220, 226, 234, 0.95)',
  gommeFond: 'rgba(220, 226, 234, 0.18)',
  zoneJoueur: tint(JOUEUR, 0, 0.95),
  zoneJoueurFond: tint(JOUEUR, 0, 0.12),
  zoneEnnemie: tint(ENNEMI, 0, 0.95),
  zoneEnnemieFond: tint(ENNEMI, 0, 0.12),
  /** Aperçu du pinceau de l'armée ennemie : unités posées / refusées. */
  pinceau: tint(ENNEMI, 0, 0.55),
  refus: 'rgba(125, 138, 153, 0.6)',
} as const;

/** Calque de l'écran de préparation (pinceau, sélection, fantôme du collage). */
export const PREP_COLORS = {
  /** Contour du pinceau et unités fantômes : couleur du joueur. */
  pinceau: tint(JOUEUR, 0, 0.9),
  pinceauFond: tint(JOUEUR, 0, 0.08),
  fantome: tint(JOUEUR, 0, 0.45),
  /** Gomme et suppression : gris clair neutre (jamais de rouge) ; fond des unités qui seront retirées. */
  gomme: 'rgba(220, 226, 234, 0.95)',
  gommeFond: 'rgba(220, 226, 234, 0.35)',
  /** Sélection : blanc cassé neutre. */
  selection: 'rgba(230, 237, 245, 0.95)',
  selectionFond: 'rgba(230, 237, 245, 0.07)',
  /** Pinceau hors zone ou réserve vide. */
  interdit: 'rgba(125, 138, 153, 0.8)',
  /** Ordres par groupe : flèche du trajet (couleur du joueur éclaircie), étiquette (fond sombre, texte clair). */
  groupe: tint(JOUEUR, 0.4, 0.95),
  groupeFaible: tint(JOUEUR, 0.4, 0.45),
  groupeChoisi: 'rgba(238, 243, 248, 1)',
  etiquetteFond: 'rgba(9, 13, 19, 0.88)',
  etiquetteTexte: '#eef3f8',
  /** Poignées de la flèche (milieu : courber ; pointe : destination). */
  poignee: 'rgba(255, 210, 90, 1)',
  poigneeFond: 'rgba(9, 13, 19, 0.9)',
} as const;

/**
 * Calque du Commandement : groupes et destination de l'armée du joueur (sa couleur éclaircie),
 * zone d'un pouvoir visé (doré neutre, ni l'une ni l'autre équipe).
 */
export const COMMAND_COLORS = {
  groupe: tint(JOUEUR, 0.45, 0.95),
  destination: tint(JOUEUR, 0.45, 0.95),
  destinationFond: tint(JOUEUR, 0.45, 0.2),
  /** Trace d'un ordre ALLER ICI (l'opacité est ajoutée au dessin). */
  allerRgb: tintRgb(JOUEUR, 0.45),
  pouvoir: 'rgba(255, 220, 120, 0.95)',
  pouvoirFond: 'rgba(255, 220, 120, 0.14)',
  /** Trace d'un pouvoir lancé (l'opacité est ajoutée au dessin). */
  pouvoirRgb: '255, 220, 120',
} as const;

/** Effets visuels du combat (projectiles, particules, Roi). Les teintes d'équipe suivent TEAM_COLORS. */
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
