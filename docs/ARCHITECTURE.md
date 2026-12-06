# Architecture de RIP2

```
src/
  data/     Toutes les valeurs réglables : unités et multiplicateurs (units.ts), combat, ordres,
            projectiles, charge, Roi (combat.ts), champ, démo, préréglages de duel (battle.ts),
            couleurs, caméra, effets, banc d'essai
  sim/      Simulation pure + worker (aucun accès au DOM ni à WebGL)
            préparation : grille, pinceaux, zones, batailles d'essai, réserve (prep.ts)
  prep/     Logique pure de l'écran de préparation (sans DOM) : formation peinte, ANNULER,
            enregistrement, passage à la simulation, instantané immobile
            campagne : économie et lecture des niveaux (campaign.ts), améliorations et leurs
            effets (skills.ts), types de terrain (terrain.ts) ; levels/ : 50 niveaux en JSON
            (n01-n10 écrits à la main, n11-n50 produits par scripts/generer-niveaux.ts)
  progress/ Logique pure de la campagne (sans DOM) : sauvegarde versionnée, or et notes,
            recrutement, achats, effets des améliorations -> TeamMods, bataille de campagne,
            formations automatiques (script de progression, tests), armée maximale (maxarmy.ts)
  render/   WebGL2 instancié, caméras, géométrie des formes, murs
  modes/    Modes Tactique et Rassemblement (sans DOM) : bataille d'un scénario, vérification des
            solutions, achats du budget, progrès des modes (clé à part de la sauvegarde)
  ui/       Écran de préparation (prep.ts), campagne : niveaux, armée, arbre (campaign.ts), compteurs, contrôles souris/tactile/clavier,
            panneau de duel, banc d'essai, modes Tactique / Rassemblement (modes.ts), Commandement (command.ts),
            sons WebAudio (audio.ts), écrans Options et Succès (options.ts)
  main.ts   Assemble le tout (thread principal)
tests/      Vitest (simulation, grille, déterminisme, caméras, données, banc d'essai, préparation)
scripts/    Outils Node (npm run sim, bench:sim, progression, generer-niveaux, niveaux-blocages ;
            parcours et parcours:etape4 = Playwright)
dist/       Version construite, commitée : servie telle quelle par le Raspberry Pi
```

## Deux threads
- **Worker (`src/sim/worker.ts`)** : boucle à **pas fixe de 30 Hz** (`FixedClock`, rattrapage
  plafonné à 4 ticks, ticks abandonnés comptés). Il possède tout l'état du jeu.
- **Thread principal** : rendu à la fréquence de l'écran (`requestAnimationFrame`), interpolation
  entre deux ticks, entrées, interface.
- **Échange** : chaque tick, le worker écrit un *instantané* dans un `ArrayBuffer` et le
  **transfère** (zéro copie). Le thread principal l'envoie au GPU puis le **renvoie** au worker.
  3 tampons circulent en boucle : pas de `SharedArrayBuffer`, donc compatible avec un service en HTTP simple.
  Format (`src/sim/protocol.ts`) : en-tête de 32 flottants (tick, compteurs, durée de tick,
  limites du champ, génération, phase de la bataille, valeurs en or, morts…), puis :
  - 6 flottants par unité `prevX, prevY, x, y, orientation, drapeaux (équipe + 2 × Roi)`,
    **rangés par forme** ;
  - 6 par projectile `prevX, prevY, x, y, hauteur, code (équipe + 2 × type)` ;
  - 6 par événement `type (mort / explosion), x, y, équipe, forme ou rayon, Roi`, accumulés depuis
    l'instantané précédent.
- **Messages** : `init` porte une description de bataille (`BattleSetup` : graine, deux armées avec
  leurs effectifs par forme, leur ordre et leur Roi, temps limite ; ou, depuis la préparation,
  les positions peintes `placements` et un champ imposé `field`). `pause` met en pause.
  `speed` (1, 2 ou 4) multiplie le temps écoulé donné à l'horloge : le nombre de ticks change,
  pas leur contenu, donc le résultat d'une bataille ne dépend pas de la vitesse.

## Simulation (`src/sim`)
- `World` : structure de tableaux (`Float32Array`/`Uint8Array`) allouée une fois : position, vitesse,
  PV, recharge, cible, ancre (TENIR), charge, Roi, dégâts en vol… Aucun objet par soldat ni par tick.
  Les morts sont retirées en fin de tick par **compactage stable** (ordre conservé, cibles remappées).
- `setup.ts` : `BattleSetup` (objet simple transmis au worker), `demoSetup`, `duelSetup`,
  placement en rangs (`spawnBattle`), couronnement du Roi.
- `TeamGrid` : une grille par équipe (tri par comptage), avec recherche de l'ennemi vivant le plus
  proche en anneaux et une grille grossière (barycentres) pour marcher vers le groupe ennemi le plus
  proche. `SpatialGrid` (toutes équipes) sert à la séparation.
- `stepWorld` (`step.ts`), un tick :
  1. grille de ciblage ;
  2. pour chaque unité : cible, vitesse (aura du Roi, pour un allié engagé), ordre MARCHE/TENIR → vitesse voulue,
     course de charge, attaque (`combat.ts`), intégration ;
  3. projectiles (`projectiles.ts`) : vol en cloche ou rectiligne, impacts, zone, perçage ;
  4. 2 passes de séparation pondérées par la masse (unités en position plus lourdes face aux
     alliés), reculs de charge, bords ;
  5. compactage des morts (événements), fin de bataille.
- `combat.ts` : tables par forme (`K_*`), `findTarget`, `attack` (mêlée, charge, zone, flèche/boulet
  visés au point d'interception, carreau), `updateProjectiles`.
- **Déterminisme** : `Rng` à graine (mulberry32, entiers 32 bits) pour le placement, les recharges
  initiales et la dispersion du tir. Seules les opérations IEEE exactes (`+ - * / sqrt`)
  influencent l'état ; `atan2` ne sert qu'à l'orientation affichée. Même graine = même bataille au
  bit près (empreinte de l'état complet testée tick par tick).
- `SimEngine` regroupe le tout sans API de navigateur : utilisable dans le worker, les tests et Node.
  `runBattle` (`battle.ts`) joue une bataille jusqu'au bout pour `npm run sim` et les tests.

## Rendu (`src/render`)
- WebGL2 brut, sans bibliothèque. Une géométrie de prisme par forme (dessus en éventail + flancs).
  **Un appel `drawElementsInstanced` par forme** (8 au maximum) + 1 pour le sol. Comme WebGL2
  n'a pas de *baseInstance*, on décale les pointeurs d'attributs d'instance pour chaque forme.
- En 2D, seul le dessus est dessiné, avec une taille minimale à l'écran pour rester lisible
  en dézoomant. En 3D, les flancs sont ombrés.
- Le sol est dessiné par un shader : grille anti-crénelée, bordure, zones de déploiement teintées.
- `Effects` (`effects.ts`) : projectiles instanciés directement depuis l'instantané (aucun travail
  CPU par projectile), éclats de mort et ondes d'explosion (particules à capacité fixe, côté
  affichage seulement), halo du Roi dessiné au sol avant les unités.
- `Camera` : 2D orthographique de dessus, 3D perspective en orbite, et **Survol** : perspective
  qui tourne lentement autour du centre de l'action (milieu des deux armées) ; dès qu'on touche
  la vue elle devient libre, et reprend le survol après 4 s sans geste. Le déplacement « attrape »
  le sol (le point sous le curseur suit le curseur) et le zoom se fait vers le curseur.
  `frameInside` cadre le champ dans la partie de l'écran que l'interface laisse libre.
- Zones de déploiement : deux rectangles dessinés par le shader du sol (`setZones`), pleins en
  préparation, estompés en combat.

## Écran de préparation (`src/prep`, `src/ui/prep.ts`)
- `Formation` : grille d'occupation (1 case = 1 unité de longueur) sur la zone de déploiement.
  Une forme occupe `ceil(2 × rayon)` cases de côté. Colonnes `kinds/col/row` (pas d'objet par
  unité), réserve possédée par forme, Roi (index). Pinceau = carré de N×N cases centré sur le
  curseur ; un trait est échantillonné tous les demi-pas pour ne pas laisser de trou.
- `History` : pile d'instantanés `serialize()` (ANNULER = dernier geste ; bornée à 100).
- `FormationStore` : formations enregistrées dans `localStorage` (versionnées, relues avec
  validation : des données corrompues sont ignorées). Le brouillon est enregistré après chaque geste.
- `prepSetup` → `BattleSetup` avec les positions exactes ; `packFormations` écrit les formations
  dans un instantané au format du worker, que le moteur de rendu affiche sans simulation.
- `PrepScreen` (`ui/prep.ts`) : outils, palette, boutons, panneaux, calque 2D (`#calque`) pour
  l'aperçu du pinceau, le cadre de sélection et le fantôme du collage. Il reçoit les gestes de
  `CameraInput` par l'interface `ToolHandler` (clic gauche / un doigt ; deux doigts = zoom).
- `main.ts` gère les écrans : `preparation` → `combat` → résultat → `preparation` ; `duel` et
  `banc` restent accessibles par l'adresse.

## Campagne (`src/progress`, `src/ui/campaign.ts`)
- `SaveState` (`save.ts`) : `version`, or, armée par forme, améliorations, fiche par niveau
  (victoires, défaites, DÉCISIVE, HÉROÏQUE, meilleur temps), niveau courant. Écrite dans
  `localStorage` après chaque changement, relue par `parseSave` (validation et corrections).
  Une future version ajoutera une migration dans `parseSave` (le numéro est vérifié).
- `economy.ts` : fonctions pures qui renvoient une nouvelle sauvegarde (`recruit`, `buySkill`,
  `applyBattle`) ; `battleReward` calcule l'or (part, prime, notes, améliorations).
- `perks.ts` : `perksOf(améliorations)` → capacités, formes débloquées, Roi, bonus d'or, réserve,
  et `TeamMods` (`src/sim/mods.ts`) : multiplicateurs par forme (PV, dégâts, cadence, portée,
  zone…) et paramètres d'effets spéciaux. Ils sont envoyés au worker dans `BattleSetup.mods` et
  appliqués par `World.applyMods` à la configuration ; les effets spéciaux sont lus dans
  `combat.ts`, `projectiles` et `step.ts`. Valeurs neutres = comportement des étapes 1 à 3.
- `battle.ts` : `campaignSetup` (formations peintes + niveau + ordre + améliorations + réserve,
  graine fixe) et `outcomeFromResult`.
- Réserve : `BattleSetup.armies[i].reserve` ; message `deploy` → `SimEngine.deployReserve` ;
  l'en-tête de l'instantané porte la réserve restante et le temps restant.

## Murs (`src/sim/walls.ts`, `src/render/walls.ts`)
- Grille de blocs de `TERRAIN.case` = 2 sur le champ, tableaux typés (type, PV, propriétaire).
- Chaque tick : collisions (les unités sont repoussées hors des blocs solides pour elles), ligne de
  vue des tireurs (`lineClear`), et déplacement guidé par un **champ de navigation** par équipe
  (Dijkstra multi-sources depuis les unités adverses ; un bloc debout coûte 1 + PV / coutParPv).
  Le champ est recalculé tous les `ticksNavigation` ticks ou dès qu'un bloc tombe.
- Une unité dont le prochain pas est un bloc ennemi le frappe (mêlée au contact, Pentagone à portée).
- **Bouchon** : une unité presque à l'arrêt (vitesse < `TERRAIN.bouchonVitesse` × la sienne) frappe
  aussi une porte ennemie voisine à portée (ou un pan de mur entamé jusqu'aux PV d'une porte), même
  hors de son chemin : sinon la foule serrée contre une porte étroite attend sans jamais la frapper.
- Les PV relatifs des blocs sont ajoutés à la fin de l'instantané ; `WallRenderer` les dessine en
  instances (couleur selon l'intégrité).

## Niveaux, terrain et vagues (étape 5)
- Format et options des fichiers : `docs/NIVEAUX.md`. `src/data/levels/index.ts` importe les 50
  JSON (entre les marqueurs `// <imports>`) et les valide (`parseLevel`) ; `CAMPAIGN` en est la liste.
- `levelLayout(niveau)` (`campaign.ts`) : champ, zones du joueur et de l'ennemi propres au niveau
  (défaut : ceux des niveaux 1 à 10). La préparation (`prep.layout`) et `main.ts` (bornes, cadrage,
  zones dessinées) les suivent quand on change de niveau.
- Terrain : grille de `Walls` (`TERRAIN.case` = 2), un type par case (`mur`, `porte`, `batiment`,
  `roc`, `eau`, `pont`) avec ses propriétés lues dans `TERRAIN_TYPES` : bloque la marche, bloque
  les tirs, destructible. L'eau bloque la marche mais pas les tirs ; le pont laisse tout passer.
- **Champs de flux** : un par armée (Dijkstra multi-sources depuis les cases occupées par
  l'adversaire, 8 voisins sans couper les coins), plus un par point de trajet des ordres par
  groupe. Chaque case garde sa case suivante et une case visée (`aim`) : piloter une unité coûte
  une lecture de tableau, quel que soit l'effectif. Recalcul échelonné (`ticksNavigation`) et
  immédiat quand un bloc tombe. Une unité ne suit le champ que si elle n'a pas de cible ou si sa
  cible est derrière un obstacle (`lineClear` à pied, testé au reciblage périodique).
- **Vagues** : `BattleSetup.waves` (instant, équipe, ordre, placements) ; `SimEngine.spawnWaves`
  les fait entrer au début du tick (ordre fixe, recharges tirées à la graine : déterministe). La
  capacité du monde (`setupCapacity`) inclut les vagues ; la bataille ne se termine pas tant qu'une
  vague reste à venir (`World.wavesPending`). L'en-tête de l'instantané porte les vagues restantes,
  le temps avant la suivante et les unités déjà entrées.
- **Flèche d'un groupe** (RETOURS_PREPARATION) : `GroupDef.fleche` = [poignée x, y, pointe x, y]
  en coordonnées du monde, courbe quadratique qui passe par la poignée à mi-parcours ;
  `arrowPoints` (`src/prep/formation.ts`) l'échantillonne en 1 à 6 points de trajet (selon la
  courbure) au moment de COMBATTRE, et la simulation suit ces points comme avant. Un groupe sans
  `fleche` garde son ancien `trajet`, lu tel quel (formations et sauvegardes anciennes).
- **Ordres ennemis par bloc** : `ordre` (TENIR), `attente` (s) et `trajet` d'un bloc deviennent des
  groupes d'ordres, comme ceux du joueur (`enemyArmy`, `src/prep/battle.ts`).
- **Améliorations ennemies** : `CampaignLevel.ameliorations` (liste d'identifiants de compétences,
  validée par `parseLevel` : inconnue ou sans objet pour l'ennemi = erreur). `campaignSetup` passe
  `mods: [améliorations du joueur, enemyMods(niveau)]` : les mêmes `TeamMods` que le joueur, calculés
  avec les mêmes règles. Les effets hors bataille (or, primes, réserves, effectifs, déblocages, roi,
  mitose : `EFFETS_HORS_ENNEMI`) sont refusés.
- `World.uid` : identifiant stable de chaque unité (conservé au compactage), pour les outils de
  mesure (suivi d'une unité dans le temps) ; il n'influence pas la simulation.

## Menu principal et modes (étape 6)
- `main.ts` garde le mode de jeu (`jeu` : campagne, tactique, commandement, rassemblement ;
  `body[data-jeu]`, `?mode=`). La préparation est partagée : `CampaignScreen` (Campagne,
  Commandement) ou `ModesScreen` (Tactique, Rassemblement) lui donne son contexte
  (`PrepScreen.setContext` : unités, brouillon, Roi), la bataille ennemie (`setEnemyBattle`, qui
  accepte un `Scenario`) et sa boutique (`TileShop`, avec une jauge facultative). `CampaignScreen`
  passe en retrait (`leave`, `active = false`) pendant Tactique et Rassemblement et ne touche plus ni
  la préparation ni l'en-tête ; `recordBattle` ne fait rien hors Campagne.
- **Scénarios** (`src/data/scenario.ts`) : même description qu'un niveau (blocs, champ, zones,
  terrain, vagues, objectif, chronomètre) + une solution (`blocs` ou `armee` + disposition).
  `scenarioSetup` (`src/modes/battle.ts`) construit la bataille avec une graine fixe par scénario
  (`GRAINE_TACTIQUE` / `GRAINE_RASSEMBLEMENT` + numéro). `src/modes/check.ts` vérifie les solutions
  (armée imposée exacte, budget, formes permises, aucune unité perdue) et qu'aucune disposition
  naïve ne gagne un puzzle ; `npm run modes` rejoue tout.
- **Sauvegarde** : `src/modes/progress.ts` lit et écrit seulement `MODES_STOCKAGE.cleProgres` ;
  les brouillons ont leurs clés (`cleBrouillonTactique` + id, etc.). Un test vérifie qu'aucun
  fichier des modes n'importe la sauvegarde, et qu'écrire le progrès laisse la clé de campagne intacte.
- **Commandement** : `BattleSetup.commandement` ; message `commande` → `SimEngine.command`
  (`src/sim/command.ts`), appliqué au début du tick suivant et noté avec son tick (même journal =
  même bataille). Cibles : armée (-1), groupe g (`World.uGroup`), forme (`CIBLE_FORME + k`) ; ALLER ICI
  réserve un trajet par cible (`reserveCommandPath`) ; Ralliement et Rempart posent `rallyUntil` /
  `shieldUntil` sur les unités de la zone (lus par `step.ts` et `combat.ts`), la Pluie lance des
  flèches simulées. L'en-tête porte les points de Bataille (`H_BATAILLE`) et le centre de chaque
  groupe (`H_GROUPS`) ; `CommandPanel` (`src/ui/command.ts`) s'en sert pour les boutons, le choix d'un
  groupe au toucher et le calque (groupe choisi, zone du pouvoir visé).

## Bac à sable (étape 7)
- `src/sandbox/level.ts` : `SandboxLevel` (un `Scenario` + armée magenta `joueur`, atouts des deux
  armées), fichier `rip2-niveau` (`toFileText`, `parseSandboxText` qui passe par `parseLevel` pour
  les champs communs, `levelProblems`), édition pure (`paintTerrain` / `eraseTerrain` découpent les
  rectangles, `snapZone`, `resizeField`, `placePlayer`) et `sandboxSetup` (graine
  `BACASABLE.graine`, atouts magenta et cyan). Testé dans `tests/bacasable.test.ts`.
- `src/sandbox/unlock.ts` : formes rencontrées (`setupShapes` sur le `BattleSetup` de chaque bataille
  hors Bac à sable, au lancement), `src/sandbox/storage.ts` : niveaux enregistrés. Seules les clés
  `BACASABLE_STOCKAGE` sont lues ou écrites ; un test vérifie que les sources du Bac à sable
  n'accèdent ni à la sauvegarde de campagne ni au progrès des modes.
- `src/ui/sandbox.ts` (`SandboxScreen`) : boutique de la préparation (`TileShop`, armée sans limite
  pour les formes débloquées), outil du canevas quand l'éditeur est ouvert (`ToolHandler` ; la
  préparation est alors désactivée et `main.ts` passe `input.tool` à l'éditeur), calque de l'outil,
  pile d'annulation, écrans ATOUTS et NIVEAUX, import / export. `main.ts` cadre le champ à côté du
  panneau (à gauche sur grand écran, dessous sur petit écran).

## Finitions (étape 8)
- Options : `src/data/options.ts` (qualités, particules, secousses, valeurs par défaut),
  `src/progress/options.ts` (lecture tolérante, clé `rip2.options.v1`, remplacements par l'adresse,
  volume des bus, nombre d'éclats). `src/render/scale.ts` donne les pixels du canevas par pixel CSS
  (densité de l'écran × qualité) : le rendu, les calques et les tolérances des gestes passent par lui.
- Sons : `src/data/sons.ts` (chaque son = notes et bruits filtrés, bus, intervalle minimal ;
  mixage), `src/ui/audio.ts` (`SoundEngine` : contexte créé au premier geste, deux bus sous un
  général, polyphonie limitée à l'horloge de la page ; `snapshotSounds` lit les événements de
  l'instantané : morts, chute d'un Roi, explosions, pouvoirs, volées de flèches).
- Effets : `Effects` (`src/render/effects.ts`) applique le multiplicateur de particules, ajoute la
  chute d'un Roi, la salve de victoire et une demande de secousse ; `main.ts` amortit la secousse et
  décale la visée de la caméra (`Camera.shakeX/Y`), seulement si l'option est cochée.
- Succès : `src/data/succes.ts`, `src/progress/succes.ts` (`earned` pur, `Achievements` sous la
  clé `rip2.succes.v1`, jamais la sauvegarde de campagne), `src/ui/options.ts` (écrans Options et
  Succès, annonce). `main.ts` note chaque bataille terminée et rattrape au chargement les succès de
  progression (étoiles, améliorations, puzzles).
- Mesures : `scripts/empreinte-sim.ts` (empreinte FNV de l'état de 6 batailles : une optimisation de
  la simulation doit la laisser identique), `scripts/mesure-banc.ts` (banc dans un navigateur).

## Règles à garder
- Toute valeur d'équilibrage ou de couleur va dans `src/data/`.
- Magenta `#FF2BD6` = joueur, cyan `#00E5FF` = ennemi, magenta = interface (texte sombre
  `UI_COLORS.texteSurAccent` sur fond magenta, contraste AA testé par `contrastRatio`), or =
  argent, pouvoirs, erreurs. Valeurs dans
  `src/data/colors.ts` (`TEAM_COLORS`, `UI_COLORS`, calques dérivés par `tint`) ; `src/ui/theme.ts`
  les recopie dans les variables CSS `--joueur`, `--ennemi`, `--accent`, `--accent-clair`,
  `--texte-sur-accent`, `--or` au démarrage. Dans le code :
  `joueur` / `ennemi` (`Winner`, `PHASE_VICTOIRE_JOUEUR`, classes `.joueur`), jamais une couleur.
- Pas de CDN, de police distante, de service worker ni d'API réservée au HTTPS. `base: './'`.
- Après toute modification : `npm run typecheck && npm test && npm run build`, puis commiter `dist/`.
