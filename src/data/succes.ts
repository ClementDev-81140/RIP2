// Succès locaux (cahier §10), étape 8. Enregistrés dans le navigateur sous leur propre clé :
// ils lisent le résultat des batailles, jamais ils n'écrivent la sauvegarde de campagne. [Choix]

export type AchievementId =
  | 'premiere-victoire'
  | 'decisive'
  | 'heroique'
  | 'maitrise'
  | 'niveau-10'
  | 'niveau-25'
  | 'niveau-50'
  | 'etoiles-50'
  | 'arbre-complet'
  | 'roi-vivant'
  | 'sans-perte'
  | 'tenir'
  | 'ennemis-1000'
  | 'ennemis-100000'
  | 'grande-bataille'
  | 'tactique-1'
  | 'tactique-15'
  | 'rassemblement-1'
  | 'rassemblement-15'
  | 'commandement'
  | 'architecte';

export interface AchievementDef {
  readonly id: AchievementId;
  readonly nom: string;
  readonly description: string;
  /** Objectif chiffré (barre de progression), si le succès se compte. */
  readonly objectif?: number;
}

export const SUCCES: readonly AchievementDef[] = [
  { id: 'premiere-victoire', nom: 'Premier pas', description: 'Gagner une bataille de Campagne' },
  { id: 'decisive', nom: 'Sans appel', description: 'Obtenir une victoire DÉCISIVE en Campagne' },
  { id: 'heroique', nom: 'Peu mais bien', description: 'Obtenir une victoire HÉROÏQUE en Campagne' },
  { id: 'maitrise', nom: 'Maîtrise', description: 'MAÎTRISER un niveau (DÉCISIVE et HÉROÏQUE)' },
  { id: 'niveau-10', nom: 'Brèche', description: 'Gagner le niveau 10 (première ville)' },
  { id: 'niveau-25', nom: 'Mi-chemin', description: 'Gagner le niveau 25' },
  { id: 'niveau-50', nom: 'Fin de campagne', description: 'Gagner le niveau 50' },
  { id: 'etoiles-50', nom: 'Constellation', description: 'Réunir 50 étoiles en Campagne', objectif: 50 },
  { id: 'arbre-complet', nom: 'Arbre complet', description: 'Acheter toutes les améliorations' },
  { id: 'roi-vivant', nom: 'Vive le Roi', description: 'Gagner une bataille avec son Roi encore en vie' },
  { id: 'sans-perte', nom: 'Intouchables', description: 'Gagner contre au moins 20 ennemis sans perdre une seule unité' },
  { id: 'tenir', nom: 'Tenir bon', description: 'Gagner un niveau où il faut tenir jusqu’au bout du chronomètre' },
  { id: 'ennemis-1000', nom: 'Mille formes', description: 'Vaincre 1 000 ennemis (tous modes confondus)', objectif: 1000 },
  { id: 'ennemis-100000', nom: 'Marée', description: 'Vaincre 100 000 ennemis (tous modes confondus)', objectif: 100_000 },
  { id: 'grande-bataille', nom: 'Grande bataille', description: 'Gagner une bataille de 10 000 unités ou plus', objectif: 10_000 },
  { id: 'tactique-1', nom: 'Tacticien', description: 'Résoudre un puzzle de Tactique' },
  { id: 'tactique-15', nom: 'Grand tacticien', description: 'Résoudre les 15 puzzles de Tactique', objectif: 15 },
  { id: 'rassemblement-1', nom: 'Recruteur', description: 'Réussir un défi de Rassemblement' },
  { id: 'rassemblement-15', nom: 'Intendant', description: 'Réussir les 15 défis de Rassemblement', objectif: 15 },
  { id: 'commandement', nom: 'Chef de guerre', description: 'Gagner en Commandement après au moins 5 ordres ou pouvoirs' },
  { id: 'architecte', nom: 'Architecte', description: 'Enregistrer un niveau dans le Bac à sable' },
];

export const SUCCES_STOCKAGE = {
  cle: 'rip2.succes.v1',
} as const;

/** Seuils utilisés par les règles (src/progress/succes.ts). */
export const SUCCES_SEUILS = {
  sansPerteEnnemisMin: 20,
  commandementOrdresMin: 5,
  grandeBatailleUnites: 10_000,
  /** Durée d'affichage de l'annonce d'un succès (ms). */
  annonceMs: 4200,
} as const;
