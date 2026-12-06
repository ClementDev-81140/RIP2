# Inversion des couleurs d'équipe (6 décembre 2026)

Demande du propriétaire : le joueur devient **magenta** ; le reste (ennemi, et couleur d'interface)
devient **cyan**. Avant : joueur cyan `#00E5FF`, ennemi magenta `#FF2BD6`.

## Prompt pour Arena

```
Récupère les derniers commits. Lis AGENTS.md, docs/RETOURS_COULEURS.md et docs/JOURNAL.md.
Réalise uniquement l'inversion des couleurs décrite, dans la Pull Request en cours.
Annonce ton plan, respecte la « définition de terminé », montre des captures avant/après,
puis commite et envoie tout sur GitHub et confirme le numéro du dernier commit.
```

## Travail demandé
- Joueur = **magenta** `#FF2BD6`, ennemi = **cyan** `#00E5FF`. Les index d'équipe de la simulation
  ne changent pas (TEAM_PLAYER = 0, TEAM_ENEMY = 1) : seules les couleurs et les noms affichés
  (`TEAM_COLORS`, `TEAM_NAMES` dans `src/data/colors.ts`) sont inversés.
- Tout ce qui est lié à l'équipe suit : unités, projectiles, particules, zones de déploiement,
  mini-barres, liseré des murs et portes, aperçus et surbrillances de pose, flèches d'ordres,
  jauges, tuiles de la barre du bas, pouvoirs du Commandement, textes (« Armée cyan » devient
  « Armée magenta », etc.).
- Couleurs d'interface (boutons, sélection, accents) : cyan, comme demandé. Vérifie que rien dans
  l'interface ne peut être pris pour une unité ennemie ; si un élément du champ prête à confusion
  (ex. zones, curseurs, aperçus), signale-le au lieu de le décider seul.
- Aucune valeur de couleur en dur hors des fichiers de données. Cherche aussi dans les shaders,
  le CSS, le HTML et les scripts de parcours.
- Met à jour AGENTS.md (règle « joueur = cyan, ennemi = magenta »), le cahier des charges (§2),
  le README, le journal et les captures de docs/captures/ devenues fausses.
- Le logo (public/logo.svg) garde son losange magenta : indique si tu y vois un problème.
- Tests : adapter ceux qui vérifient les couleurs ; un test montre que la simulation donne le
  même résultat qu'avant (mêmes graines, même issue) ; parcours navigateur sans erreur console.
- Anciennes sauvegardes : elles ne stockent aucune couleur, vérifie qu'elles se chargent.

# Interface magenta (6 décembre 2026, suite)

Demande du propriétaire : après l'inversion, l'ennemi et l'interface étaient tous deux cyan. La
couleur d'interface devient **magenta**, comme l'armée du joueur ; l'ennemi reste **cyan**.

## Travail demandé
- Menus, COMBATTRE, tuile sélectionnée, boutons actifs, bordures, jauges, titres, survols, focus
  clavier, menu principal, options et succès : magenta. Uniquement par la variable CSS d'interface
  et `src/data/colors.ts`, aucune couleur en dur.
- Bac à sable : pinceau et zone de l'ennemi restent cyan, ceux du joueur magenta ; la forme choisie
  reste lisible (pas de cyan sur bordure cyan ni de magenta sur bordure magenta).
- L'or reste réservé aux pouvoirs et aux erreurs.
- Contraste du texte sur les boutons magenta : WCAG AA.
- Zone de déploiement ennemie bien distincte de l'interface.
- Simulation identique (mêmes graines), captures refaites.

## Réalisé
- `UI_COLORS.accent` = couleur du joueur ; `accentClair` `#FF6BE2` (magenta éclairci de 30 %, pour
  le texte sur fond `--actif`) ; `texteSurAccent` `#08060A` (texte sur fond magenta : 6,31:1 ; le
  blanc ne passe pas l’AA : 3,20:1) ; `or` `#E6C86E` (argent, prix, pouvoirs, erreurs, seuils).
- Succès, annonces et indices de mode passent de l'or au magenta (ce sont de l'interface) ; l'or
  garde l'argent, les étoiles, les pouvoirs du Commandement et les alertes.
- **Forme ou tuile choisie** : bordure claire (`--texte-fort`) et anneau magenta à l'extérieur.
  L'icône garde sa couleur d'équipe (magenta pour le joueur, cyan pour le pinceau ennemi) : ni
  magenta sur magenta, ni cyan sur cyan.
- Zone et pinceau ennemis restent cyan (`tint(ENNEMI)`) : teinte opposée à l'interface (écart de
  teinte ≥ 90° vérifié par test entre ennemi, interface et or).
- Avant/après : `docs/captures/couleurs-avant-*` (a514e08), `couleurs-interface-cyan-*` (6500c0d),
  `couleurs-apres-*` (interface magenta), mêmes vues et mêmes graines.
