// Arbre de compétences (cahier des charges §7) : 62 nœuds, racine `circles` comprise.
// Coûts, prérequis et effets : [Fans, démo]. Les paramètres chiffrés absents du cahier
// (durées, rayons, dégâts des barils…) sont des [Choix] RIP2, réunis dans EFFETS.
import type { ShapeId } from './units.ts';

export type SkillBranch = 'racine' | 'economie' | 'cercle' | 'carre' | 'triangle' | 'losange';

export const BRANCH_NAMES: Readonly<Record<SkillBranch, string>> = {
  racine: 'Origine',
  economie: 'Économie',
  cercle: 'Cercle et Roi',
  carre: 'Carré et Hexagone',
  triangle: 'Triangle, Pentagone, Chevron',
  losange: 'Losange et Cerf-volant',
};

/**
 * Effets sans objet pour une armée ennemie (économie, effectifs, déblocages, Roi, mitose : la
 * capacité des vagues n'en tient pas compte). Une amélioration ennemie ne doit en avoir aucun.
 */
export const EFFETS_HORS_ENNEMI: readonly string[] = ['aucun', 'or', 'orMaitrise', 'primes', 'reserves', 'capacite', 'debloque', 'roi', 'mitose'];

/** Paramètres chiffrés des effets. [Fans] sauf mention [Choix]. */
export const EFFETS = {
  /** e_chest : or des batailles. */
  tresor: 0.1,
  /** e_mastery : or en plus sur les niveaux MAÎTRISÉS (3 étoiles). */
  maitrise: 0.2,
  /** e_bounties : or par unité lourde ou d'élite ennemie tuée. */
  primes: 10,
  /** a_arms : cadence par type d'unité présent au début de la bataille. */
  armesCombinees: 0.05,
  /** a_reserves : part de l'armée (en nombre d'unités) gardée en réserve, fenêtre de déploiement (s). */
  reserves: { fraction: 0.25, duree: 30 },
  /** c_voice : rayon de l'aura du Roi. */
  voix: 2,
  /** c_kingsarmor : dégâts subis par le Roi (-90 %). */
  armureRoi: 0.1,
  /** c_blades / c_blades2. */
  lames: 0.1,
  lames2: 0.5,
  /** c_latch : ralentit lourds et élites touchés par un Cercle ; durée [Choix]. */
  agrippement: { ralentit: 0.25, duree: 1 },
  /** c_mitosis : chance qu'un Cercle tombé se divise (les Cercles issus d'une mitose ne se divisent plus [Choix]). */
  mitose: 0.15,
  /** c_kegs : chance qu'un Cercle tombé explose ; dégâts explosifs et rayon [Choix]. */
  barils: { chance: 0.06, degats: 20, rayon: 2 },
  /** s_pikes. */
  piques: 0.25,
  /** s_wall : par Carré voisin (bord à bord ≤ `ecart` [Choix]), plafond. */
  murBoucliers: { parVoisin: 0.04, max: 0.32, ecart: 0.6 },
  /** s_thorns : part des dégâts de mêlée renvoyée à l'attaquant. */
  epines: 0.5,
  /** s_pavise / s_pavise2 : projectiles bloqués. */
  pavois: 1,
  pavois2: 2,
  /** s_mail. */
  mailles: 0.25,
  /** h_plate, h_wide. */
  plaques: 0.3,
  chocLarge: 0.25,
  /** h_bastion : rayon [Choix] et réduction des dégâts subis par les alliés proches. */
  bastion: { rayon: 5, reduction: 0.25 },
  /** t_rapid / t_rapid2 (cadence). */
  tirRapide: 0.1,
  tirRapide2: 0.15,
  /** t_barbed. */
  barbelees: { ralentit: 0.25, duree: 2 },
  /** t_longbows. */
  arcsLongs: 0.15,
  /** t_pierce : 2e cible à 10 % des dégâts, cherchée autour du point d'impact [Choix : rayon]. */
  percantes: { fraction: 0.1, rayon: 1.5 },
  /** t_fire : brûlure [Choix : dégâts par seconde et durée, non cumulable]. */
  brulure: { dps: 1, duree: 3 },
  /** p_longguns, p_splash. */
  longsCanons: 0.2,
  grandeExplosion: 0.15,
  /** d_sabres / d_sabres2. */
  sabres: 0.1,
  sabres2: 0.5,
  /** d_blooded : cadence après un coup de charge. */
  bapteme: { cadence: 2, duree: 4 },
  /**
   * d_lance [Choix] : la première charge reste active pendant `coups` coups (plus longue),
   * dégâts de charge × `degats` et recul × `recul` (plus forte).
   */
  lance: { coups: 2, degats: 1.5, recul: 1.5 },
  /** k_mounts. */
  montures: 0.7,
  /** k_dread : rayon [Choix] ; les ennemis proches attaquent 40 % moins vite. */
  effroi: { rayon: 5, ralentit: 0.4 },
} as const;

/** Un effet d'un nœud (interprété par src/progress/mods.ts et src/progress/economy.ts). */
export type SkillEffect =
  | { readonly type: 'aucun' }
  | { readonly type: 'debloque'; readonly forme: ShapeId }
  | { readonly type: 'capacite'; readonly forme: ShapeId; readonly plus: number }
  | { readonly type: 'roi' }
  | { readonly type: 'stat'; readonly stat: 'pv' | 'degats' | 'cadence' | 'portee' | 'zone'; readonly forme: ShapeId; readonly bonus: number }
  | { readonly type: 'or'; readonly bonus: number }
  | { readonly type: 'orMaitrise'; readonly bonus: number }
  | { readonly type: 'primes'; readonly or: number }
  | { readonly type: 'armesCombinees'; readonly parType: number }
  | { readonly type: 'reserves'; readonly fraction: number }
  | { readonly type: 'auraRoi'; readonly mult: number }
  | { readonly type: 'armureRoi'; readonly subit: number }
  | { readonly type: 'agrippement'; readonly forme: ShapeId; readonly ralentit: number }
  | { readonly type: 'mitose'; readonly chance: number }
  | { readonly type: 'barils'; readonly chance: number }
  | { readonly type: 'murBoucliers'; readonly forme: ShapeId; readonly parVoisin: number }
  | { readonly type: 'epines'; readonly forme: ShapeId; readonly renvoi: number }
  | { readonly type: 'pavois'; readonly forme: ShapeId; readonly charges: number }
  | { readonly type: 'bastion'; readonly forme: ShapeId; readonly reduction: number }
  | { readonly type: 'barbelees'; readonly forme: ShapeId; readonly ralentit: number }
  | { readonly type: 'percantes'; readonly forme: ShapeId; readonly fraction: number }
  | { readonly type: 'brulure'; readonly forme: ShapeId; readonly dps: number }
  | { readonly type: 'bapteme'; readonly forme: ShapeId; readonly cadence: number }
  | { readonly type: 'lance'; readonly forme: ShapeId; readonly coups: number }
  | { readonly type: 'effroi'; readonly forme: ShapeId; readonly ralentit: number };

export interface SkillDef {
  readonly id: string;
  readonly nom: string;
  readonly cout: number;
  /** Nœud parent (un seul : l'arbre est un vrai arbre). null pour la racine. */
  readonly prerequis: string | null;
  readonly branche: SkillBranch;
  /** Description affichée. */
  readonly effet: string;
  readonly effets: readonly SkillEffect[];
}

const E = EFFETS;
const pct = (v: number): string => `${Math.round(v * 100)} %`;

export const SKILLS: readonly SkillDef[] = [
  // ---------------------------------------------------------------- racine
  { id: 'circles', nom: 'Cercles', cout: 0, prerequis: null, branche: 'racine', effet: 'Votre première troupe : des Cercles.', effets: [{ type: 'aucun' }] },

  // ---------------------------------------------------------------- économie
  { id: 'e_chest', nom: 'Trésor de guerre', cout: 150, prerequis: 'circles', branche: 'economie', effet: `+${pct(E.tresor)} d'or des batailles.`, effets: [{ type: 'or', bonus: E.tresor }] },
  { id: 'e_mastery', nom: 'Maîtrise', cout: 260, prerequis: 'e_chest', branche: 'economie', effet: `+${pct(E.maitrise)} d'or sur les niveaux MAÎTRISÉS (3 étoiles).`, effets: [{ type: 'orMaitrise', bonus: E.maitrise }] },
  { id: 'e_bounties', nom: 'Primes', cout: 700, prerequis: 'e_mastery', branche: 'economie', effet: `+${E.primes} or par unité lourde ou d'élite ennemie tuée.`, effets: [{ type: 'primes', or: E.primes }] },
  { id: 'a_arms', nom: 'Armes combinées', cout: 900, prerequis: 'e_chest', branche: 'economie', effet: `+${pct(E.armesCombinees)} de cadence par type d'unité présent dans l'armée.`, effets: [{ type: 'armesCombinees', parType: E.armesCombinees }] },
  { id: 'a_reserves', nom: 'Réserves', cout: 450, prerequis: 'a_arms', branche: 'economie', effet: `Garder jusqu'à ${pct(E.reserves.fraction)} de l'armée en réserve, à déployer dans les ${E.reserves.duree} premières secondes.`, effets: [{ type: 'reserves', fraction: E.reserves.fraction }] },

  // ---------------------------------------------------------------- Cercle et Roi
  { id: 'ccap1', nom: 'Effectifs I', cout: 40, prerequis: 'circles', branche: 'cercle', effet: '+300 Cercles de capacité.', effets: [{ type: 'capacite', forme: 'cercle', plus: 300 }] },
  { id: 'ccap2', nom: 'Effectifs II', cout: 250, prerequis: 'ccap1', branche: 'cercle', effet: '+600 Cercles de capacité.', effets: [{ type: 'capacite', forme: 'cercle', plus: 600 }] },
  { id: 'ccap3', nom: 'Effectifs III', cout: 1050, prerequis: 'ccap2', branche: 'cercle', effet: '+1 100 Cercles de capacité.', effets: [{ type: 'capacite', forme: 'cercle', plus: 1100 }] },
  { id: 'c_general', nom: 'Le Roi', cout: 160, prerequis: 'ccap1', branche: 'cercle', effet: 'Double-clic sur un Cercle en préparation pour le couronner : 10x PV et dégâts, alliés proches plus rapides au combat.', effets: [{ type: 'roi' }] },
  { id: 'c_voice', nom: 'Voix de commandement', cout: 200, prerequis: 'c_general', branche: 'cercle', effet: `Rayon de l'aura du Roi x${E.voix}.`, effets: [{ type: 'auraRoi', mult: E.voix }] },
  { id: 'c_kingsarmor', nom: 'Armure royale', cout: 450, prerequis: 'c_general', branche: 'cercle', effet: `Le Roi subit -${pct(1 - E.armureRoi)} de dégâts.`, effets: [{ type: 'armureRoi', subit: E.armureRoi }] },
  { id: 'c_blades', nom: 'Lames vives I', cout: 40, prerequis: 'circles', branche: 'cercle', effet: `Cercles : +${pct(E.lames)} d'attaque.`, effets: [{ type: 'stat', stat: 'degats', forme: 'cercle', bonus: E.lames }] },
  { id: 'c_blades2', nom: 'Lames vives II', cout: 700, prerequis: 'c_blades', branche: 'cercle', effet: `Cercles : +${pct(E.lames2)} de cadence.`, effets: [{ type: 'stat', stat: 'cadence', forme: 'cercle', bonus: E.lames2 }] },
  { id: 'c_latch', nom: 'Agrippement', cout: 250, prerequis: 'ccap2', branche: 'cercle', effet: `Les Cercles ralentissent de ${pct(E.agrippement.ralentit)} les unités lourdes et d'élite qu'ils frappent.`, effets: [{ type: 'agrippement', forme: 'cercle', ralentit: E.agrippement.ralentit }] },
  { id: 'c_mitosis', nom: 'Mitose', cout: 300, prerequis: 'ccap2', branche: 'cercle', effet: `${pct(E.mitose)} de chances qu'un Cercle tombé se divise en deux.`, effets: [{ type: 'mitose', chance: E.mitose }] },
  { id: 'c_kegs', nom: 'Barils de poudre', cout: 350, prerequis: 'c_mitosis', branche: 'cercle', effet: `${pct(E.barils.chance)} de chances qu'un Cercle tombé explose (${E.barils.degats} dégâts explosifs autour de lui).`, effets: [{ type: 'barils', chance: E.barils.chance }] },

  // ---------------------------------------------------------------- Carré et Hexagone
  { id: 'squares', nom: 'Carrés', cout: 5, prerequis: 'circles', branche: 'carre', effet: 'Débloque le recrutement des Carrés.', effets: [{ type: 'debloque', forme: 'carre' }] },
  { id: 'scap1', nom: 'Carrés : effectifs I', cout: 40, prerequis: 'squares', branche: 'carre', effet: '+100 Carrés de capacité.', effets: [{ type: 'capacite', forme: 'carre', plus: 100 }] },
  { id: 'scap2', nom: 'Carrés : effectifs II', cout: 240, prerequis: 'scap1', branche: 'carre', effet: '+200 Carrés de capacité.', effets: [{ type: 'capacite', forme: 'carre', plus: 200 }] },
  { id: 'scap3', nom: 'Carrés : effectifs III', cout: 1150, prerequis: 'scap2', branche: 'carre', effet: '+350 Carrés de capacité.', effets: [{ type: 'capacite', forme: 'carre', plus: 350 }] },
  { id: 's_pikes', nom: 'Longues piques', cout: 40, prerequis: 'squares', branche: 'carre', effet: `Carrés : +${pct(E.piques)} de portée.`, effets: [{ type: 'stat', stat: 'portee', forme: 'carre', bonus: E.piques }] },
  { id: 's_wall', nom: 'Mur de boucliers', cout: 200, prerequis: 'scap1', branche: 'carre', effet: `Carrés : -${pct(E.murBoucliers.parVoisin)} de dégâts subis par Carré voisin, au plus -${pct(E.murBoucliers.max)}.`, effets: [{ type: 'murBoucliers', forme: 'carre', parVoisin: E.murBoucliers.parVoisin }] },
  { id: 's_thorns', nom: 'Épines', cout: 400, prerequis: 's_wall', branche: 'carre', effet: `Carrés : renvoient ${pct(E.epines)} des dégâts de mêlée subis.`, effets: [{ type: 'epines', forme: 'carre', renvoi: E.epines }] },
  { id: 's_pavise', nom: 'Pavois I', cout: 450, prerequis: 'scap1', branche: 'carre', effet: 'Carrés : le premier projectile reçu est bloqué.', effets: [{ type: 'pavois', forme: 'carre', charges: E.pavois }] },
  { id: 's_pavise2', nom: 'Pavois II', cout: 900, prerequis: 's_pavise', branche: 'carre', effet: 'Carrés : les deux premiers projectiles reçus sont bloqués.', effets: [{ type: 'pavois', forme: 'carre', charges: E.pavois2 }] },
  { id: 's_mail', nom: 'Cotte de mailles', cout: 450, prerequis: 'scap2', branche: 'carre', effet: `Carrés : +${pct(E.mailles)} de PV.`, effets: [{ type: 'stat', stat: 'pv', forme: 'carre', bonus: E.mailles }] },
  { id: 'hexagons', nom: 'Hexagones', cout: 350, prerequis: 'scap2', branche: 'carre', effet: 'Débloque le recrutement des Hexagones.', effets: [{ type: 'debloque', forme: 'hexagone' }] },
  { id: 'hcap1', nom: 'Hexagones : effectifs I', cout: 700, prerequis: 'hexagons', branche: 'carre', effet: '+6 Hexagones de capacité.', effets: [{ type: 'capacite', forme: 'hexagone', plus: 6 }] },
  { id: 'hcap2', nom: 'Hexagones : effectifs II', cout: 1500, prerequis: 'hcap1', branche: 'carre', effet: '+10 Hexagones de capacité.', effets: [{ type: 'capacite', forme: 'hexagone', plus: 10 }] },
  { id: 'h_plate', nom: 'Plaques de fer', cout: 700, prerequis: 'hcap1', branche: 'carre', effet: `Hexagones : +${pct(E.plaques)} de PV.`, effets: [{ type: 'stat', stat: 'pv', forme: 'hexagone', bonus: E.plaques }] },
  { id: 'h_wide', nom: 'Choc large', cout: 1100, prerequis: 'hexagons', branche: 'carre', effet: `Hexagones : +${pct(E.chocLarge)} de rayon de choc.`, effets: [{ type: 'stat', stat: 'zone', forme: 'hexagone', bonus: E.chocLarge }] },
  { id: 'h_bastion', nom: 'Bastion', cout: 1300, prerequis: 'h_plate', branche: 'carre', effet: `Les alliés proches d'un Hexagone subissent -${pct(E.bastion.reduction)} de dégâts.`, effets: [{ type: 'bastion', forme: 'hexagone', reduction: E.bastion.reduction }] },

  // ---------------------------------------------------------------- Triangle, Pentagone, Chevron
  { id: 'triangles', nom: 'Triangles', cout: 5, prerequis: 'circles', branche: 'triangle', effet: 'Débloque le recrutement des Triangles.', effets: [{ type: 'debloque', forme: 'triangle' }] },
  { id: 'tcap1', nom: 'Triangles : effectifs I', cout: 45, prerequis: 'triangles', branche: 'triangle', effet: '+100 Triangles de capacité.', effets: [{ type: 'capacite', forme: 'triangle', plus: 100 }] },
  { id: 'tcap2', nom: 'Triangles : effectifs II', cout: 280, prerequis: 'tcap1', branche: 'triangle', effet: '+200 Triangles de capacité.', effets: [{ type: 'capacite', forme: 'triangle', plus: 200 }] },
  { id: 'tcap3', nom: 'Triangles : effectifs III', cout: 2000, prerequis: 'tcap2', branche: 'triangle', effet: '+350 Triangles de capacité.', effets: [{ type: 'capacite', forme: 'triangle', plus: 350 }] },
  { id: 't_rapid', nom: 'Tir rapide I', cout: 40, prerequis: 'triangles', branche: 'triangle', effet: `Triangles : +${pct(E.tirRapide)} de cadence.`, effets: [{ type: 'stat', stat: 'cadence', forme: 'triangle', bonus: E.tirRapide }] },
  { id: 't_rapid2', nom: 'Tir rapide II', cout: 1000, prerequis: 't_rapid', branche: 'triangle', effet: `Triangles : +${pct(E.tirRapide2)} de cadence.`, effets: [{ type: 'stat', stat: 'cadence', forme: 'triangle', bonus: E.tirRapide2 }] },
  { id: 't_barbed', nom: 'Flèches barbelées', cout: 250, prerequis: 'tcap1', branche: 'triangle', effet: `Les flèches ralentissent de ${pct(E.barbelees.ralentit)} pendant ${E.barbelees.duree} s.`, effets: [{ type: 'barbelees', forme: 'triangle', ralentit: E.barbelees.ralentit }] },
  { id: 't_longbows', nom: 'Arcs longs', cout: 450, prerequis: 'tcap1', branche: 'triangle', effet: `Triangles : +${pct(E.arcsLongs)} de portée.`, effets: [{ type: 'stat', stat: 'portee', forme: 'triangle', bonus: E.arcsLongs }] },
  { id: 't_pierce', nom: 'Flèches perçantes', cout: 600, prerequis: 't_longbows', branche: 'triangle', effet: `Chaque flèche touche aussi une 2e cible à ${pct(E.percantes.fraction)} des dégâts.`, effets: [{ type: 'percantes', forme: 'triangle', fraction: E.percantes.fraction }] },
  { id: 't_fire', nom: 'Flèches enflammées', cout: 900, prerequis: 't_barbed', branche: 'triangle', effet: `Les flèches enflamment la cible : ${E.brulure.dps} dégât par seconde pendant ${E.brulure.duree} s.`, effets: [{ type: 'brulure', forme: 'triangle', dps: E.brulure.dps }] },
  { id: 'pentagons', nom: 'Pentagones', cout: 350, prerequis: 'tcap2', branche: 'triangle', effet: 'Débloque le recrutement des Pentagones.', effets: [{ type: 'debloque', forme: 'pentagone' }] },
  { id: 'pcap1', nom: 'Pentagones : effectifs I', cout: 700, prerequis: 'pentagons', branche: 'triangle', effet: '+3 Pentagones de capacité.', effets: [{ type: 'capacite', forme: 'pentagone', plus: 3 }] },
  { id: 'pcap2', nom: 'Pentagones : effectifs II', cout: 1500, prerequis: 'pcap1', branche: 'triangle', effet: '+5 Pentagones de capacité.', effets: [{ type: 'capacite', forme: 'pentagone', plus: 5 }] },
  { id: 'p_longguns', nom: 'Longs canons', cout: 1300, prerequis: 'pentagons', branche: 'triangle', effet: `Pentagones : +${pct(E.longsCanons)} de portée.`, effets: [{ type: 'stat', stat: 'portee', forme: 'pentagone', bonus: E.longsCanons }] },
  { id: 'p_splash', nom: 'Grande explosion', cout: 1400, prerequis: 'pcap1', branche: 'triangle', effet: `Pentagones : +${pct(E.grandeExplosion)} de zone.`, effets: [{ type: 'stat', stat: 'zone', forme: 'pentagone', bonus: E.grandeExplosion }] },
  { id: 'chevrons', nom: 'Chevron', cout: 3000, prerequis: 'pcap2', branche: 'triangle', effet: 'Débloque le recrutement du Chevron.', effets: [{ type: 'debloque', forme: 'chevron' }] },

  // ---------------------------------------------------------------- Losange et Cerf-volant
  { id: 'diamonds', nom: 'Losanges', cout: 5, prerequis: 'circles', branche: 'losange', effet: 'Débloque le recrutement des Losanges.', effets: [{ type: 'debloque', forme: 'losange' }] },
  { id: 'dcap1', nom: 'Losanges : effectifs I', cout: 50, prerequis: 'diamonds', branche: 'losange', effet: '+50 Losanges de capacité.', effets: [{ type: 'capacite', forme: 'losange', plus: 50 }] },
  { id: 'dcap2', nom: 'Losanges : effectifs II', cout: 280, prerequis: 'dcap1', branche: 'losange', effet: '+150 Losanges de capacité.', effets: [{ type: 'capacite', forme: 'losange', plus: 150 }] },
  { id: 'dcap3', nom: 'Losanges : effectifs III', cout: 1150, prerequis: 'dcap2', branche: 'losange', effet: '+200 Losanges de capacité.', effets: [{ type: 'capacite', forme: 'losange', plus: 200 }] },
  { id: 'd_sabres', nom: 'Sabres affûtés I', cout: 40, prerequis: 'diamonds', branche: 'losange', effet: `Losanges : +${pct(E.sabres)} d'attaque.`, effets: [{ type: 'stat', stat: 'degats', forme: 'losange', bonus: E.sabres }] },
  { id: 'd_sabres2', nom: 'Sabres affûtés II', cout: 800, prerequis: 'd_sabres', branche: 'losange', effet: `Losanges : +${pct(E.sabres2)} de cadence.`, effets: [{ type: 'stat', stat: 'cadence', forme: 'losange', bonus: E.sabres2 }] },
  { id: 'd_blooded', nom: 'Baptême du sang', cout: 400, prerequis: 'dcap1', branche: 'losange', effet: `Losanges : cadence x${E.bapteme.cadence} pendant ${E.bapteme.duree} s après un coup de charge.`, effets: [{ type: 'bapteme', forme: 'losange', cadence: E.bapteme.cadence }] },
  { id: 'd_lance', nom: 'Lance', cout: 650, prerequis: 'd_blooded', branche: 'losange', effet: `Losanges : la première charge dure ${E.lance.coups} coups et frappe x${E.lance.degats} plus fort.`, effets: [{ type: 'lance', forme: 'losange', coups: E.lance.coups }] },
  { id: 'kites', nom: 'Cerfs-volants', cout: 350, prerequis: 'dcap2', branche: 'losange', effet: 'Débloque le recrutement des Cerfs-volants.', effets: [{ type: 'debloque', forme: 'cerfVolant' }] },
  { id: 'kcap1', nom: 'Cerfs-volants : effectifs I', cout: 700, prerequis: 'kites', branche: 'losange', effet: '+6 Cerfs-volants de capacité.', effets: [{ type: 'capacite', forme: 'cerfVolant', plus: 6 }] },
  { id: 'kcap2', nom: 'Cerfs-volants : effectifs II', cout: 1500, prerequis: 'kcap1', branche: 'losange', effet: '+10 Cerfs-volants de capacité.', effets: [{ type: 'capacite', forme: 'cerfVolant', plus: 10 }] },
  { id: 'k_mounts', nom: 'Montures fraîches', cout: 900, prerequis: 'kites', branche: 'losange', effet: `Cerfs-volants : +${pct(E.montures)} de cadence.`, effets: [{ type: 'stat', stat: 'cadence', forme: 'cerfVolant', bonus: E.montures }] },
  { id: 'k_dread', nom: 'Effroi', cout: 1600, prerequis: 'kcap2', branche: 'losange', effet: `Les ennemis proches d'un Cerf-volant attaquent ${pct(E.effroi.ralentit)} moins vite.`, effets: [{ type: 'effroi', forme: 'cerfVolant', ralentit: E.effroi.ralentit }] },
];

export const SKILL_COUNT = SKILLS.length;
export const ROOT_SKILL = 'circles';

const BY_ID = new Map(SKILLS.map((s) => [s.id, s]));

export function skillById(id: string): SkillDef | undefined {
  return BY_ID.get(id);
}

/** Enfants directs d'un nœud, dans l'ordre de SKILLS. */
export function skillChildren(id: string): SkillDef[] {
  return SKILLS.filter((s) => s.prerequis === id);
}
