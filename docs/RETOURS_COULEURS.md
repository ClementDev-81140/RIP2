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
