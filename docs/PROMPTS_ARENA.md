# Prompts pour Arena

## Comment faire
1. Dans Arena (Agent Mode), connecte GitHub et donne accès au dépôt `RIP2`.
2. **Une étape = une nouvelle conversation** (Arena n'autorise qu'une Pull Request par conversation).
3. Envoie le message de lancement ci-dessous, en remplaçant N, ou colle le prompt de l'étape.
   Joins tes captures d'écran à la conversation quand l'étape touche au visuel (pas dans le dépôt).
4. Teste l'aperçu, puis **fusionne la Pull Request** avant de passer à l'étape suivante.
5. Sur le Raspberry Pi : `sudo rip2-update` (voir `RASPBERRY_PI.md`).

Message de lancement :
```
Récupère les derniers commits. Lis AGENTS.md, docs/PROMPTS_ARENA.md (section « Étape N »),
docs/JOURNAL.md et les documents que cette section cite. Réalise uniquement l'étape N.
Annonce ton plan, respecte la « définition de terminé », puis commite et envoie tout sur GitHub
et confirme le numéro du dernier commit.
```

## État et ordre (6 décembre 2026)
| Ordre | Étape ou demande | Document | État |
|---|---|---|---|
| 1 à 8 | Fondations, combat, préparation, progression, 50 niveaux, modes, bac à sable, finitions (sons, options, succès, optimisation) | sections ci-dessous | Faites, dans la Pull Request #2 (pas encore fusionnée). Étape 8 : dernier commit `a514e08` |
| | Retours : recrutement, ordres par groupe, chevauchements | `RETOURS_ETAPE4.md` | Faits |
| | Retours : équilibrage (place, or) | `RETOURS_EQUILIBRAGE.md` | Faits |
| | Retours : pinceau, gomme, ordres, aperçu, HÉROÏQUE | `RETOURS_PREPARATION.md` | Faits |
| a | Inversion des couleurs : joueur magenta, reste cyan | `RETOURS_COULEURS.md` | À faire |
| b | Étape 9 : logo, favicon, icônes | section « Étape 9 » | À faire |
| c | Étape 10 : fondations du multijoueur, 8 couleurs, défi par code | section « Étape 10 » | À faire |
| d | Étape 11 : duel en ligne via le relais du Pi | section « Étape 11 » | À faire |
| e | Étape 12 : 2 contre 2 et spectateurs | section « Étape 12 » | À faire |
| f | Vérification finale des modes en ligne : relancer `npm run parcours:finitions` étendu au duel et au 2 contre 2 en ligne, mesurer la fluidité, mettre à jour `docs/ECARTS.md` | section « Étape 8 » | À faire après l'étape 12 |
| plus tard | Mêlée 3 à 8, chasse au Roi, siège, tournoi, bannissement, tactique à deux | `MULTIJOUEUR.md` | Prompts à rédiger |

Les écarts encore ouverts après l'étape 8 sont dans `docs/ECARTS.md` (Pentagone faible, plafond HÉROÏQUE du niveau 5, Pluie de flèches toujours de l'arrière-gauche, MARCHE/TENIR partagé entre les modes, petit champ pour 30 000 unités, fluidité sur un vrai PC non mesurée).

La conception du multijoueur (décisions, règles, tunnel Cloudflare) est dans `docs/MULTIJOUEUR.md`.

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
- Si les étapes 10 à 12 sont faites, couvre aussi les modes en ligne (relais, duel, 2 contre 2).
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
Garde l'habillage, les textes et les assets propres à RIP2, avec les couleurs de RIP2 (magenta et cyan).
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


---

## Multijoueur : à faire dans cet ordre
Lis d'abord `docs/MULTIJOUEUR.md` (décisions : jeu à distance via tunnel Cloudflare, budget égal,
8 couleurs). Ordre conseillé : `RETOURS_COULEURS.md`, étape 9, puis étapes 10, 11 et 12.

## Étape 10 : fondations du multijoueur (sans réseau)
```
Récupère les derniers commits. Lis AGENTS.md, docs/MULTIJOUEUR.md et docs/JOURNAL.md.
Étape 10 uniquement : préparer le multijoueur sans écrire de réseau.
- Joueur et équipe distincts dans la simulation : chaque unité a un emplacement de joueur (1 à 8)
  en plus de son équipe ; les ordres de groupe, le Roi et les statistiques de fin se comptent par
  joueur ; l'hostilité reste décidée par l'équipe. Deux joueurs de la même équipe ne se
  combattent pas et se traversent comme aujourd'hui les unités d'une même armée.
  Sans changement pour les modes existants : même graine = même résultat qu'avant (empreinte).
  N'écris aucun nouveau code qui suppose seulement 2 équipes (la mêlée de 3 à 8 joueurs viendra) :
  passe par des constantes et des boucles sur le nombre d'équipes.
- Palette de 8 couleurs de joueur dans src/data/colors.ts : emplacement 1 magenta et
  emplacement 2 cyan, les 6 autres choisies par toi, toutes distinctes sur le fond sombre ; ajoute un
  script/test qui calcule la distance de couleur (CIEDE2000) entre toutes les paires, y compris sous
  simulation de daltonisme, et un repère de forme ou de contour pour les cas difficiles.
  En jeu par équipes, chaque équipe a une famille de teintes (propose et justifie).
- Déterminisme entre navigateurs : remplace les appels trigonométriques et exponentiels de
  src/sim par des versions maison (opérations + - * / sqrt seulement, ou tables), garde les
  résultats proches de l'ancien comportement (signale tout changement d'équilibre), ajoute une
  empreinte d'état exposée par le worker, et un test qui joue la même bataille dans Chromium et
  Firefox (Playwright) et compare les empreintes à chaque seconde de jeu.
- Défi par code : bouton « Partager mon armée » qui produit un code texte compact (armée peinte,
  ordres, budget, versions) et « Relever un défi » qui le colle, avec validation stricte
  (version, taille, budget, formes permises). Combat local contre l'armée du code, budget égal.
- Mets à jour le cahier (§8 et nouvelle section Multijoueur), le journal, les tests, les captures,
  puis commite et envoie tout sur GitHub et confirme le numéro du dernier commit.
```

## Étape 11 : relais, salons et duel 1 contre 1 en ligne
```
Récupère les derniers commits. Lis AGENTS.md, docs/MULTIJOUEUR.md, docs/RASPBERRY_PI.md et docs/JOURNAL.md.
Étape 11 uniquement : jouer à distance en duel 1 contre 1, budget égal, placement secret.
- Relais WebSocket dans server/ (TypeScript, bibliothèque « ws »), compilé et regroupé en UN fichier
  server/dist/relay.mjs COMMITÉ (comme dist/), pour que le Pi n'ait pas à faire npm install.
  Compatible Node 18. Il ne calcule aucune bataille : salons (code de 5 caractères), arrivée et départ,
  réception des armées, contrôle du budget et des formes autorisées avec les données de src/data,
  attribution de la graine, diffusion des armées révélées, collecte des empreintes et du résultat.
  Limites : taille de message, débit, nombre de salons, nettoyage des salons inactifs.
  Messages de présence toutes les 25 s (le tunnel Cloudflare coupe après environ 100 s d'inactivité).
- Client : menu « En ligne » (créer un salon, rejoindre par code, réglages de l'hôte : budget,
  améliorations, formes interdites, délai de placement), préparation avec le budget égal,
  état « prêt », attente de l'adversaire, révélation, combat identique des deux côtés,
  écran de résultat, revanche. L'adresse du relais se déduit de la page (wss sous https, ws sous
  http, chemin /ws) ; message clair si le relais est injoignable. Reconnexion par jeton.
- En cas d'empreintes différentes, arrêt et message de désynchronisation, avec un code à nous
  envoyer pour déboguer.
- Déploiement : mets à jour deploy/install-pi.sh et docs/RASPBERRY_PI.md : service systemd
  rip2-relay (Node), bloc nginx /ws avec Upgrade et délai de lecture long, `rip2-update` qui
  redémarre le service. N'écrase aucun autre site nginx du Pi et ne touche pas au tunnel Cloudflare :
  documente ce que je dois régler côté tunnel. Teste le script avec des commandes simulées,
  sans affirmer qu'il marche sur un vrai Pi.
- Tests : relais (salons, budget refusé, formes interdites, déconnexion, reconnexion), duel complet
  entre deux navigateurs Playwright via le vrai relais local, y compris en passant par un nginx
  si disponible, sinon dis-le.
- Mets à jour cahier, journal, captures, puis commite et envoie tout sur GitHub et confirme le
  numéro du dernier commit.
```

## Étape 12 : 2 contre 2 et spectateurs
```
Récupère les derniers commits. Lis AGENTS.md, docs/MULTIJOUEUR.md et docs/JOURNAL.md.
Étape 12 uniquement : parties par équipes (2 contre 2) et spectateurs, sur le relais existant.
- Salon : 2 équipes de 1 à 4 joueurs, choix de l'équipe et de la couleur parmi les 8, hôte qui règle
  les équipes. Une zone et un budget égal par joueur ; zones de surface égale, disposées de façon
  lisible (équipe à gauche contre équipe à droite, joueurs d'une équipe l'un au-dessus de l'autre).
- Chaque joueur place ses unités, donne ses ordres de groupe et a son propre Roi ; les coéquipiers
  voient la préparation les uns des autres, pas celle de l'autre équipe. Révélation simultanée.
- Victoire quand l'équipe adverse n'a plus de soldat ; résultats par joueur et par équipe.
- Spectateurs : un lien/code permet de regarder une bataille (révélée, en direct, caméra libre)
  sur un autre appareil, sans jouer.
- Tests : 2 contre 2 complet à 4 navigateurs Playwright, désynchronisation simulée, un joueur
  qui se déconnecte au placement et en combat.
- Mets à jour cahier, journal, captures, puis commite et envoie tout sur GitHub et confirme le
  numéro du dernier commit.
```

## Plus tard (prompts à rédiger au moment voulu)
Variantes retenues, voir `docs/MULTIJOUEUR.md` : mêlée de 3 à 8 joueurs (après le 2 contre 2),
chasse au Roi, siège, tournoi avec écran de spectateur. Idées gardées sans priorité : bannissement, tactique à deux.
