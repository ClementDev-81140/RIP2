// Menu principal et modes de jeu (cahier §8) : textes du menu, clés de stockage propres aux modes
// (celles du Bac à sable sont dans bacasable.ts).
// La campagne garde sa propre sauvegarde ; Tactique et Rassemblement ont
// leurs propres clés et n'y touchent jamais.

export type GameMode = 'campagne' | 'tactique' | 'commandement' | 'rassemblement' | 'bacasable';
export const GAME_MODES: readonly GameMode[] = ['campagne', 'tactique', 'commandement', 'rassemblement', 'bacasable'];

export interface ModeDef {
  readonly nom: string;
  /** Une ligne sous le bouton du menu. */
  readonly resume: string;
  /** Rappel des règles (liste des batailles du mode). */
  readonly regles: string;
}

export const MODES: Record<GameMode, ModeDef> = {
  campagne: {
    nom: 'Campagne',
    resume: '50 niveaux · votre armée et votre or sont conservés',
    regles: 'Recrutez, débloquez des améliorations et gagnez de l’or de niveau en niveau.',
  },
  tactique: {
    nom: 'Tactique',
    resume: '15 puzzles · armée imposée, ni or ni Roi',
    regles: 'Armée imposée, sans recrutement, sans or et sans Roi : trouvez le placement et les ordres qui gagnent.',
  },
  commandement: {
    nom: 'Commandement',
    resume: 'Armée de campagne · ordres en temps réel et pouvoirs',
    regles:
      'Votre armée de campagne, sur les niveaux débloqués. En combat : choisissez un groupe ou une forme, ' +
      'donnez CHARGER, TENIR ou ALLER ICI, et lancez des pouvoirs payés en points de Bataille. Sans or ni étoiles.',
  },
  rassemblement: {
    nom: 'Rassemblement',
    resume: '15 défis · un budget neuf à chaque bataille',
    regles: 'Un budget fixe par défi : achetez votre armée, placez-la, combattez. Rien n’est conservé.',
  },
  bacasable: {
    nom: 'Bac à sable',
    resume: 'Éditeur de niveaux · terrain, zones, les deux armées, atouts',
    regles:
      'Dessinez le terrain et les zones (ÉDITEUR), peignez les deux armées, choisissez leurs atouts, puis COMBATTRE pour tester. ' +
      'Enregistrez vos niveaux ou échangez-les en fichiers JSON. Une forme se débloque quand vous l’avez rencontrée dans un autre mode.',
  },
};

export const MODES_STOCKAGE = {
  /** Défis réussis (Tactique, Rassemblement) : clé séparée de la sauvegarde de campagne. */
  cleProgres: 'rip2.modes.v1',
  /** Brouillons de formation : préfixe + identifiant du puzzle ou du défi (un brouillon chacun). */
  cleBrouillonTactique: 'rip2.preparation.tactique.v1.',
  cleBrouillonRassemblement: 'rip2.preparation.rassemblement.v1.',
  /** Brouillon du Commandement (armée de campagne, distinct du brouillon de la campagne). */
  cleBrouillonCommandement: 'rip2.preparation.commandement.v1',
} as const;
