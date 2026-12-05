// Réglages du combat (hors statistiques d'unités, qui sont dans units.ts). [Choix] sauf mention.

export type OrderId = 'marche' | 'tenir';
export const ORDER_MARCHE = 0;
export const ORDER_TENIR = 1;
export const ORDER_IDS: readonly OrderId[] = ['marche', 'tenir'];
export const ORDER_NAMES: Readonly<Record<OrderId, string>> = { marche: 'MARCHE', tenir: 'TENIR' };

/**
 * Ordres par groupe, donnés en préparation avec l'outil Sélection [Choix : l'interface du jeu
 * original est inconnue, voir docs/RETOURS_ETAPE4.md]. Un groupe a un ordre (MARCHE ou TENIR),
 * une attente avant de marcher et un trajet facultatif de quelques points de passage.
 */
export const ORDRES_GROUPE = {
  /** Groupes par armée. */
  groupesMax: 16,
  /**
   * Points de passage par trajet. La flèche (courbe à une poignée) est échantillonnée en 1 point
   * (droite) à `pointsMax` points (très courbée) ; les anciens trajets de 3 points restent lisibles.
   */
  pointsMax: 6,
  /** Écart (unités de monde) entre la poignée et le milieu de la corde par point ajouté à la flèche. */
  courbureParPoint: 3,
  /** ATTENDRE puis MARCHER : durée réglable (s). */
  attenteMin: 1,
  attenteMax: 60,
  /**
   * Sur un trajet, une unité quitte sa route pour un ennemi dont le bord est à moins de cette
   * distance (ou à portée de tir), puis la reprend une fois l'ennemi tombé ou hors d'atteinte.
   */
  engagementTrajet: 3,
  /** Un point de passage est atteint à moins de cette distance (ou une fois dépassé). */
  arriveeTrajet: 2,
} as const;

export const COMBAT = {
  /** Une unité réévalue sa cible tous les N ticks (décalés selon l'unité). */
  ticksCiblage: 6,
  /** Rayon de recherche direct d'un ennemi (au-delà : on vise le groupe ennemi le plus proche). */
  rayonEngagement: 14,
  /** Taille des cases de la grille de ciblage (par équipe). */
  caseCiblage: 4,
  /** Taille des cases de la grille grossière (repérage des groupes lointains), en cases de ciblage. */
  facteurGrossier: 4,
  /** MARCHE : poussée vers l'avant d'une unité de mêlée déjà au contact (fraction de sa vitesse). */
  pressionMarche: 0.35,
  /**
   * Multiplicateur de masse, face aux alliés, d'une unité « en position » (tireur arrêté pour tirer,
   * unité en TENIR à sa place) : les rangs arrière ne la poussent plus vers l'avant.
   */
  masseEnPosition: 6,
  /**
   * MARCHE : le front se resserre. Chaque unité en mouvement dérive latéralement vers l'axe de son
   * armée à `gainResserrement` × écart (par s), plafonné à `maxResserrement` × sa vitesse.
   */
  gainResserrement: 0.05,
  maxResserrement: 0.25,
  /** Les tireurs s'arrêtent dès que la cible est à cette fraction de leur portée. */
  margeTir: 0.95,
  /** TENIR : distance maximale à laquelle une unité s'écarte de sa position peinte pour frapper. */
  laisseTenir: 1,
  /** TENIR : raideur du retour à la position peinte (1/s). */
  rappelTenir: 3,
  /** Dispersion des tirs (fraction de la distance de tir). */
  dispersionTir: 0.05,
  /** Durée maximale d'une bataille de test (s) avant égalité. */
  dureeMaxDuel: 300,
} as const;

/** Projectiles (réellement simulés en vol). */
export const PROJECTILES = {
  fleche: {
    /** Vitesse horizontale (unités/s). */
    vitesse: 16,
    /** Tolérance de touche autour du point d'impact (s'ajoute au rayon de la cible). */
    rayonImpact: 0.3,
    /** Hauteur de l'arc en fraction de la distance (affichage 3D). */
    arc: 0.18,
  },
  boulet: { vitesse: 13, rayonImpact: 0, arc: 0.3 },
  carreau: {
    vitesse: 34,
    /** Demi-largeur du carreau pour la traversée. */
    rayonImpact: 0.15,
    arc: 0,
    /** Distance parcourue en fraction de la portée avant de tomber. */
    porteeMax: 1.15,
  },
} as const;

/** Index des types de projectiles (stockés dans la simulation et l'affichage). */
export const PROJ_FLECHE = 0;
export const PROJ_BOULET = 1;
export const PROJ_CARREAU = 2;

/** Charge de cavalerie (Losange, Cerf-volant). */
export const CHARGE = {
  /** Distance à parcourir lancé pour être chargé. */
  distance: 5,
  /** Fraction de la vitesse max au-dessus de laquelle on « court ». */
  vitesseMin: 0.7,
  /** Multiplicateur des dégâts du coup de charge. */
  degats: 2,
  /** Impulsion de recul donnée à la cible (unités/s), répartie selon les masses. */
  recul: 6,
} as const;

/** Le Roi [Fans] : 10x PV et dégâts, alliés proches 30 % plus rapides, un seul par armée. */
export const ROI = {
  multPv: 10,
  multDegats: 10,
  rayonAura: 8,
  bonusVitesse: 0.3,
  /**
   * L'aura ne joue qu'au combat : seul un allié engagé (un ennemi dans son rayon de recherche,
   * COMBAT.rayonEngagement ou sa portée) va plus vite. En marche d'approche, la formation reste
   * groupée. [Choix validé par l'utilisateur, étape 2]
   */
  auraSeulementAuCombat: true,
  /** Rayon de collision et d'affichage du Roi. [Choix] */
  rayon: 0.6,
} as const;
