// Bac à sable (cahier §8) : éditeur de niveaux, réglages, clés de stockage propres au mode.
// Le Bac à sable n'utilise que ses propres clés : ni la sauvegarde de campagne, ni le progrès des
// autres modes.
import type { OrderId } from './combat.ts';
import type { EnemyBlock, Zone } from './prep.ts';
import type { ShapeId } from './units.ts';
import type { WallType } from './terrain.ts';

export const BACASABLE = {
  /** En-tête des fichiers exportés (le fichier dit ce qu'il est et sa version). */
  format: 'rip2-niveau',
  version: 1,
  /** Graine fixe des batailles du Bac à sable : même niveau + mêmes armées = même bataille. */
  graine: 80_101,
  /** Taille du champ (unités de monde), bornes comprises ; le champ est toujours centré sur 0. */
  champMin: { largeur: 40, hauteur: 30 },
  champMax: { largeur: 280, hauteur: 240 },
  /** Pas des réglages de taille du champ (multiple de la case de terrain). */
  champPas: 4,
  /** Côté minimal d'une zone de déploiement. */
  zoneMin: 4,
  /** Rectangles de terrain au plus. */
  terrainMax: 400,
  /** Unités au plus par armée (armée ennemie de départ et chaque vague comprises pour le magenta). */
  unitesMax: 30_000,
  /** Niveaux enregistrés au plus. */
  niveauxMax: 40,
  /** Taille maximale d'un fichier importé (caractères). */
  fichierMax: 2_000_000,
  /** Longueur maximale du nom d'un niveau. */
  nomMax: 40,
  /** Chronomètre (s). */
  dureeDefaut: 180,
  dureeMin: 10,
  dureeMax: 3600,
  /** Pinceau de l'armée magenta : unités par coup (défaut, bornes). */
  pinceauDefaut: 40,
  pinceauMin: 1,
  pinceauMax: 1000,
  /** Formes utilisables avant toute rencontre (la première troupe de la campagne). */
  formesDepart: ['cercle'] as readonly ShapeId[],
} as const;

export const BACASABLE_STOCKAGE = {
  /** Niveaux enregistrés (par nom). */
  cleNiveaux: 'rip2.bacasable.niveaux.v1',
  /** Niveau en cours d'édition, enregistré à chaque modification. */
  cleBrouillon: 'rip2.bacasable.brouillon.v1',
  /** Formes rencontrées dans les autres modes (déblocage des unités). */
  cleRencontres: 'rip2.bacasable.rencontres.v1',
  /** Brouillon de formation de la préparation (armée cyan). */
  cleBrouillonFormation: 'rip2.preparation.bacasable.v1',
} as const;

/** Outils de l'éditeur : peinture d'un type de terrain, gomme du terrain, zones, armée magenta, vue. */
export type EditorTool = WallType | 'gommeTerrain' | 'zoneJoueur' | 'zoneEnnemie' | 'ennemi' | 'gommeEnnemi' | 'vue';

export interface EditorToolDef {
  readonly id: EditorTool;
  readonly nom: string;
  readonly aide: string;
}

/** Ordre et textes des outils de l'éditeur (le terrain d'abord, puis les zones et l'armée magenta). */
export const EDITOR_TOOLS: readonly EditorToolDef[] = [
  { id: 'vue', nom: 'Vue', aide: 'Glisser pour déplacer la vue' },
  { id: 'mur', nom: 'Mur', aide: 'Fortification destructible de l’armée magenta : glisser un rectangle' },
  { id: 'porte', nom: 'Porte', aide: 'Porte de ville (s’ouvre pour l’armée magenta) : glisser un rectangle' },
  { id: 'batiment', nom: 'Bâtiment', aide: 'Obstacle indestructible qui arrête aussi les tirs : glisser un rectangle' },
  { id: 'roc', nom: 'Roc', aide: 'Rocher indestructible : glisser un rectangle' },
  { id: 'eau', nom: 'Rivière', aide: 'Eau infranchissable à pied (on tire par-dessus) : glisser un rectangle' },
  { id: 'pont', nom: 'Pont', aide: 'Passage praticable posé sur l’eau : glisser un rectangle' },
  { id: 'gommeTerrain', nom: 'Gomme terrain', aide: 'Glisser un rectangle : le terrain dessous est retiré' },
  { id: 'zoneJoueur', nom: 'Zone cyan', aide: 'Glisser la zone de déploiement cyan' },
  { id: 'zoneEnnemie', nom: 'Zone magenta', aide: 'Glisser la zone de déploiement magenta' },
  { id: 'ennemi', nom: 'Pinceau magenta', aide: 'Peindre l’armée magenta dans sa zone' },
  { id: 'gommeEnnemi', nom: 'Gomme magenta', aide: 'Retirer des unités magenta' },
];

/** Niveau de départ du Bac à sable (et « Nouveau niveau ») : champ par défaut, deux petites armées de Cercles. */
export interface SandboxDefaults {
  readonly nom: string;
  readonly ordre: OrderId;
  readonly champ: Zone;
  readonly zoneJoueur: Zone;
  readonly zoneEnnemie: Zone;
  readonly blocs: readonly EnemyBlock[];
  readonly blocsJoueur: readonly EnemyBlock[];
}

export const NIVEAU_DEPART: SandboxDefaults = {
  nom: 'Mon niveau',
  ordre: 'marche',
  champ: { minX: -50, minY: -38, maxX: 50, maxY: 38 },
  zoneJoueur: { minX: -44, minY: -32, maxX: -12, maxY: 32 },
  zoneEnnemie: { minX: 12, minY: -32, maxX: 44, maxY: 32 },
  blocs: [{ forme: 'cercle', x: 26, y: 0, profondeur: 6, largeur: 20 }],
  blocsJoueur: [{ forme: 'cercle', x: -26, y: 0, profondeur: 6, largeur: 20 }],
};
