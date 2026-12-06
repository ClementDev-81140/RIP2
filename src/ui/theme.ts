// Recopie les couleurs de src/data/colors.ts dans les variables CSS de l'interface, pour que le
// HTML et le CSS suivent les fichiers de données (aucune couleur d'équipe en dur hors de ceux-ci).
import { UI_COLORS, hexToRgbList } from '../data/colors.ts';

/** Variables CSS (nom → valeur) tirées de UI_COLORS. Exportée pour les tests. */
export function uiColorVars(): Record<string, string> {
  return {
    '--accent': UI_COLORS.accent,
    '--accent-rgb': hexToRgbList(UI_COLORS.accent),
    '--accent-clair': UI_COLORS.accentClair,
    '--texte-sur-accent': UI_COLORS.texteSurAccent,
    '--joueur': UI_COLORS.joueur,
    '--joueur-rgb': hexToRgbList(UI_COLORS.joueur),
    '--ennemi': UI_COLORS.ennemi,
    '--ennemi-rgb': hexToRgbList(UI_COLORS.ennemi),
    '--or': UI_COLORS.or,
    '--or-rgb': hexToRgbList(UI_COLORS.or),
  };
}

/** Pose les variables sur la racine du document (appelé une fois au démarrage). */
export function applyUiColors(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(uiColorVars())) root.style.setProperty(k, v);
}
