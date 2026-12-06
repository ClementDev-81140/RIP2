# Prompts pour Arena

## Comment faire
1. Dans Arena (Agent Mode), connecte GitHub et donne accès au dépôt `RIP2`.
2. **Une étape = une nouvelle conversation** (Arena n'autorise qu'une Pull Request par conversation).
3. Colle le prompt. Joins tes captures d'écran de la démo quand l'étape touche au visuel
   (joins-les à la conversation, ne les mets pas dans le dépôt).
4. Teste l'aperçu, puis **fusionne la Pull Request** avant de passer à l'étape suivante.
5. Sur le Raspberry Pi : `sudo rip2-update` (voir `RASPBERRY_PI.md`).

---

## Étape 1 : fondations et rendu de masse
```
Tu construis RIP2, un auto-battler de formes géométriques jouable dans le navigateur.
Lis AGENTS.md, docs/CAHIER_DES_CHARGES.md et docs/OBSERVATIONS.md, et respecte-les.

Étape 1 uniquement : les fondations.
- Projet TypeScript + Vite + Vitest, scripts dev, build, typecheck, test.
- Architecture : src/sim (Web Worker, pas fixe 30 Hz, tableaux typés, grille spatiale),
  src/render (WebGL2 instancié), src/ui, src/data.
- Un champ de bataille sombre, des unités cyan et magenta des 8 formes qui avancent les unes
  vers les autres avec séparation (pas encore de combat).
- Caméras 2D et 3D avec zoom et déplacement ; compteur d'images/s et d'unités.
- Banc d'essai ?bench=N, et donne les mesures réelles à 5 000 et 30 000 unités en précisant
  la machine de test (ne les extrapole pas).
- docs/ARCHITECTURE.md (court) et dist/ commité.
Termine selon la « définition de terminé » d'AGENTS.md.
```

## Étape 2 : le combat
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md, puis vérifie que le projet se construit.
Étape 2 uniquement : le système de combat (sections 3 et 4 du cahier des charges).
- Les 8 unités avec leurs statistiques dans src/data/units.ts, multiplicateurs de dégâts compris.
- Ciblage, mêlée, projectiles réellement simulés, dégâts de zone, tir perçant, charge de cavalerie,
  morts et petites particules, poussée entre lignes.
- Ordres MARCHE et TENIR avec les comportements décrits.
- Le Roi et son aura.
- Un mode « duel de test » : choisir deux compositions et lancer.
- Un simulateur sans affichage (npm run sim) et des tests : déterminisme, chaque contre
  (ex. Triangles contre Carrés), MARCHE vs TENIR. Donne un tableau des résultats à coût égal
  et signale les unités déséquilibrées sans changer les statistiques sans me le dire.
Revérifie le banc d'essai avec combat actif.
```

## Étape 3 : préparation et interface
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Étape 3 uniquement : l'écran de préparation (section 5) et les caméras (section 2).
- Palette des 8 formes, pinceaux petit et grand, peindre en glissant, effacer à l'unité,
  ANNULER, EFFACER, compteurs possédé/placé, zone de déploiement.
- Copier, coller, déplacer et enregistrer des formations.
- Couronnement du Roi par double-clic.
- Boutons MARCHE/TENIR et COMBATTRE ; écran de résultat ; recommencer.
- Caméra SURVOL, pause et vitesses x1/x2/x4.
- Interface en français, lisible de 1280x720 à 4K, utilisable à la souris et au tactile.
Les captures jointes montrent la disposition à approcher, avec un habillage propre à RIP2.
Teste le parcours complet avec Playwright et montre des captures.
```

## Étape 4 : progression et début de campagne
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Étape 4 uniquement : progression (sections 6, 7 et 10) et niveaux 1 à 10.
- Or, recrutement, notes DÉCISIVE / HÉROÏQUE / MAÎTRISÉ, rejouer un niveau.
- Les 62 nœuds (racine comprise) de l'arbre dans src/data/skills.ts, TOUS réellement
  fonctionnels, avec un écran d'arbre ramifié. Un test par effet.
- Sélection des niveaux ; 10 niveaux originaux, le 10e étant une ville.
  Introduis le terrain nécessaire (murs, porte) et le contournement des obstacles.
- Sauvegarde versionnée avec export/import.
- Un script qui simule la progression d'un joueur sur les niveaux 1 à 10 et montre qu'aucun
  n'est impossible ni gratuit.
```

## Étape 5 : les 50 niveaux
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Étape 5 uniquement : niveaux 11 à 50 (section 9).
- Rivières, ponts, bâtiments, couloirs, portes destructibles, vagues, chronomètres.
- Villes aux niveaux 20, 30, 40 et un final au 50.
- Recherche de chemin adaptée à des milliers d'unités (champs de flux).
- Niveaux décrits en JSON dans src/data/levels/.
- Équilibre avec le simulateur ; fournis un tableau niveau / valeur ennemie / prime /
  armée minimale gagnante trouvée.
Vérifie qu'aucune unité ne reste coincée et mesure les images/s sur le plus gros niveau.
```

## Étape 6 : les autres modes
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Étape 6 uniquement : menu principal, modes Tactique, Commandement et Rassemblement (section 8).
- Tactique : 15 puzzles originaux, chacun avec au moins une solution vérifiée par un test.
- Commandement : sélection de groupes, ordres en temps réel, 3 pouvoirs avec ressource de bataille.
- Rassemblement : 15 défis à budget fixe.
- La sauvegarde de campagne ne doit jamais être modifiée par Tactique ou Rassemblement.
```

## Étape 7 : bac à sable
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Étape 7 uniquement : le mode Bac à sable et l'éditeur de niveaux (section 8).
- Peinture du terrain, bâtiments, rivières, zones, placement des deux armées, écran des atouts.
- Enregistrer, charger, tester, exporter/importer en JSON avec validation des fichiers.
- Déblocage des unités par rencontre dans les autres modes.
```

## Étape 8 : finitions
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Étape 8 : finitions, sans nouvelle grosse fonctionnalité.
- Sons WebAudio avec réglage du volume, effets visuels, succès, options (qualité, particules).
- Optimisation à partir de mesures (avant/après).
- Joue chaque mode de bout en bout avec Playwright, corrige les bugs trouvés.
- Vérifie que dist/ fonctionne servi en HTTP simple depuis un autre appareil
  (aucune requête externe, aucune API réservée au HTTPS).
- Compare point par point avec le cahier des charges et OBSERVATIONS.md : liste des écarts.
```

---

## Prompt de correction (à réutiliser)
```
Lis AGENTS.md, les docs/ et docs/JOURNAL.md.
Problème : [ce que j'ai fait] -> [ce qui se passe] -> [ce que j'attendais].
Appareil et navigateur : [...]. Capture jointe.
Reproduis d'abord le problème, explique la cause, corrige-la, ajoute un test qui l'aurait détecté,
reconstruis dist/ et ouvre une Pull Request. Ne change rien d'autre.
```

## Prompt de fidélité (à réutiliser)
```
Lis AGENTS.md et les docs/. Les captures jointes viennent du jeu qui m'inspire.
Compare-les à RIP2 (lance-le et prends les mêmes vues). Liste les écarts de disposition,
d'échelle, de rythme et de lisibilité, classés par importance. Attends mon choix avant de coder.
Garde l'habillage, les textes et les assets propres à RIP2, en cyan et magenta.
```

---

## Étape 9 : identité visuelle (logo et favicon repris du jeu RIP)
Les fichiers sont déjà dans le dépôt : `public/favicon.svg`, `public/logo.svg`, `docs/branding/`.
```
Récupère les derniers commits. Lis AGENTS.md, docs/branding/README.md et docs/JOURNAL.md.
Étape 9 uniquement : intégrer l'identité visuelle de RIP2, sans rien changer au gameplay.
- Logo : version « RIP2 » du logo (dérivée de public/logo.svg, le texte en tracés pour ne dépendre
  d'aucune police), affiché dans le menu principal, l'écran de chargement et un écran « À propos »
  (version du jeu, crédits, mention que le logo vient du jeu RIP du même auteur). Version claire
  et sombre si le thème l'exige ; il doit rester net de 390 px à la 4K.
- Favicon : public/favicon.svg, plus des PNG 32, 180 (apple-touch-icon), 192 et 512 générés
  depuis le SVG par un script du dépôt, un favicon.ico, <meta name="theme-color"> et
  un manifeste web (nom RIP2, icônes, affichage « standalone »). Aucun service worker, aucune
  ressource externe : le jeu est servi en HTTP simple sur le réseau local.
- Image de partage (1200x630) créée à partir du logo, déclarée en balises Open Graph.
- Le magenta du logo est un accent d'interface : vérifie qu'il ne se confond pas avec l'armée
  ennemie à l'écran (le logo n'est jamais affiché sur le champ de bataille).
- Mets à jour docs/branding/README.md (usages, couleurs #232120, #EEE9DC, #C8C4BA, #FF00FF).
- Tests Playwright : le logo apparaît sans chevauchement aux 4 tailles du test des chevauchements,
  le favicon et le manifeste répondent en 200 depuis dist/, aucune requête externe.
- Reconstruis dist/ (qui doit contenir toutes les icônes), mets à jour le journal, montre des
  captures, puis commite et envoie tout sur GitHub et confirme le numéro du dernier commit.
```
