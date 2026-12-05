// Les 8 formes de RIP2. L'index dans UNITS est le « type » stocké dans la simulation.
// Statistiques : cahier des charges §3 [Fans, données de la démo]. Les champs marqués [Choix]
// sont des décisions RIP2 faute d'information (à corriger via docs/OBSERVATIONS.md).

export type ShapeId =
  | 'cercle'
  | 'carre'
  | 'triangle'
  | 'losange'
  | 'pentagone'
  | 'hexagone'
  | 'cerfVolant'
  | 'chevron';

/** Nature des dégâts infligés : sert aux résistances (« subit x… »). */
export type DamageType = 'melee' | 'fleche' | 'cavalerie' | 'explosif' | 'carreau';
export const DAMAGE_TYPES: readonly DamageType[] = ['melee', 'fleche', 'cavalerie', 'explosif', 'carreau'];

/** Catégorie : « grosses unités » = lourd + élite. */
export type Category = 'base' | 'lourd' | 'elite';

/**
 * Manière d'attaquer :
 * - melee : coup direct sur la cible ;
 * - zoneMelee : coup qui touche tous les ennemis autour de la cible (Hexagone) ;
 * - fleche : projectile simulé qui touche l'ennemi le plus proche du point d'impact ;
 * - boulet : projectile simulé qui explose (dégâts de zone) ;
 * - carreau : projectile rapide et rectiligne qui traverse plusieurs ennemis.
 */
export type AttackKind = 'melee' | 'zoneMelee' | 'fleche' | 'boulet' | 'carreau';

export interface UnitDef {
  readonly id: ShapeId;
  /** Nom affiché. */
  readonly nom: string;
  /** Rôle (cahier des charges §3). */
  readonly role: string;
  /** Coût en or. */
  readonly or: number;
  /** Points de vie. */
  readonly pv: number;
  /** Dégâts par attaque. */
  readonly degats: number;
  /** Secondes entre deux attaques. */
  readonly intervalle: number;
  /** Portée, mesurée de bord à bord (unités de monde). */
  readonly portee: number;
  /** Vitesse « cahier » (3 ou 5), convertie par MOVEMENT.echelleVitesse. */
  readonly vitesse: number;
  readonly categorie: Category;
  readonly typeDegats: DamageType;
  readonly attaque: AttackKind;
  /** Rayon des dégâts de zone (0 = aucun). [Choix] */
  readonly rayonZone: number;
  /** Nombre maximal d'ennemis traversés par un carreau (0 = non perçant). [Choix] */
  readonly perforation: number;
  /** Multiplicateurs de dégâts infligés selon la forme ou la catégorie visée. */
  readonly bonusContre: Readonly<Partial<Record<ShapeId | Category, number>>>;
  /** Multiplicateur contre les structures (bâtiments : étapes suivantes). */
  readonly bonusStructures: number;
  /** Multiplicateurs de dégâts subis selon leur nature. */
  readonly subit: Readonly<Partial<Record<DamageType, number>>>;
  /** Peut charger (bonus au premier coup après une course). */
  readonly charge: boolean;
  /** Seul le Cercle peut devenir Roi. */
  readonly peutEtreRoi: boolean;
  /** Capacité de départ (avant l'arbre de compétences). */
  readonly capaciteDepart: number;
  /** Rayon de collision en unités de monde (1 unité ≈ un pas de soldat). [Choix] */
  readonly rayon: number;
  /** Hauteur du prisme en vue 3D. [Choix] */
  readonly hauteur: number;
  /** Masse relative pour la poussée : les gros poussent les petits. [Choix] */
  readonly masse: number;
}

export const UNITS: readonly UnitDef[] = [
  {
    id: 'cercle', nom: 'Cercle', role: 'infanterie',
    or: 1, pv: 10, degats: 4, intervalle: 0.7, portee: 0.75, vitesse: 3,
    categorie: 'base', typeDegats: 'melee', attaque: 'melee', rayonZone: 0, perforation: 0,
    bonusContre: {}, bonusStructures: 1, subit: {},
    charge: false, peutEtreRoi: true, capaciteDepart: 100,
    rayon: 0.4, hauteur: 0.35, masse: 1,
  },
  {
    id: 'carre', nom: 'Carré', role: 'mur',
    or: 3, pv: 28, degats: 6, intervalle: 0.9, portee: 1.5, vitesse: 3,
    categorie: 'base', typeDegats: 'melee', attaque: 'melee', rayonZone: 0, perforation: 0,
    bonusContre: { losange: 1.5 }, bonusStructures: 1, subit: { fleche: 0.7, cavalerie: 0.35 },
    charge: false, peutEtreRoi: false, capaciteDepart: 50,
    rayon: 0.45, hauteur: 0.45, masse: 2,
  },
  {
    id: 'triangle', nom: 'Triangle', role: 'archer',
    or: 3, pv: 12, degats: 7, intervalle: 2.47, portee: 16.5, vitesse: 3,
    categorie: 'base', typeDegats: 'fleche', attaque: 'fleche', rayonZone: 0, perforation: 0,
    bonusContre: { carre: 1.75 }, bonusStructures: 1, subit: {},
    charge: false, peutEtreRoi: false, capaciteDepart: 50,
    rayon: 0.42, hauteur: 0.35, masse: 1,
  },
  {
    id: 'losange', nom: 'Losange', role: 'cavalerie',
    or: 5, pv: 40, degats: 11, intervalle: 1.15, portee: 1.4, vitesse: 5,
    categorie: 'base', typeDegats: 'cavalerie', attaque: 'melee', rayonZone: 0, perforation: 0,
    bonusContre: { triangle: 1.5 }, bonusStructures: 1, subit: { fleche: 0.55 },
    charge: true, peutEtreRoi: false, capaciteDepart: 20,
    rayon: 0.5, hauteur: 0.4, masse: 2.5,
  },
  {
    id: 'pentagone', nom: 'Pentagone', role: 'artillerie',
    or: 300, pv: 200, degats: 10, intervalle: 6.3, portee: 40, vitesse: 3,
    categorie: 'lourd', typeDegats: 'explosif', attaque: 'boulet', rayonZone: 2.5, perforation: 0,
    bonusContre: {}, bonusStructures: 3, subit: {},
    charge: false, peutEtreRoi: false, capaciteDepart: 2,
    rayon: 0.9, hauteur: 0.6, masse: 8,
  },
  {
    id: 'hexagone', nom: 'Hexagone', role: 'colosse',
    or: 300, pv: 1800, degats: 14, intervalle: 1.2, portee: 4.5, vitesse: 3,
    categorie: 'lourd', typeDegats: 'melee', attaque: 'zoneMelee', rayonZone: 2, perforation: 0,
    bonusContre: {}, bonusStructures: 1,
    subit: { melee: 0.8, fleche: 0.3, explosif: 0.5, cavalerie: 0.3, carreau: 1.2 },
    charge: false, peutEtreRoi: false, capaciteDepart: 4,
    rayon: 1.1, hauteur: 0.9, masse: 20,
  },
  {
    id: 'cerfVolant', nom: 'Cerf-volant', role: 'cavalerie lourde',
    or: 300, pv: 800, degats: 30, intervalle: 0.6, portee: 3.8, vitesse: 5,
    categorie: 'lourd', typeDegats: 'cavalerie', attaque: 'melee', rayonZone: 0, perforation: 0,
    bonusContre: {}, bonusStructures: 2, subit: { fleche: 0.5, carreau: 0.42 },
    charge: true, peutEtreRoi: false, capaciteDepart: 4,
    rayon: 0.8, hauteur: 0.6, masse: 10,
  },
  {
    id: 'chevron', nom: 'Chevron', role: "baliste d'élite",
    or: 1000, pv: 2400, degats: 400, intervalle: 2.1, portee: 33, vitesse: 3,
    categorie: 'elite', typeDegats: 'carreau', attaque: 'carreau', rayonZone: 0, perforation: 6,
    bonusContre: { lourd: 1.5, elite: 1.5 }, bonusStructures: 1, subit: {},
    charge: false, peutEtreRoi: false, capaciteDepart: 1,
    rayon: 1.0, hauteur: 0.7, masse: 15,
  },
];

export const KIND_COUNT = UNITS.length;

/** Plus grand rayon de collision : dimensionne les grilles spatiales. */
export const MAX_UNIT_RADIUS = UNITS.reduce((m, u) => Math.max(m, u.rayon), 0);

export function kindIndex(id: ShapeId): number {
  const i = UNITS.findIndex((u) => u.id === id);
  if (i < 0) throw new Error(`Forme inconnue : ${id}`);
  return i;
}

/** Multiplicateur infligé par `att` à `def` (bonus de l'attaquant × résistance du défenseur). */
export function damageMultiplier(att: UnitDef, def: UnitDef): number {
  const bonus = att.bonusContre[def.id] ?? att.bonusContre[def.categorie] ?? 1;
  const resist = def.subit[att.typeDegats] ?? 1;
  return bonus * resist;
}

/** Table précalculée : DAMAGE_MULT[att * KIND_COUNT + def]. */
export const DAMAGE_MULT: Float32Array = (() => {
  const t = new Float32Array(KIND_COUNT * KIND_COUNT);
  for (let a = 0; a < KIND_COUNT; a++) {
    for (let d = 0; d < KIND_COUNT; d++) t[a * KIND_COUNT + d] = damageMultiplier(UNITS[a]!, UNITS[d]!);
  }
  return t;
})();

/** Paramètres de déplacement. [Choix] */
export const MOVEMENT = {
  /** Unités de monde par seconde pour 1 point de « vitesse cahier ». */
  echelleVitesse: 0.6,
  /** Réactivité de la vitesse (1/s) : plus grand = accélération plus vive. */
  acceleration: 6,
  /** Fraction du chevauchement corrigée à chaque passe (0-1). */
  raideurSeparation: 0.6,
  /** Passes de séparation par tick (plus = foules moins compressibles, plus coûteux). */
  passesSeparation: 2,
} as const;
