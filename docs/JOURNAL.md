# Journal de construction de RIP2

## Interface magenta (2026-12-06)

Demande (suite de `docs/RETOURS_COULEURS.md`) : la couleur d'interface devient **magenta** comme
l'armée du joueur ; l'ennemi reste **cyan** ; l'or reste aux pouvoirs et aux erreurs. Règle le
premier point « À signaler » de l'entrée précédente (ennemi et interface de même couleur).

### Fait
- **Données** (`src/data/colors.ts`) : `UI_COLORS.accent` = couleur du joueur, `accentClair`
  `#FF6BE2` (calculé par `tintHex`), `texteSurAccent` `#08060A`, `or` `#E6C86E`. Nouveaux
  utilitaires `tintHex`, `luminance`, `contrastRatio` (formules WCAG 2.x). `src/ui/theme.ts`
  recopie aussi `--texte-sur-accent`, `--or`, `--or-rgb` ; les valeurs par défaut du CSS restent
  identiques aux données (test).
- **CSS** : tout ce qui suivait `--accent` devient magenta sans autre changement (boutons actifs,
  bordures, curseurs, jauges, COMBATTRE, menu, arbre). En plus :
  - survol : bordure magenta ; focus clavier (`:focus-visible`) : contour magenta de 2 px ;
  - titres de panneau (`.titre`) et titre du menu principal en magenta ;
  - texte de COMBATTRE (et des fonds magenta) en `--texte-sur-accent` ;
  - succès obtenus, annonce de succès, état des modes du menu, indices de mode : de l'or vers
    l'accent (ce sont de l'interface) ; l'or garde argent, prix, étoiles, pouvoirs du Commandement,
    seuil HÉROÏQUE, places pleines, alertes ;
  - nom du mode choisi au menu en `--accent-clair` : le magenta pur n'a que 4,43:1 sur `--actif`.
- **Forme ou tuile choisie** : bordure claire `--texte-fort` et anneau magenta à l'extérieur, au
  lieu d'une bordure de la couleur d'accent. L'icône garde la couleur de son armée : la tuile
  magenta du joueur n'est pas magenta sur magenta, la forme cyan du pinceau ennemi n'est plus cyan
  sur cyan.
- **Bac à sable** : zone et pinceau de l'ennemi restent cyan (`tint(ENNEMI)`), ceux du joueur
  magenta. La zone ennemie est donc de la teinte opposée à l'interface (deuxième point « À
  signaler » de l'entrée précédente : réglé sans la neutraliser).
- **Captures** : les 79 captures des parcours dans `docs/captures/` refaites ; trois séries comparables
  (`couleurs-avant-*` sur a514e08, `couleurs-interface-cyan-*` sur 6500c0d, `couleurs-apres-*`),
  avec deux vues de plus : menu principal et options.

### Vérifié
- Contraste WCAG (test `tests/couleurs.test.ts`) : texte sombre sur magenta 6,31:1 (sur magenta
  clair 8,12:1) ; le blanc sur magenta ne passe pas (3,20:1). Magenta sur les fonds sombres : de
  6,31 à 4,95:1 ; sur `--actif`, magenta clair 5,70:1. Écart de teinte ≥ 90° entre ennemi,
  interface et or.
- `npm run typecheck`, `npm test` (375 tests), `npm run build`.
- **Simulation identique** : `npm run sim:empreinte` donne les six mêmes empreintes (c9ea58b5,
  21b26386, 1a07a896, f6a764b6, 3746b46c, 3842df03) ; les batailles à graine fixe de
  `tests/couleurs.test.ts` donnent la même issue.
- `npm run parcours:couleurs` : 33 contrôles (COMBATTRE magenta et contraste AA, tuile choisie,
  titres, focus clavier, survol, forme choisie du pinceau ennemi, zone ennemie distincte, options,
  succès, menu principal, ancienne sauvegarde, console sans erreur).
- Autres parcours sans erreur console : Bac à sable 52, finitions 51, modes 48, préparation 47,
  retours 58, équilibrage 23, étape 4 49, étape 5 29, chevauchements 77, étape 3 41.

### À signaler
- Le logo (`public/logo.svg`, losange `#FF00FF`) est maintenant de la même famille que
  l'interface et le joueur ; alignement exact laissé à l'étape 9.

## Inversion des couleurs (2026-12-06)

Demande (`docs/RETOURS_COULEURS.md`, point a de PROMPTS_ARENA) : le joueur devient **magenta**
`#FF2BD6`, l'ennemi **cyan** `#00E5FF`, l'interface reste cyan. Index d'équipe inchangés.

### Fait
- **Données** (`src/data/colors.ts`) : `TEAM_COLORS` = `['#FF2BD6', '#00E5FF']`, `TEAM_NAMES` =
  `['Magenta', 'Cyan']`. Les calques ne recopient plus de valeur : pinceau, fantômes et flèches de
  la préparation, zones et pinceau de l'éditeur, groupes et destination du Commandement dérivent de
  la couleur de l'équipe par `tint(couleur, éclaircissement, opacité)`. Nouveaux : `UI_COLORS`
  (accent cyan, accent éclairci, joueur, ennemi) et `COMMAND_COLORS` (le calque du Commandement
  avait quatre rgba en dur dans `src/ui/command.ts`).
- **CSS** : `--cyan` / `--magenta` remplacés par `--accent`, `--joueur`, `--ennemi` (et `-rgb`).
  `src/ui/theme.ts` les recopie depuis `UI_COLORS` au démarrage ; les valeurs par défaut du CSS
  servent au tout premier affichage et un test vérifie qu'elles sont identiques. Plus aucun rgba
  d'équipe en dur (logo, tuiles, COMBATTRE, titres de résultat, arbre des améliorations).
  - Couleur du **joueur** : icône, jauge et « reste à placer » des tuiles, jauge HÉROÏQUE,
    « Roi couronné », ordre affiché en combat (MARCHE / TENIR), barre et titre du joueur.
  - Couleur de l'**ennemi** : barre et titre de l'ennemi, formes du pinceau ennemi du Bac à sable.
  - **Accent** (cyan) : boutons actifs, tuile sélectionnée, curseurs, COMBATTRE, Renforts, menu,
    arbre des améliorations (nœuds acquis), succès, logo du coin.
  - Messages d'alerte du Bac à sable (niveau abîmé, import refusé) : en **or** (`.alerte`) au lieu
    du magenta, pour ne prendre la couleur d'aucune équipe.
- **Rendu WebGL** : rien à changer, unités, projectiles, particules, liseré des murs et portes,
  zones et salve de victoire lisaient déjà `TEAM_COLORS` ; aucune couleur dans les shaders.
- **Noms internes neutres** : `Winner` = `'joueur' | 'ennemi' | 'egalite'`,
  `PHASE_VICTOIRE_JOUEUR` / `_ENNEMI` (mêmes valeurs 1 / 2), classes `.joueur` / `.ennemi`,
  `#cpt-barre-joueur`, `#hud-joueur`, `#atouts-joueur-tout`, `data-camp="joueur"`,
  `atoutJoueur` / `ATOUTS_JOUEUR`. `npm run sim` prend `--joueur` / `--ennemi`.
- **Textes** : partout où « cyan » désignait le joueur et « magenta » l'ennemi (interface,
  infobulles, messages, erreurs de fichier du Bac à sable, commentaires, tests, parcours), les deux
  mots sont échangés : « Armée magenta », « Zone cyan », « Pinceau cyan », « Victoire magenta »,
  « 0 magenta · 104 cyan »…
- **Docs** : AGENTS.md (règle des couleurs), CAHIER §2 et §8, README, ARCHITECTURE, NIVEAUX,
  OBSERVATIONS, ECARTS.
- **Captures** : les 93 de `docs/captures/` ont été refaites avec les nouvelles couleurs (parcours
  existants ; `scripts/captures-etapes12.ts` pour les étapes 1 et 2, mêmes noms de fichiers) ;
  avant/après dans `docs/captures/couleurs-{avant,apres}-*.png` (`scripts/captures-couleurs.ts`,
  mêmes vues et mêmes graines).

### Vérifié
- `npm run typecheck`, `npm test` (372 tests, dont `tests/couleurs.test.ts`) et `npm run build`.
- **Simulation identique** : `npm run sim:empreinte` donne les six mêmes empreintes qu'avant
  (c9ea58b5, 21b26386, 1a07a896, f6a764b6, 3746b46c, 3842df03) ; sept batailles jouées jusqu'au
  bout sur a514e08 puis sur le nouveau code (duels à 3 graines, démo 2 000, n03, n10, n25) donnent la
  même issue, la même durée et le même état final ; cinq sont figées dans `tests/couleurs.test.ts`.
- **Anciennes sauvegardes** : le stockage complet d'un navigateur sur le build a514e08 (sauvegarde,
  succès, brouillons de préparation et du Bac à sable) est gardé dans
  `tests/fixtures/stockage-a514e08.json`. Aucune couleur n'y figure ; il se relit (test) et se
  charge dans le jeu sans perte (`npm run parcours:couleurs`, 21 contrôles : or, niveaux,
  compétences, armée, couleurs calculées, textes, console sans erreur).
- Parcours navigateur sans erreur console : couleurs 21, Bac à sable 52, finitions 51, modes 48,
  préparation 47, retours 58, équilibrage 23, étape 4 49, étape 5 29, étape 3 41 (avec
  `RIP2_ECHELLE_4K=0.5`), chevauchements 77.

### À signaler (non décidé seul)
- **Ennemi et interface ont la même couleur.** Sur le champ, rien d'interface n'est cyan (pinceau,
  fantômes, flèches et groupes du joueur sont magenta ; zone d'un pouvoir en or). Mais autour :
  boutons actifs, COMBATTRE et tuile choisie sont cyan, comme l'ennemi. Dans l'éditeur du Bac à
  sable, la forme choisie du pinceau ennemi est cyan sur bordure cyan : l'état « choisi » ne se
  distingue que par la bordure.
- **Zone ennemie et aperçus** : la zone de déploiement ennemie est cyan clair, de la même famille
  que l'accent. On peut la garder ainsi ou la rendre plus neutre.
- **Logo** (`public/logo.svg`) : son losange est `#FF00FF`, pas exactement `#FF2BD6`. Désormais il
  rappelle le joueur, ce qui va dans le bon sens. Seul souci possible : la petite différence de
  teinte ; à aligner à l'étape 9 (logo) si souhaité. Non modifié.

## Étape 8 : finitions (2026-12-06)

Demande (PROMPTS_ARENA, étape 8) : finitions sans nouvelle grosse fonctionnalité : sons WebAudio
avec volume, effets visuels, succès, options (qualité, particules) ; optimisation mesurée
(avant/après) ; chaque mode joué de bout en bout avec Playwright ; `dist/` en HTTP simple depuis un
autre appareil ; liste des écarts avec le cahier et OBSERVATIONS.md.

### Fait
- **Sons** (`src/ui/audio.ts`, réglages `src/data/sons.ts`) : synthétisés au vol (oscillateurs et
  bruit filtré à graine fixe), aucun fichier. Bataille : chocs (gain selon le nombre de morts du
  paquet), volées de flèches, explosions, chute d'un Roi, pouvoirs, début de combat. Fin : victoire,
  défaite, égalité. Interface : clic, achat (recrutement, amélioration, budget de Rassemblement),
  succès. Deux bus (bataille, interface) sous un volume général ; intervalle minimal par son,
  légère variation de hauteur, 24 voix au plus. Le contexte audio est créé au premier geste, donc
  aucun avertissement « autoplay ».
- **Effets** : nombre d'éclats × l'option Particules ; chute d'un Roi (double onde de la couleur de
  l'armée, secousse) ; salve de victoire de l'armée gagnante (ondes et éclats sur ses unités, en
  temps réel même à x4) ; secousse amortie de la caméra pour les explosions et les Rois (option).
- **Options** (bouton « Options » en haut à droite et dans le menu principal) : volumes général,
  bataille et interface, couper le son, Tester le son ; qualité basse, moyenne ou haute (densité de
  pixels du canevas : 0,6 / 0,85 / 1 × l'écran, plafonnée à 1 / 1,5 / 2) ; particules (aucune,
  réduites, normales, abondantes) ; secousses. Clé `rip2.options.v1`. `?qualite=`, `?particules=`,
  `?son=0|1` les remplacent pour la visite, sans les enregistrer (sauf si le joueur règle ce champ).
  `src/render/scale.ts` remplace `devicePixelRatio` partout (rendu, calques, tolérances).
- **Succès** (`src/data/succes.ts`, `src/progress/succes.ts`) : 21 succès locaux (Campagne : première
  victoire, notes, niveaux 10, 25, 50, 50 étoiles, arbre complet ; tous modes : Roi en vie, sans
  perte, tenir, grande bataille, 1 000 et 100 000 ennemis ; Tactique et Rassemblement 1 et 15 ;
  Commandement ; Architecte = un niveau enregistré dans le Bac à sable). Clé `rip2.succes.v1`, jamais
  la sauvegarde de campagne. Annonce en haut de l'écran (avec un son), écran « Succès » : obtenus
  datés, barres de progression des succès chiffrés. Les succès de progression sont rattrapés au
  chargement.

### Optimisation (mesures)
Profil CPU de la simulation (30 000 unités, mêlée) : `separationPass` 44 %, `stepWorld` 17 %,
recherche du plus proche 13 %, `compact` 10 %. Deux changements, sans changer un seul résultat :
- `World.compact` : copie par blocs (`copyWithin`) des plages d'unités vivantes au lieu d'une
  copie champ par champ et unité par unité ;
- `separationPass` : parcours des unités dans l'ordre de la grille (cellule par cellule) pour
  lire la mémoire dans l'ordre, sommes accumulées puis appliquées dans le même ordre qu'avant.

Méthode : `npm run sim:empreinte` calcule une empreinte FNV-1a de l'état complet (positions, PV,
phase) après 6 batailles (démo 5 000 et 30 000, duel, niveaux 10, 25 et 40 avec l'armée maximale).
Avant / après : identiques (`c9ea58b5`, `21b26386`, `1a07a896`, `f6a764b6`, `3746b46c`, `3842df03`).

`npm run bench:sim` (Node, Xeon 2,6 GHz, 2 cœurs ; budget d'un tick à 30 Hz : 33,3 ms) :

| Scénario | Moyenne avant → après (ms/tick) | 95e centile | Budget |
|---|---|---|---|
| 5 000, mêlée | 4,20 → 4,37 | 4,88 → 6,31 | 13 % (bruit de mesure) |
| 5 000, tirs | 0,78 → 0,76 | | |
| 30 000, mêlée | 27,12 → **23,29** | 31,03 → 26,72 | 81 % → **70 %** |
| 30 000, tirs | 22,30 → **19,38** | 27,43 → 23,67 | 67 % → **58 %** |

Navigateur (`npm run bench:navigateur`, Chromium sans écran, rendu **logiciel** SwiftShader : les
images/s ne disent rien de l'objectif « PC avec carte graphique », seule la simulation compte) :

| Banc | Avant (étape 7) | Après (étape 8) |
|---|---|---|
| `?bench=5000` : simulation | 3,42 ms/tick, 30 ticks/s | 3,28 ms/tick, 30 ticks/s |
| `?bench=30000` : simulation | 43,97 ms/tick, 19 ticks/s | 37,34 ms/tick, 23,6 ticks/s |
| `?bench=30000` : images/s (logiciel) | 2,1 | 0,4 (2,5 avec `qualite=basse&particules=aucune`) |

Les images/s en rendu logiciel varient du simple au quintuple d'une mesure à l'autre : à mesurer
sur un vrai PC (`?bench=30000`, puis `&qualite=basse`).

### Bugs trouvés en jouant (Playwright) et corrigés
- Sons muets après quelques secondes quand l'horloge audio s'arrête (sortie absente, onglet en
  veille) : les voix se libéraient sur `onended`, qui n'arrivait jamais. Elles sont maintenant
  comptées à l'horloge de la page.
- Échap ne fermait pas les options quand un curseur avait le focus : écouteur sur la fenêtre.
- Un remplacement par l'adresse (`?qualite=haute`) s'enregistrait dès qu'on touchait une autre
  option (l'adresse est réécrite par la préparation) : adresse lue une seule fois, seul le champ
  réglé est enregistré.
- La salve de victoire durait 4 fois moins à x4 : les effets reprennent le temps réel après la fin.
- La ligne « Particules » débordait de la fenêtre des options : boutons passés à la ligne.

### Vérifications
- `npm run typecheck`, `npx tsc --noEmit -p tsconfig.node.json` ; `npm test` : 359 tests (14 dans
  `tests/finitions.test.ts` : options, remplacements par l'adresse, volumes, éclats, lecture des
  sons d'un instantané, succès mérités, clés séparées, sauvegarde de campagne intacte) ;
  `npm run build`.
- `npm run parcours:finitions` (`scripts/parcours-etape8.ts`, 51 contrôles) : Campagne niveau 1
  gagné, Tactique 1, Rassemblement 1, Commandement (avec un ordre), Bac à sable (niveau enregistré
  puis joué), bataille d'essai, duel ; sons joués (compteurs), succès annoncés et enregistrés,
  sauvegarde de campagne identique hors Campagne, options appliquées, enregistrées, relues,
  remplacements par l'adresse non enregistrés, qualité basse (canevas 1 280 → 768 px), particules
  « aucune » (0 éclat pour 125 morts), muet (aucun son) ; console sans erreur ni avertissement.
- Anciens parcours relancés : voir la PR.
- **HTTP simple depuis un autre appareil** : `dist/` servi par `python3 -m http.server` sur
  0.0.0.0, ouvert par l'adresse réseau du conteneur (`http://169.254.0.21:8099/`, pas localhost) :
  `isSecureContext` faux, pas d'isolation cross-origin, pas de service worker ; une bataille de
  Tactique jouée jusqu'à la victoire, sons joués (contexte audio « running »), stockage local
  écrit ; toutes les requêtes vers ce seul hôte ; console vide. Dans `dist/`, aucune trace de
  SharedArrayBuffer, serviceWorker, crypto.subtle, clipboard, getUserMedia ; les seules adresses
  sont l'espace de noms SVG `http://www.w3.org/2000/svg` (pas une requête).
- Écarts avec le cahier et OBSERVATIONS : `docs/ECARTS.md`.

### Limites
- Fluidité réelle (60 images/s à 5 000, 30 à 30 000) non mesurée faute de carte graphique ici.
- Plus de 4 096 événements dans un instantané : le surplus n'a ni éclat ni son (affichage seul).
- Inversion des couleurs (RETOURS_COULEURS) et identité visuelle (étape 9) : non faites.

## Étape 7 : Bac à sable et éditeur de niveaux (2026-12-05)

Demande (PROMPTS_ARENA, étape 7) : mode Bac à sable avec éditeur de niveaux (peinture du terrain,
bâtiments, rivières, zones de déploiement, les deux armées) et écran des atouts regroupant les
améliorations ; enregistrer, charger, tester, exporter / importer en JSON avec validation du
fichier ; unités débloquées dans le Bac à sable en les rencontrant dans les autres modes.

### Fait
- **Menu principal** : cinquième mode « Bac à sable » (niveaux enregistrés, formes débloquées) ;
  `?mode=bacasable`. En-tête « Bac à sable » à la place de l'or ; ATOUTS et ÉDITEUR dans le bandeau,
  ni AMÉLIORATIONS, ni SAUVEGARDE, ni TOUT PLACER.
- **Éditeur** (`src/ui/sandbox.ts`, panneau latéral, le champ reste visible et se recadre à côté) :
  mur, porte, bâtiment, roc, rivière, pont (glisser un rectangle, aperçu sous le pointeur), gomme
  du terrain (découpe les rectangles), zones cyan et magenta (chevauchement refusé), pinceau et
  gomme de l'armée magenta (forme, 1 à 1 000 unités par coup), ordre et Roi magenta, taille du
  champ, chronomètre, objectif, Effacer, Annuler (Ctrl+Z), Échap. L'armée cyan se peint avec les
  outils de la préparation, sans limite pour les formes débloquées.
- **ATOUTS** : améliorations à effet de bataille par branche, une case par armée, Tout / Aucun ;
  cases sans objet grisées côté magenta ; le Roi cyan demande « Général ».
- **NIVEAUX** : enregistrer sous un nom (40 au plus), charger, supprimer, nouveau niveau, exporter
  (`rip2-niveau-<nom>.json`), importer (fichier vérifié en entier : message clair, le niveau en
  cours n'est pas touché si le fichier est refusé ; un niveau de campagne s'importe aussi). Le niveau
  en cours est gardé au rechargement.
- **Fichier** `rip2-niveau` version 1 (`src/sandbox/level.ts`, documenté dans `docs/NIVEAUX.md`) :
  format des niveaux de campagne (validé par `parseLevel`) + `joueur` (armée cyan, Roi, atouts).
- **Tester** : COMBATTRE joue le niveau (graine fixe) ; résultat « Bac à sable · nom », ni or, ni
  étoiles, ni progression, « sauvegarde non modifiée ».
- **Déblocage** (`src/sandbox/unlock.ts`) : chaque bataille lancée hors Bac à sable note ses formes
  (armées, réserve, vagues ; message « Bac à sable : Triangle débloqué ») ; l'armée de campagne
  possédée compte aussi ; Cercle d'emblée. Formes verrouillées grisées (palette cyan, pinceau
  magenta), avec la raison.
- Stockage propre : `rip2.bacasable.niveaux.v1`, `rip2.bacasable.brouillon.v1`,
  `rip2.bacasable.rencontres.v1`, `rip2.preparation.bacasable.v1`. Réglages dans
  `src/data/bacasable.ts`, couleurs de l'éditeur dans `src/data/colors.ts`.
- Préparation : tuiles « Sans limite » (armée infinie), `resetPlayer`, panneau `atouts`.

### Vérifications
- `npm run typecheck` ; `npm test` : 345 tests (18 dans `tests/bacasable.test.ts` : aller-retour
  du fichier, refus des fichiers incorrects, peinture et gomme du terrain, zones, taille du champ,
  atouts, déblocage, bataille déterministe, stockage séparé, sources sans accès à la sauvegarde) ;
  `npm run build`.
- `npm run parcours:bacasable` : 52 contrôles dans le navigateur (menu, éditeur à la souris :
  rivière, pont, bâtiment, gomme, zones, chevauchement refusé, forme verrouillée refusée, pinceau
  magenta, taille du champ, Annuler ; armée cyan, atouts, Roi ; enregistrer, export téléchargé et
  relu, deux imports refusés avec message, import accepté, charger ; bataille testée jusqu'au
  résultat ; sauvegarde de campagne identique octet pour octet ; rechargement ; Triangle débloqué
  par une bataille de Tactique ; éditeur sur 390 px ; console propre). Captures
  `docs/captures/bacasable-*.png`.
- Non-régression : parcours modes (48, menu à cinq modes), préparation (47), retours (58),
  étape 4 (49), équilibrage (23), étape 5 (29) réussis. Parcours étape 3 non relancé (le navigateur
  utilisé ici se ferme sur sa capture 4K, voir l'étape 6).

### Choix
- Déblocage par **forme** (pas par amélioration) ; les atouts sont tous disponibles : le cahier ne
  lie que les unités aux rencontres.
- Pas d'or dans le Bac à sable : armée cyan sans limite pour les formes débloquées, 30 000 unités
  au plus par armée (limite du fichier).
- Les vagues d'un fichier importé sont gardées et jouées, mais ne s'éditent pas (signalées dans le
  résumé de l'éditeur).

### Problèmes connus
- Sur petit écran, l'éditeur occupe le haut (45 % de la hauteur) : le champ devient petit ;
  fermer l'éditeur (×) pour peindre l'armée cyan à l'aise.

## Étape 6 : menu principal, Tactique, Commandement, Rassemblement (2026-12-05)

Demande (PROMPTS_ARENA, étape 6) : menu principal ; Tactique (15 puzzles, chacun avec au moins une
solution vérifiée par un test) ; Commandement (sélection de groupes, ordres en temps réel, 3 pouvoirs
avec ressource de bataille) ; Rassemblement (15 défis à budget fixe) ; la sauvegarde de campagne ne
doit jamais être modifiée par Tactique ou Rassemblement.

### Fait
- **Menu principal** à l'ouverture (Campagne, Tactique, Commandement, Rassemblement, avec l'état de
  chacun), bouton « Modes » en préparation pour y revenir ; `?mode=…&defi=…` ouvre un mode
  directement et l'adresse suit le mode (un rechargement y reste). AMÉLIORATIONS et SAUVEGARDE ne
  s'affichent qu'en Campagne.
- **Tactique** (`src/data/tactique.ts`) : 15 puzzles originaux (goulet, miroir, enclume, revers,
  rivière, pont, survie…), armée imposée, ni or ni Roi, indice dans la liste. Chaque solution est
  rejouée par `tests/modes.test.ts` (victoire, armée imposée exacte, aucune unité perdue au
  placement) et le test vérifie aussi qu'aucune disposition automatique (Tout placer, rangs, ligne,
  colonne, ailes, en MARCHE ou TENIR) ne gagne.
- **Rassemblement** (`src/data/rassemblement.ts`) : 15 défis à budget fixe (60 à 450 or), formes
  permises et Roi par défi ; achats +1 / +10 / Max dans les cases de forme (budget et place),
  formes interdites grisées, jauge « Dépensé », « Rendre l'armée ». Les achats ne vivent qu'en
  mémoire. Chaque défi a une armée gagnante dans le budget, vérifiée par les tests.
- **Commandement** : niveaux débloqués de la campagne, armée et améliorations de la campagne, ni or
  ni étoiles. En combat, panneau : jauge Bataille (40, +2,5/s, 100 max), cible (Armée, G1… pour les
  groupes de la préparation, ou une forme ; toucher un groupe sur le champ le choisit), CHARGER,
  TENIR, ALLER ICI (toucher la destination), Ralliement / Pluie de flèches / Rempart (choisir puis
  toucher le champ, zone dessinée sous le pointeur). Glisser sur le champ déplace toujours la vue.
  Simulation : message `commande`, appliqué au tick suivant et noté avec son tick (déterministe).
  Tests : ressource, pouvoir trop cher refusé, TENIR / CHARGER, ordre par forme, ALLER ICI, effet
  de chaque pouvoir, rejeu du journal des commandes au bit près.
- **Sauvegarde** : Tactique et Rassemblement n'importent pas la sauvegarde (test sur les sources) ;
  leur progrès (réussites, record) a sa clé `rip2.modes.v1` (test : la clé de campagne reste
  identique) ; brouillons de formation par puzzle / défi. Commandement lit la sauvegarde sans
  l'écrire (`recordBattle` ne fait rien hors Campagne, le niveau courant n'est pas réécrit).
- Préparation partagée : `PrepScreen` accepte un scénario (`setEnemyBattle`), un nom pour les
  unités fournies (« armée imposée », « armée de campagne ») et une jauge de boutique ;
  `CampaignScreen.enter` / `leave` ; `ModesScreen` (`src/ui/modes.ts`), `CommandPanel`
  (`src/ui/command.ts`).
- Outils : `npm run modes` (rejoue toutes les solutions et les dispositions naïves),
  `npm run parcours:modes` ; les parcours existants ouvrent `?mode=campagne` (le menu couvrirait
  sinon l'écran).

### Vérifications
- `npm run typecheck` ; `npm test` : 327 tests (62 dans `tests/modes.test.ts`) ; `npm run build`.
- `npm run modes` : « Tout est bon » (15 puzzles, 15 défis).
- `npm run parcours:modes` : 48 contrôles (menu, Tactique 1 gagnée dans le navigateur avec la
  solution, Rassemblement 1 gagné avec le budget, forme interdite, Commandement avec TENIR, ALLER
  ICI et Pluie de flèches, sauvegarde de campagne identique octet pour octet après chaque mode,
  rechargement, menu sur 390 px, console propre). Captures `docs/captures/modes-*.png`.
- Non-régression : parcours préparation (47), retours (58), étape 4 (49), équilibrage (23),
  étape 5 (29) réussis ; étape 3 : 36 contrôles réussis, puis le navigateur sans écran utilisé ici
  (Chromium de `@sparticuz/chromium`, Playwright ne pouvant pas télécharger le sien) s'est fermé
  pendant la capture 4K (dernier contrôle non joué).

### Choix
- Valeurs du Commandement (`src/data/commandement.ts`) : choix RIP2, le cahier ne donne que les
  trois pouvoirs. Le Commandement joue sans réserve (Renforts) pour garder un seul panneau.
- Les achats du Rassemblement ne sont pas conservés, même entre deux visites (cahier : « rien
  n'est conservé ») ; le progrès (réussi / record) l'est, sous sa propre clé.

### Problèmes connus
- L'ordre MARCHE / TENIR choisi reste d'un mode à l'autre (même écran de préparation).
- La « Pluie de flèches » tombe de l'arrière gauche (côté cyan) quel que soit l'angle de vue.

## Part d'or par niveau (niveaux 11 à 50) (2026-12-05)

Demande : garder les niveaux 1 à 10, les prix de l'arbre et les armées ennemies ; faire baisser
progressivement la part d'or des niveaux 11 à 50 (valeur par niveau dans `src/data`) pour que le
joueur adroit ne puisse pas tout acheter avant le niveau 45 environ, sans niveau impossible.

### Fait
- **`partOr`** : nouvelle donnée de niveau (`src/data/levels/n11.json` à `n50.json`, validée par
  `parseLevel` entre 0 et 1) ; `levelGoldShares` (`src/progress/economy.ts`) donne la part d'une
  1re victoire / défaite et la part rejouée (même rapport 10 / 35). Niveaux 1 à 10 sans `partOr` :
  35 % / 10 % comme avant. Courbe géométrique (`PARTS_OR`, `scripts/generer-niveaux.ts`) : 35 % au
  niveau 10, 14 % au 20, 2,6 % au 30, 0,65 % du 45 au 50.
- **Primes 11 à 50 réduites aussi** (260 → 350 au niveau 20 → 150 aux niveaux 45 à 50, au lieu de
  310 → 4 200) : à elles seules, les anciennes primes des niveaux 11 à 44 (60 800 or, environ
  84 000 avec DÉCISIVE et Trésor de guerre) permettaient de tout acheter, même avec une part nulle.
- Écran NIVEAUX : « prime N or + X % des ennemis tués » (ou la part rejouée) ; résultat de bataille :
  la part affichée avec une décimale sous 10 %.
- **Correction du joueur adroit** (`scripts/progression.ts`, `scripts/adroit.ts`) : depuis le plafond
  HÉROÏQUE en or, sa bataille fictive (armée de 1 or) passait sous le plafond et comptait MAÎTRISÉ
  (+50 % et Maîtrise au lieu de +25 %). Il joue maintenant juste au-dessus du plafond. Le tableau du
  commit précédent était donc trop haut : avec 35 % partout, il pouvait tout acheter dès le niveau
  23 (et non 21). `adroit.ts` lit aussi un journal sans `--detail`.
- Résultat (`docs/PROGRESSION.md`, avant / après) : le joueur adroit ne peut pas tout acheter avant
  le **niveau 46** (99 % au niveau 45) ; `npm run progression` : **aucun niveau impossible ni
  gratuit** (402 batailles) ; le joueur simulé finit l'arbre au niveau 38 (23 avant) et garde
  14 890 or au niveau 50 (484 145 avant).
- Tests : part d'or des niveaux (1 à 10 inchangés, 11 à 50 décroissante, part rejouée), primes,
  `partOr` invalide refusée. Cahier §6 et §9, README, `docs/NIVEAUX.md`.
- Vérifications : `npm run typecheck`, `npm test` (265 tests), `npm run build` ;
  `npm run parcours:equilibrage` (23 contrôles, dont la part d'or affichée dans NIVEAUX, console
  propre) ; capture `docs/captures/equilibrage-part-or-niveaux.png`.

### Choix
- Les primes des niveaux 11 à 50 ne faisaient pas partie des valeurs à garder ; sans les baisser,
  l'objectif était impossible (voir ci-dessus).
- La courbe croise « tout acheter » au niveau 46 plutôt que 45 : la viser exactement demanderait une
  nouvelle simulation de 1 h 10 pour 630 or d'écart.

## Retours sur la préparation : pinceau, ordres, tuiles, aperçu, HÉROÏQUE (2026-12-05)

Demande (RETOURS_PREPARATION) : taille de pinceau et de gomme en unités, outil Ordres avec flèche
courbe, tuiles lisibles, aperçu exact avant de poser, HÉROÏQUE atteignable avec un plafond en or.

### Fait
- **Pinceau / Gomme** (`src/prep/formation.ts` `brushPlan`, `erasePlan` ; `src/ui/prep.ts`) : taille
  1 à 1 000 unités par coup (curseur logarithmique, saisie, 1 / 10 / 50 / 100 / 500 / 1 000, [ et ],
  Ctrl+molette), une par outil, retenue (`PREP.cleOutils`) ; nombre exact quand place et réserve le
  permettent, bloc à peu près carré, grosse forme = 1 ; un coup = un ANNULER. Les pinceaux 7x7 / 8x8
  et les touches G / P (grand / petit) disparaissent (P = Pinceau).
- **Ordres** (ex-Sélection, touche O ou V) : toucher un groupe commandé ou sa flèche le resélectionne
  en entier ; panneau MARCHE / TENIR, ATTENDRE, FLÈCHE, Sans flèche, « Supprimer l'ordre ». Une
  **flèche** unique (glisser du groupe à la destination, poignée du milieu pour courber, poignée et
  pointe déplaçables jusqu'à COMBATTRE) remplace le trajet à 3 points ; échantillonnée en 1 à 6
  points, suivie en combattant en route et en contournant les murs. Anciens trajets lus tels quels.
- **Tuiles** : « Armée 50 / 100 » en grand avec jauge, « À placer : N » / « Tout est placé », prix
  « N or/u », boutons nommés (« +1 : acheter 1 Triangle pour 3 or »), légende en bulle.
- **Aperçu** : pinceau, gomme, collage, formation chargée (à confirmer) et déplacement montrent les
  unités exactes et leur nombre, cases impossibles en gris ; au doigt : appuyer, glisser, relâcher.
- **HÉROÏQUE** : `seuilHeroique` (80 %) remplacé par `plafondHeroique` (or, donnée de niveau),
  affiché sur la jauge et dans NIVEAUX. Plafonds 1 à 10 tirés d'armées gagnantes réelles avec les
  améliorations du moment (`scripts/plafonds.ts`) : 4, 60, 100, 305, 700, 650, 365, 425, 830, 1 130 ;
  `tests/heroique.test.ts` rejoue les 10 batailles (marge 1,25 à 1,33) et vérifie qu'au niveau 1, 5
  Cercles (5 or) ne donnent pas HÉROÏQUE mais 4 Cercles oui. Tableau dans `docs/PROGRESSION.md`.
- **Double tape du Roi** (`src/ui/input.ts`) : `setPointerCapture` protégé (un pointeur déjà
  relâché ne casse plus le geste) ; `isDoubleTap` mesuré avec l'heure des événements.
- Parcours mis à jour pour la nouvelle interface (etape3, etape4, retours, chevauchements) ;
  nouveau `npm run parcours:preparation`.
- Vérifications : `npm run typecheck`, `npm test` (264 tests, 14 fichiers), `npm run build` ;
  dans le navigateur, console propre : parcours:preparation 47, chevauchements 77,
  parcours:retours 58, parcours (étape 3) 41, parcours:etape4 49, parcours:etape5 29,
  parcours:equilibrage 20 ; captures `docs/captures/preparation-*.png`.

### Choix
- Plafonds des niveaux 11 à 50 : l'ancienne règle (80 % de la valeur ennemie) convertie en or, en
  attendant la même recherche d'armée gagnante (trop longue à simuler ici).
- Niveau 5 : le plafond (700) dépasse la valeur ennemie (508) : aucune armée moins chère n'a gagné
  avec les améliorations disponibles à ce niveau.
- Parcours de l'étape 3 : sans GPU, chaque événement tactile envoyé par DevTools attend une image
  (plus d'une seconde), au-delà du délai du double clic ; la double tape y est envoyée depuis la page.

### Problèmes connus
- Images par seconde basses dans le navigateur sur les plus grands niveaux (sans changement).

## Retours d'équilibrage : tableau final 1 à 50 (2026-12-05)

- `npm run progression` relancé sur les 50 niveaux après l'équilibrage (394 batailles, 1 h 45) :
  **aucun niveau impossible ni gratuit** ; 62 améliorations au niveau 23 (21 avant) ; 484 145 or au
  niveau 50 (751 164 avant). Tableau, avant / après et joueur adroit dans `docs/PROGRESSION.md`.
- Bosses : niveau 5 (9 essais, 8 défaites avec 530 or d'armée) et niveau 13 (9 essais, temps
  écoulé en TENIR) ; tous deux gagnés par le joueur simulé.
- **Problème connu, à trancher** : le joueur adroit ne peut pas tout acheter jusqu'au niveau 20
  (90 % au niveau 20), mais **le peut dès le niveau 21** (109 %, 1 280 % au niveau 50). Aux
  niveaux 11 à 50, 35 % d'une armée ennemie de 13 000 à 36 000 or rapporte bien plus que les
  62 420 or à acheter. Le corriger demande de toucher aux parts demandées (35 / 10 / 25 / 25 %),
  aux prix de l'arbre ou aux armées ennemies : non fait sans accord.

## Retours d'équilibrage : limite de place, moins d'or (2026-12-05)

Demande (RETOURS_EQUILIBRAGE) : l'armée possédée ne doit jamais dépasser la place de la zone de
déploiement ; moins d'or (parts, bonus, primes 1 à 10) ; un « joueur adroit » dans
`npm run progression` qui ne doit jamais pouvoir tout acheter.

### Fait
- **Limite de place** (`src/progress/economy.ts`) : cases de toute l'armée possédée (Cercle, Carré,
  Triangle, Losange : 1 ; Pentagone, Cerf-volant, Chevron : 4 ; Hexagone : 9) ≤ cases de la plus
  grande zone de déploiement débloquée (`placesDisponibles`, calculée depuis `levelLayout`, rien en
  dur ; zone par défaut 2 048 cases, 3 200 dès le niveau 10). Achat refusé et grisé « Plus de place
  sur le champ » ; « Max » respecte or, capacité et place.
- **Barre du bas** : « Places : occupées / disponibles » (doré, plein = mis en avant) et bouton
  **TOUT PLACER** (pose toute la réserve ; si la place libre est trop morcelée, toute l'armée est
  reposée, Roi gardé ; annulable d'un coup). Toute armée achetable se pose en entier, tailles
  mélangées comprises (`tests/places.test.ts` : mélanges maximaux tirés au hasard, zone de
  2 048 cases et plus grande zone).
- **Ancienne sauvegarde au-dessus de la limite** : l'excédent est retiré (le moins d'or par case
  d'abord), remboursé au prix d'achat et annoncé (au chargement et à l'import). Les formations
  enregistrées restent chargeables (les unités manquantes sont signalées comme avant).
- **Moins d'or** : part 1re victoire 40 → 35 %, rejoué 20 → 10 %, DÉCISIVE +50 → +25 %, MAÎTRISÉ
  +50 → +25 % ; primes 1 à 10 : 30, 80, 100, 80, 100, 120, 140, 170, 200, 250 ; primes 11 à 50
  régénérées (courbe 250 → 4 200). Aucune statistique d'unité ni composition de niveau changée.
- **Joueur adroit** (`scripts/progression.ts`, et `npm run adroit -- journal.log` pour le recalculer
  sans combat) : gagne tout au premier essai avec DÉCISIVE ; son or total est comparé à « tout
  acheter » (arbre complet 38 020 or + armée maximale qui tient dans la place). Tableau dans
  `docs/PROGRESSION.md`.
- Cahier §5, §6, §9, README et `docs/EQUILIBRE.md` (note : les améliorations ennemies des niveaux
  21 à 50 ne sont pas mesurées par le rapport à coût égal) mis à jour.
- Vérifications : `npm run typecheck`, `npm test` (233 tests), `npm run build` ;
  `npm run parcours:equilibrage` (20 contrôles dans le navigateur, console propre) ; captures
  `docs/captures/equilibrage-*.png`.

### Choix
- La limite est celle de la **plus grande zone débloquée**, pas celle du niveau en cours : une
  armée achetée pour un grand niveau ne doit pas être remboursée en revenant sur un petit. Sur un
  niveau à petite zone, une partie de l'armée peut donc rester en réserve (problème connu).
- Remboursement au prix d'achat (pas au prix des améliorations) : simple et jamais perdant.
- Le joueur adroit utilise les améliorations d'or du joueur simulé au même niveau (approximation).
  Première version : son issue factice comptait aussi HÉROÏQUE (×1,5 au lieu de ×1,25) ; corrigé,
  et `scripts/adroit.ts` recalcule le tableau depuis le journal de la simulation.

### Problèmes connus
- Niveau 2 : le joueur simulé met toujours 9 essais (déjà 9 avant) ; niveau 13 : 9 essais avec une
  armée mal assortie, alors que l'armée minimale gagnante n'est qu'à 0,49 de la valeur ennemie.
- `npm run parcours` (étape 3) échoue toujours au contrôle du double-tap du Roi en navigateur
  sans tête (délai des événements tactiles), comme à l'étape 5.

## Étape 5 : les niveaux 11 à 50 (2026-12-05)

Demande : niveaux 11 à 50 (section 9) : rivières, ponts, bâtiments, couloirs, portes destructibles,
vagues, chronomètres, villes aux niveaux 20, 30, 40 et finale au 50, champs de flux, niveaux en
JSON, équilibre au simulateur, aucune unité coincée, images/s sur le plus gros niveau.

### Fait
- **Niveaux en JSON** (`src/data/levels/n01.json` … `n50.json`, format dans `docs/NIVEAUX.md`) :
  lus et validés par `src/data/levels/index.ts` (erreur claire qui nomme le niveau et le champ).
  Les niveaux 1 à 10 sont repris à l'identique ; 11 à 50 écrits par `scripts/generer-niveaux.ts`
  (`npm run niveaux`, `--verifier` compare sans écrire) puis équilibrés. Les JSON font foi.
- **Terrain** (`src/data/terrain.ts`, `src/sim/walls.ts`, `src/render/walls.ts`) : mur, porte
  (s'ouvre pour l'ennemi), bâtiment, roc, eau (on tire par-dessus), pont ; propriétés en données.
- **Champs de flux** : un par armée (Dijkstra 8 voisins sur la grille du terrain), plus un par
  point de trajet ; chaque case garde sa direction (`aim`) : piloter une unité = une lecture de
  tableau. Recalcul échelonné (15 ticks) et dès qu'un bloc tombe. Règle du **bouchon** : une unité
  presque à l'arrêt frappe une porte ennemie voisine (sinon la foule attendait devant sans la frapper).
- **Vagues** (renforts à un instant donné), **chronomètres** et objectif **survivre** ; compte à
  rebours « vague dans N s » et « tenir encore N s » dans le compteur ; vagues comptées dans la
  valeur ennemie et le résumé de préparation.
- **Champ et zones propres à chaque niveau** (`levelLayout`) : la préparation, le cadrage et les
  zones suivent le niveau ; un brouillon par taille de zone ; formation alignée sur le front.
- **Ordres ennemis par bloc** (TENIR, attente, trajet) et **contre-attaque** (`contre`) des blocs
  qui tiennent ; **améliorations ennemies** par tranche (21-30 : 4, 31-40 : 12, 41-50 : 16, ville
  du niveau 40 : 16), données dans chaque JSON (`ameliorations`) et rappelées à l'écran des niveaux.
- **Villes** aux niveaux 20, 30, 40 (double enceinte, Roi) et **finale** 50 (rempart à 3 portes,
  ruelles, citadelle du Roi, armées de secours par les flancs).
- **Banc d'essai d'un niveau** : `?bench=n48` (armée maximale, `src/progress/maxarmy.ts`).
- Scripts : `npm run progression` (50 niveaux, armée minimale gagnante), `npm run niveaux:blocages`
  (unités coincées et coût de simulation par niveau), `npm run parcours:etape5` (navigateur).
- Tests : `tests/levels.test.ts` (50 niveaux, villes, thèmes, repères de valeur, blocs posés en
  entier, rien sur un obstacle, tout bloc ennemi accessible, améliorations, refus des fichiers faux).

### Vérifié
- `npm run typecheck` : 0 erreur. `npm test` : 223 / 223. `npm run build` : OK.
- `npm run progression` (1 à 50) : aucun niveau impossible ni gratuit ; tableau niveau / valeur
  ennemie / prime / armée minimale gagnante dans `docs/PROGRESSION.md`.
- `npm run niveaux:blocages` (11 à 50, armée maximale) : victoire cyan partout ; aucune unité
  bloquée (niveaux 40 et 47 revérifiés seuls après leur correction ; 47 : 1 unité en file).
- `npm run parcours:etape5` : 29 / 29, console vide. Captures `docs/captures/etape5-*.png`.
- `npm run parcours:etape4` : 48 / 48 (contrôle mis à jour : 50 niveaux, 48 verrouillés).
  `npm run parcours:retours` : 49 / 49. `npm run test:chevauchements` : 77 / 77.
- `npm run parcours` (étape 3) : la double tape au doigt sur un Cercle échouait aussi sur le
  commit da2c77c dans ce bac à sable (un `touchscreen.tap` prend ~600 ms sans GPU, plus que le délai
  du double-clic) ; le parcours envoie maintenant la double tape directement (DevTools). Relance non
  terminée avant l'envoi : voir l'entrée suivante.
- **Images/s du plus gros niveau (48 : 27 091 unités)**, machine de test sans GPU (SwiftShader,
  2 cœurs, un autre calcul en cours) : 0,2 à 0,3 image/s, simulation 54,7 ms/tick (16,7 ticks/s).
  Mesure à refaire sur la vraie machine avec `?bench=n48`.

### Choix pris
- Les niveaux 11 à 50 sont générés à partir de descriptions courtes puis figés en JSON.
- Améliorations ennemies : l'armée améliorée du joueur vaut environ 3 fois son or ; sans elles,
  les niveaux 21 et suivants devenaient gratuits. Toutes les 30 améliorations aux niveaux 41-50
  rendaient 5 niveaux imperdables pour l'ennemi : la tranche a été réduite à 16.
- Niveau 47 : les archers qui tiennent sont au dernier rang (des unités en MARCHE derrière une
  ligne qui tient restaient coincées). Niveau 40 : 16 améliorations (il devenait gratuit avec la
  règle du bouchon).

### Problèmes connus
- L'or s'accumule beaucoup (751 000 or au niveau 50) : traité par `docs/RETOURS_EQUILIBRAGE.md`.
- Images/s mesurées seulement en rendu logiciel.

## Retours de l'étape 4 : recrutement dans la barre, ordres par groupe, écrans (2026-12-05)

Demande : les 3 points « Travail demandé » de `docs/RETOURS_ETAPE4.md`, rien d'autre. Le cahier des
charges est mis à jour (§4 ordres par groupe, §5 barre du bas et écrans, §7 déblocages depuis les
tuiles, réserves 30 s).

### Fait
- **Barre du bas = recrutement** (`index.html`, `src/ui/prep.ts`, `src/ui/campaign.ts`) :
  - or en grand à côté de COMBATTRE (`#or`), mis à jour dès un achat, dans la barre, l'arbre et les niveaux ;
  - chaque tuile : placées / possédées, `max` (capacité), prix unitaire, boutons **+1 / +10 / Max** ;
    un bouton impossible reste visible, grisé (`indispo`, `aria-disabled`) et donne sa raison au clic
    (« Or insuffisant… », « Capacité atteinte… améliorez-la dans l'arbre ») ; les boutons arrêtent
    l'évènement, donc acheter ne peint pas ;
  - forme verrouillée : bouton « Débloquer · N or », mêmes prérequis que l'arbre (`skillState`) ;
  - achats hors historique : ANNULER ne rend pas l'or ; pas de boutons d'achat en Essai ni en Duel ;
  - panneau Armée et colonne RECRUTEMENT de l'arbre supprimés ; bouton **SAUVEGARDE** (exporter,
    importer, nouvelle campagne), retiré du menu.
- **Ordres par groupe** (outil Sélection) :
  - données `ORDRES_GROUPE` (`src/data/combat.ts`) : 16 groupes, 3 points de passage, attente 1-60 s ;
  - simulation (`src/sim/world.ts`, `setup.ts`, `walls.ts`, `step.ts`, `engine.ts`) : tableaux typés
    par unité (ordre, fin d'attente en ticks, trajet, étape), aucune allocation par tick. Pendant
    l'attente, l'unité tient sa place (laisse nulle) et frappe ce qui est à portée ; ensuite MARCHE ou
    TRAJET. Le trajet suit les points avec le cheminement autour des murs (un champ de distance par
    point, calculé au lancement) ; un ennemi proche fait quitter le trajet pour combattre, puis le
    trajet reprend ; au bout, le groupe marche. Sans groupe, la simulation est identique à avant
    (même empreinte d'état) ;
  - préparation (`src/prep/formation.ts`, `storage.ts`) : ligne d'ordres au-dessus de la barre quand
    une sélection existe (MARCHE / TENIR, curseur ATTENDRE, TRAJET à tracer au doigt ou à la souris,
    simplifié à 3 points, Sans trajet, Ordre de l'armée) ; sans sélection, MARCHE/TENIR valent pour
    toute l'armée ; numéro, flèche et attente dessinés ; compte à rebours en combat ;
  - copier, coller, déplacer, ANNULER, formations enregistrées et brouillon gardent les ordres ;
    les anciens motifs sans ordres se chargent ; des ordres abîmés sont ignorés ;
  - verrouillés après COMBATTRE en Campagne.
- **Réserves** : fenêtre de déploiement 15 → 30 s (`EFFETS.reserves.duree`). Aucune stat d'unité changée.
- **Écrans** (`src/ui/style.css`, `src/main.ts`) :
  - ≤ 760 px : Cadrer / Infos / Duel dans un menu « Menu » ; l'or, MARCHE/TENIR et COMBATTRE
    restent au-dessus ; outils, formes et actions défilent horizontalement ;
  - écran étroit : la jauge HÉROÏQUE garde son texte (piste raccourcie) ;
  - fenêtres limitées à l'écran, au-dessus de la barre ; messages au-dessus de la barre (hauteur
    mesurée : `--bas-h`) ; en grand écran la barre prend la largeur de son contenu (plus de vide en 4K).
- **Tests** : `tests/orders.test.ts` (attente à ±1 tick, trajet suivi, combat en route puis reprise,
  attente + trajet, même graine = même résultat, ancien format), `tests/groups.test.ts` (groupes à
  travers copier / coller / déplacer / annuler / enregistrer, anciens motifs, `toPlacements`, tracé,
  réserves 30 s).
- **Parcours navigateur** : `npm run parcours:retours` (achats, déblocage, ordres, combat, essai/duel)
  et `npm run test:chevauchements` (aucun chevauchement ni texte coupé à 390×844, 600×535, 1280×720,
  3840×2160, menu, fenêtres, combat, console).

### Vérifié
- `npm run typecheck` : 0 erreur. `npm test` : 205 / 205. `npm run build` : OK.
- `npm run progression` : code 0, aucun niveau impossible ni gratuit.
- `npm run bench:sim` (seul) : 5 000 unités 3,96 ms/tick, 30 000 unités 24,89 ms/tick (avant : 4,02 / 24,72).
- `npm run test:chevauchements` : 77 / 77 (4K à l'échelle 0,5). `npm run parcours:retours` : 49 / 49.
- `npm run parcours` (étape 3) : 41 / 41. `npm run parcours:etape4` : 48 / 48 (les contrôles du
  panneau Armée sont remplacés par ceux de la barre et de SAUVEGARDE). Consoles vides.
- Captures : `docs/captures/retours-*.png`.

### Pas fait
- Rien d'autre que les 3 points demandés (pas d'étape 5).

### Choix pris
- Interface des ordres propre à RIP2 (ligne au-dessus de la barre), d'après des demandes de joueurs ;
  rien n'est repris du jeu d'origine.
- Une sélection qui recouvre exactement un groupe le modifie ; sinon elle forme un nouveau groupe.
- TENIR désactive ATTENDRE et TRAJET (un groupe qui tient tout le combat n'en a pas besoin).
- La caméra ne se recadre pas quand la ligne d'ordres apparaît : le terrain bougerait sous la sélection.
- Sur écran étroit, le compteur « Roi » de la jauge est masqué faute de place.

### Problèmes connus
- À 600×535 le terrain reste petit (la barre et les ordres prennent la moitié de la hauteur) ; zoom possible.
- La 4K est vérifiée à l'échelle 0,5 (même mise en page CSS, moitié des pixels).
- Un groupe sur un trajet qui croise un mur infranchissable passe par le chemin le plus court autour.

## Ajustements d'après les captures de référence (étapes 3 et 4, 2026-12-05)

Sources : les trois images `war-march-one-*` de `docs/refs/` du dépôt `ClementDev-81140/RIP`
(branche `m0-socle`), avec l'accord de l'utilisateur. Elles ont été lues sans être copiées dans RIP2,
et le dépôt RIP n'a pas été modifié. Les constats sont dans `docs/OBSERVATIONS.md`, en nos mots.
Aucun graphisme ni texte n'a été repris.

### Fait
- **Vue tournée** (`CAMERA.capVue`, `src/render/camera.ts`) : cyan en bas, magenta en haut, en 2D
  et en 3D. Le repère du monde et la simulation sont inchangés. `frame` et `frameInside` comptent la
  rotation. Le déplacement de vue suit l'écran.
- **Préparation** (`index.html`, `src/ui/style.css`, `src/ui/prep.ts`) :
  - un seul bandeau en bas : outils | formes | actions | MARCHE/TENIR + COMBATTRE ;
  - caméras et jauge HÉROÏQUE juste au-dessus ;
  - niveau et or en haut à gauche, Menu en haut à droite ;
  - plus de compteur en haut pendant la préparation ;
  - tuiles de forme carrées : icône et nombre restant, le reste en infobulle.
- **Champ** : extérieur gris moyen, sol sombre, liseré plus clair (`SCENE_COLORS`).
- **Améliorations** (`src/ui/campaign.ts`) :
  - recrutement en colonne à droite du même écran : sections, barres de capacité, prix en pastille, total ;
  - liens et nœuds acquis en cyan ;
  - la sauvegarde passe dans un panneau Menu ; l'ancien panneau Armée disparaît.
- **Niveau 10** : deux enceintes murées avec porte et bâtiments, une grand-rue entre elles.
  - Valeur ennemie : 1 738 or au lieu de 1 734 (+4 Cercles).
  - Prime inchangée.
  - Aucune statistique d'unité n'a changé.
- **Tests** :
  - le test caméra vérifie l'orientation en 2D et en 3D, et le cadrage avec bandeau ;
  - un test vérifie qu'aucune unité ennemie du niveau 10 n'est posée dans un mur ;
  - `parcours-etape4` contrôle la disposition : bandeau centré, tuiles carrées, caméras et jauge
    au-dessus, Menu, vue tournée ;
  - il passe aussi par le recrutement dans l'écran des améliorations et par l'export/import via le Menu.

### Vérifié
- `npm run typecheck` : 0 erreur. `npm test` : 185 / 185. `npm run build` : OK.
- `npm run progression` : code 0. Aucun niveau impossible ni gratuit. Niveau 10 gagné en 2 essais (113,3 s).
- `npm run parcours` (étape 3) : 41 / 41, avec `RIP2_ECHELLE_4K=0.5` pour la 4K.
- `npm run parcours:etape4` : 49 / 49, console propre.
- Les captures `docs/captures/etape3-*` et `etape4-*` ont été refaites.

### Limites
- Tournée, la carte (100 × 76) est plus haute que large à l'écran : sur un écran 16:9, le cadrage
  la montre plus petite qu'avant. On peut zoomer à la molette ou au pincement ; `capVue: 0` rend
  l'ancienne vue.
- La jauge ne montre que la valeur d'armée face au plafond HÉROÏQUE. Le rôle du deuxième compteur
  (drapeau) de la capture n'est pas connu, donc il n'est pas reproduit.

## Étape 4 : progression, améliorations, niveaux 1 à 10 (2026-12-05)

Captures de référence : `captures-originales/` n'est toujours sur aucune branche du dépôt
(vérifié sur `main`, `prompts-arena` et cette branche). Rien n'a été deviné ; `docs/OBSERVATIONS.md`
reste un modèle vide, avec une note.

### Fait
- **Campagne** (`src/data/campaign.ts`, `src/progress/`) : départ à 0 or et 5 Cercles gratuits.
  Tant qu'un niveau n'est pas gagné, chaque ennemi tué rapporte 40 % de sa valeur, en victoire comme
  en défaite ; la première victoire ajoute la prime du niveau ; un niveau rejoué rapporte 20 %.
  Notes : **DÉCISIVE** (victoire avec ≥ 50 % de la valeur de son armée en vie, +50 % d'or),
  **HÉROÏQUE** (victoire avec une armée valant moins de 80 % de l'ennemie), **MAÎTRISÉ** (les deux
  dans la même bataille, +50 % de plus). Étoiles par niveau : victoire, DÉCISIVE, HÉROÏQUE.
  Aucune perte de troupes permanente. Bataille perdue ou nulle : l'or des ennemis tués est gardé.
- **Recrutement** (panneau ARMÉE) : +1 / +10 / Max par forme, coût du cahier (Cercle 1 … Chevron
  1 000), plafonné par la capacité (Cercle 100, Carré 50, Triangle 50, Losange 20, Pentagone 2,
  Hexagone 4, Cerf-volant 4, Chevron 1 au départ). Les formes non débloquées indiquent l'amélioration
  à acheter. La palette de préparation ne propose que l'armée possédée.
- **Arbre des améliorations** (`src/data/skills.ts`, panneau AMÉLIORATIONS) : les **62 nœuds** du
  cahier §7 (racine « Cercles » + économie 5 + Cercle et Roi 11 + Carré et Hexagone 16 + Triangle,
  Pentagone et Chevron 16 + Losange et Cerf-volant 13), affichés en 5 branches avec leurs liens de
  prérequis ; clic = détail, « Acheter » ou double-clic = achat. **Tous ont un effet en jeu** :
  - 7 déblocages de formes, 18 hausses de capacité ;
  - Le Roi (`c_general`) : sans lui, le double-clic est refusé en campagne ; Voix de commandement
    (rayon d'aura), Armure royale ;
  - économie : Trésor de guerre (+or), Maîtrise (+or sur niveaux maîtrisés), Primes (or par unité
    lourde tuée), Armes combinées (cadence par type présent), Réserves (25 % de l'armée gardée,
    bouton **Renforts** pendant les 15 premières secondes du combat, clic sur le champ) ;
  - statistiques ciblées (attaque, PV, cadence, portée, zone, résistance aux flèches, dégâts subis) ;
  - effets spéciaux : Agrippement (ralentit les grosses formes), Mitose (un Cercle mort en donne
    deux petits), Barils de poudre (explosion à la mort), Épines (renvoi en mêlée), Pavois, Bastion,
    Choc large, Flèches barbelées (ralentissement), enflammées (brûlure), perçantes (traversent),
    Grande explosion, Longs canons, Baptême du sang (frénésie), Lance (charge), Montures fraîches,
    Effroi…
  Les effets passent par `TeamMods` (`src/sim/mods.ts`), multiplicateurs par équipe et par forme
  calculés une fois à la configuration de la bataille (`src/progress/perks.ts`). Sans amélioration,
  tous valent 1 : duel, `?duel=`, `?demo`, `?bench=` et le rapport d'équilibre sont inchangés.
- **10 niveaux originaux** (sélection dans NIVEAUX, verrouillés tant que le précédent n'est pas
  gagné) : 1 Premier sang, 2 La ligne, 3 Pluie de flèches, 4 Cavaliers, 5 Le colosse, 6 Le Roi
  ennemi, 7 Tenaille, 8 Artillerie, 9 Charge lourde, **10 La ville** (rempart, porte, Roi).
  Valeurs ennemies 5 / 56 / 158 / 324 / 508 / 642 / 846 / 1 104 / 1 334 / 1 734 or, primes
  30 / 70 / 100 / 140 / 185 / 250 / 320 / 400 / 490 / 600 (repères du cahier §9 : 5, 56, 508, 1 725 et
  30, 70, 185, 600). Résultat : bouton « Niveau suivant ».
- **Terrain** (`src/data/terrain.ts`, `src/sim/walls.ts`, `src/render/walls.ts`) : murs et portes
  en blocs de 2×2 destructibles (mur 2 500 PV, porte 700 PV), propriété d'une armée (ses unités
  passent par sa porte). Collisions, ligne de vue des tireurs, et **contournement** par un champ de
  navigation (Dijkstra depuis l'armée adverse, recalculé tous les 15 ticks ou dès qu'un bloc tombe) :
  un bloc debout coûte 1 + PV/40 cases, si bien que les assaillants vont à la porte plutôt qu'au
  rempart. Les Pentagones bombardent les murs à distance ; structure x3 (Pentagone), x2 (Cerf-volant).
  Rendu instancié, couleur selon l'intégrité.
- **Sauvegarde** (`src/progress/save.ts`) : automatique dans `localStorage` (clé `rip2.sauvegarde.v1`,
  champ `version`), **Exporter** (fichier JSON) / **Importer** / Nouvelle campagne dans ARMÉE.
  Relue avec validation : fichier étranger, plus récent ou illisible refusé ; or négatif,
  améliorations sans prérequis, armée au-delà de la capacité corrigés.
- **Ordre en campagne** : choisi en préparation, verrouillé après COMBATTRE (aucun moyen de le
  changer pendant le combat).
- **Batailles d'essai** gardées : en bas de la liste NIVEAUX, ou par l'adresse `?essai` (réserve
  d'essai, toutes les formes, sans or).
- **`npm run progression`** (`scripts/progression.ts`) : joueur simulé à règle fixe (achats par
  priorités, recrutement réparti, formations automatiques `src/progress/autoformation.ts`) ;
  sort en erreur si un niveau est **impossible** (16 défaites) ou **gratuit** (gagné avec une armée
  réduite à 40 % de la valeur ennemie). Tableau dans `docs/PROGRESSION.md`.

### Vérifications
- `npm run typecheck`, `npm test` (**183 tests**, dont 96 nouveaux) et `npm run build` passent.
  - `tests/skills.test.ts` (68) : structure de l'arbre (62 nœuds, branches, prérequis, comptes du
    cahier), un test par déblocage et par capacité, **un test dédié par autre effet** (bataille
    avec / sans l'amélioration, même graine), et un test qui vérifie que chaque nœud est couvert.
  - `tests/walls.test.ts` (7) : découpe en blocs, contournement par la brèche sans traverser,
    porte du propriétaire, assaut de la porte, siège à distance, destruction.
  - `tests/progression.test.ts` (21) : or et notes, recrutement, achats, sauvegarde (export/import,
    corrections, sauvegarde automatique), `setOwned`, formations automatiques, niveau 1 gagnable
    avec les 5 Cercles.
- `npm run progression` : **aucun niveau impossible ni gratuit** (code 0), voir `docs/PROGRESSION.md`.
- **Parcours Playwright** `scripts/parcours-etape4.ts` (`npm run parcours:etape4`) : **39 contrôles
  réussis**, console vide : campagne neuve → Roi refusé → niveau 1 gagné (+48 or, DÉCISIVE,
  2 étoiles) → Niveau suivant → sélection (10 niveaux, 8 verrouillés) → arbre (62 nœuds) et achat →
  recrutement → Exporter (fichier) → Importer (fichier) → rechargement → niveau 10 avec Roi et
  Renforts (156 unités déployées, murs à 94,6 %, VICTOIRE en 73,4 s, +2 134 or) → `?essai` → `?duel=`.
  Captures `docs/captures/etape4-*.png`.
- `scripts/parcours-etape3.ts` mis à jour (il passe par `?essai`, AMÉLIORATIONS est désormais
  actif) : **41 contrôles réussis**, console vide.
- Vérifiés à part : `?demo` et `?bench=5000` (console vide) ; `npm run sim -- --rapport` donne
  exactement le même tableau qu'à l'étape 3.
- `npm run bench:sim` (même machine, sans GPU) : 5 000 unités 4,02 ms/tick (étape 3 : 3,83) ;
  30 000 mêlée 24,72 ms (23,17) ; 30 000 avec tirs 20,44 ms (19,12). Surcoût d'environ 5 %
  (multiplicateurs lus à chaque coup). Les objectifs GPU restent non vérifiés (aucun GPU).

### Pas fait (hors étape 4)
- Niveaux au-delà de 10 (villes 20, 30…), sons.
- Mesure sur un PC avec carte graphique.

### Choix pris
- [Choix] DÉCISIVE / HÉROÏQUE / MAÎTRISÉ définis par la valeur en or (voir plus haut) ;
  une égalité au temps limite compte comme une défaite.
- Capacités et coûts des unités : ceux du cahier. **Aucune statistique d'unité n'a été modifiée.**
- Les effets des améliorations sont des [Choix] réglables dans `EFFETS` (`src/data/skills.ts`).
- Les batailles de campagne utilisent une graine fixe : même armée, même placement, même ordre =
  même résultat. Seul le moment où l'on clique sur Renforts (temps réel) peut faire varier l'issue.
- Niveau 1 : 5 éclaireurs en échelon qui TIENNENT ; avec 5 Cercles groupés en MARCHE on les prend un
  par un (une ligne de 5 contre 5 donnait une destruction mutuelle).
- Niveau 8 : un seul Pentagone (300 or) au lieu de deux. Avec deux, 600 des 1 110 or ennemis
  étaient en artillerie peu utile au corps à corps, et le niveau était « gratuit » (gagné avec 40 %).
- HÉROÏQUE : le script vérifie à titre d'information qu'une armée réduite à 79 % de l'ennemie gagne
  avec les formations automatiques : c'est le cas sur 6 niveaux sur 10 ; ailleurs il faut une
  meilleure formation que le joueur simulé.

### Problèmes connus
- Les Renforts se posent en bloc (rangs par forme) centré sur le point cliqué, ramené dans la zone
  cyan. Ils ne tiennent pas compte des unités déjà présentes : si l'on clique sur sa propre armée,
  les deux se chevauchent un instant avant que la séparation les écarte.
- Le Pentagone reste faible à coût égal (0 % dans le rapport d'équilibre), comme à l'étape 2.

## Étape 3 : écran de préparation et caméras (2026-12-05)

Captures de référence : le dossier `captures-originales/` n'était sur aucune branche du dépôt.
Rien n'a été deviné : la disposition suit le cahier des charges (§2, §4, §5) et
`docs/OBSERVATIONS.md` est resté vide (une note y signale l'attente).

### Fait
- **Écran de préparation** (ouvert par défaut) :
  - palette des 8 formes en bas (icône, réserve placée / possédée, coût) ;
  - pinceau petit (7×7 cases) et grand (8×8), peinture en glissant, limitée à la zone cyan et aux
    unités possédées ; gomme unité par unité ; ANNULER (dernier coup de pinceau, 100 niveaux) ;
    EFFACER (annulable) ;
  - compteur en haut : unités placées / possédées, valeur en or, Roi, armée ennemie ;
  - zones de déploiement cyan et magenta dessinées au sol ;
  - outil Sélection : encadrer, **déplacer** en glissant le cadre, **copier**, **coller** (fantôme
    cyan qui suit le curseur, gris là où rien ne peut être posé), supprimer ;
  - **formations enregistrées** dans le navigateur (nom, liste, charger, supprimer ; 24 au plus)
    et brouillon gardé d'une visite à l'autre ;
  - **Roi** par double-clic (ou double tape) sur un Cercle déjà posé ; un seul par armée,
    un nouveau double-clic le déplace ou le retire ;
  - MARCHE / TENIR, COMBATTRE (désactivé tant que rien n'est peint) ;
  - NIVEAUX : 4 batailles d'essai (Escarmouche, Mur et archers, Charge de cavalerie, Grande
    bataille avec Roi), définies dans `src/data/prep.ts` ;
  - AMÉLIORATIONS visible mais désactivé (étape 4). Il n'y a pas encore de panneau RECRUTEMENT :
    la réserve d'essai fixe en tient lieu jusqu'à l'étape 4.
- **Combat** depuis la préparation : les unités partent exactement d'où elles ont été peintes
  (`placements` dans `BattleSetup`, champ imposé). Compteur cyan / magenta et barre de rapport de
  forces en haut ; **écran de résultat** (victoire / défaite / égalité, ennemis vaincus, pertes en
  unités et en or, Roi en vie ou tombé), avec « Recommencer » (retour à la préparation, formation
  conservée), « Rejouer le combat » et « Voir le champ ».
- **Vitesse** : Pause, x1, x2, x4 (touches Espace, 1, 2, 3). Le worker multiplie le temps donné
  à l'horloge et relève le plafond de rattrapage ; le résultat ne dépend pas de la vitesse (test).
- **Caméra Survol** en plus de 2D et 3D : rotation lente autour du centre de l'action, libre dès
  qu'on touche la vue, reprise après 4 s sans geste. Boutons 2D / 3D / Survol, touche C.
- **Lisibilité** : tailles en `rem` proportionnelles à l'écran (13 px de base en 1280×720, 32 px
  en 4K) ; le champ est cadré dans la partie de l'écran laissée libre par les panneaux.
- **Tactile** : un doigt peint ou utilise l'outil, deux doigts zooment et déplacent la vue
  (le geste en cours est alors annulé), double tape = Roi, cibles plus grandes au doigt.
- Toutes les commandes ont un raccourci clavier (infobulles).
- Toujours là : panneau Duel (T), `?duel=…`, `?demo`, `?bench=N`, `npm run sim`.

### Vérifications
- `npm run typecheck`, `npm test` (**87 tests**, dont 26 nouveaux dans `tests/prep.test.ts` :
  pinceaux, réserve, zone, grandes formes, gomme, Roi, copier/coller/déplacer, enregistrement et
  données corrompues, ANNULER, positions exactes en combat, déterminisme, vitesse sans effet
  sur le résultat, instantané de préparation) et `npm run build` passent.
- **Parcours Playwright** `scripts/parcours-etape3.ts` (`npm run parcours`) : **41 contrôles
  réussis**, console vide. Il fait : peinture → copier/coller → déplacer → ANNULER → gomme →
  hors zone → Roi → enregistrer / effacer / charger → niveaux → MARCHE/TENIR → COMBATTRE →
  Pause / x1 / x4 → Survol → résultat → Recommencer → rechargement de la page → 4K → tactile →
  `?duel=`. Vérifiés à part : `?bench=5000`, `?demo` et `?camera=3d` (console vide).
- Captures : `docs/captures/etape3-*.png` en 1280×720 ; en 3840×2160 la page est rendue à
  demi-résolution (`RIP2_ECHELLE_4K=0.5`, même mise en page, image 1920×1080), voir Problèmes connus.

### Pas fait (hors étape 3)
- Recrutement, or, coûts payés, niveaux de campagne, améliorations, sauvegarde de progression :
  étape 4.
- Captures du jeu d'origine non reçues, donc pas de comparaison de disposition.

### Choix pris
- Grille de peinture de 1 unité de longueur : une petite forme par case ; Hexagone, Pentagone,
  Cerf-volant et Chevron occupent un carré de `ceil(2 × rayon)` cases (aucun chevauchement au départ).
- Champ de la préparation : 100 × 76 avec deux zones de 32 × 64 séparées de 24, pour que les
  armées d'essai se touchent en quelques secondes. Valeurs dans `src/data/prep.ts`.
- **Aucune statistique d'unité n'a été modifiée.**
- Le double-clic ne couronne qu'une unité déjà posée : un double-clic sur une case vide peint
  d'abord, sans couronner l'unité qu'il vient de poser.
- Le Roi n'est pas repris quand on colle une copie (pas de deuxième Roi) ; il l'est quand on
  charge une formation enregistrée.
- Le rapport de forces en haut compte les unités (la valeur en or est affichée à côté).
- L'écran de résultat apparaît 1,2 s après la fin, pour voir les derniers soldats tomber.
- Au passage préparation ↔ combat, la vue est recadrée sauf si le joueur l'a déplacée lui-même.

### Problèmes connus
- La machine de test n'a pas de GPU (SwiftShader) : les images/s mesurées ne disent rien d'un vrai
  PC. En 3840×2160 réels, le Chromium de test plante à la capture (rendu logiciel) ; la 4K a donc
  été vérifiée avec la même mise en page à demi-résolution. À confirmer sur un vrai écran 4K.
- La caméra Survol vise le milieu des deux armées ; si elles sont très éloignées, les unités
  paraissent petites.
- Toujours ouverts depuis l'étape 2 : tampon d'événements plafonné à 4 096, archers à l'arrière
  qui tirent tard dans la bataille de 30 000.

## Étape 2 : combat (2026-12-05)

### Fait
- **Les 8 unités** dans `src/data/units.ts` avec les statistiques du cahier §3 (or, PV, dégâts,
  intervalle, portée, vitesse) et tous les multiplicateurs (« x1,75 contre Carré », « subit x0,70 des
  flèches »…). Ils sont précalculés dans une table `DAMAGE_MULT[attaquant × 8 + défenseur]`, vérifiée
  par un test.
- **Ciblage** : chaque unité vise l'ennemi vivant le plus proche, par une grille par équipe
  (`TeamGrid`) avec recherche en anneaux. La cible est réévaluée tous les 6 ticks, de façon décalée
  selon l'unité, et immédiatement si elle meurt. Une unité loin de tout ennemi marche vers le groupe
  ennemi le plus proche (grille grossière).
- **Mêlée**, **dégâts de zone** (Hexagone au corps à corps, boulet du Pentagone avec un événement
  d'explosion) et **charge de cavalerie** (Losange, Cerf-volant). Après 5 unités de course lancée,
  le premier coup fait x2 et repousse la cible selon les masses.
- **Projectiles vraiment simulés** : flèches et boulets en cloche, avec temps de vol, visée au point
  d'interception et dispersion tirée de la graine. Une cible qui s'écarte esquive (testé).
  Les **carreaux perçants** du Chevron sont rectilignes et traversent jusqu'à 6 ennemis.
- **Répartition du tir** : chaque unité porte les « dégâts en vol » qui la visent. Un archer ne
  choisit pas une cible déjà condamnée par les flèches en l'air s'il en a une autre (voir Choix pris).
- **Morts** retirées en fin de tick par compactage stable. Chaque mort produit un événement qui
  donne de **petits éclats** à l'écran. Les explosions donnent une onde et des éclats gris.
- **Poussée entre les lignes** : séparation pondérée par la masse. Une unité « en position »
  (tireur arrêté, TENIR) pèse 6x plus lourd face à ses alliés, donc les rangs arrière ne la font pas
  avancer.
- **Ordres** :
  - **MARCHE** : l'armée avance, continue de pousser au contact, et son front se resserre vers son
    axe (de 25,5 à 21,5 de large avant le contact dans le préréglage MARCHE contre TENIR).
  - **TENIR** : chaque unité garde sa place peinte. Elle peut s'en écarter d'une laisse de 1 unité
    pour frapper, puis elle y revient. La largeur et la profondeur sont conservées (mesuré : écart
    moyen à la place < 0,3 pendant la mêlée).
- **Le Roi** : un Cercle par armée, 10x PV et dégâts, alliés dans un rayon de 8 plus rapides de 30 %
  **au combat seulement** : seul un allié engagé (un ennemi dans son rayon de recherche) reçoit le
  bonus, donc la formation reste groupée pendant l'approche (`ROI.auraSeulementAuCombat`).
  Il est dessiné plus grand et plus clair, avec un halo au sol de la taille de l'aura.
- **Duel de test** (bouton « Duel » ou touche T, ouvert d'office) :
  - 7 préréglages, ou une composition libre par forme pour chaque camp, avec ordre, Roi et graine ;
  - bouton « Lancer le duel » ;
  - en fin de bataille, un bandeau affiche « Victoire cyan », « Victoire magenta » ou « Égalité »,
    avec la durée, les survivants et la valeur restante en or ;
  - l'adresse reprend le duel, ce qui permet de le partager :
    `?duel=triangle:100/carre:100&ordres=marche,tenir&roi=1,0&graine=42`.

  Le compteur affiche aussi l'état de la bataille, les ordres, la valeur des deux camps et le nombre
  de projectiles.
- **Simulateur sans affichage** `npm run sim` :
  - un duel au choix : `--cyan … --magenta … --ordres … --roi … --graine … --repetitions …` ;
  - le **rapport d'équilibre** à coût égal : `--rapport --budget 3000 --graines 2 --sortie …`.

  Le résultat est dans `docs/EQUILIBRE.md`.
- **`npm run bench:sim`** et **`?bench=N`** jouent maintenant une vraie bataille. Les fronts partent
  à 10 unités l'un de l'autre (`FIELD.ecartBanc`) pour que la mesure se fasse en plein combat.
  Le résultat donne aussi les morts et les projectiles pendant la mesure.
- **Tests** : 61 au total, dont 26 nouveaux dans `tests/combat.test.ts` :
  - multiplicateurs ;
  - déterminisme (empreinte de l'état complet tick par tick, duel rejoué à l'identique) ;
  - les 3 contres à coût égal (3 graines × 2 côtés) ;
  - MARCHE et TENIR (avance, place gardée, front resserré, poussée après le contact) ;
  - Roi (aura active au combat, inactive pendant l'approche) ;
  - flèche esquivée ou touchée après son vol, carreau perçant, boulet de zone, zone de l'Hexagone ;
  - aucune fuite de « dégâts en vol », charge x2 et recul ;
  - fin de bataille et comptes de valeur, égalité au temps limite ;
  - visée, lecture de l'adresse `?duel=`.

  Les anciens tests ont été adaptés : moteur construit depuis une description de bataille, et
  `TeamGrid` comparée à une recherche exhaustive.

### Équilibre à coût égal (3 000 or, `docs/EQUILIBRE.md`)
Taux de victoire moyen contre les 7 autres formes, MARCHE contre MARCHE, 4 batailles par paire.
Les résultats ne varient pas d'une graine à l'autre :

| Forme | Victoires moyennes | Remarque |
|---|---|---|
| Cercle | 71 % | perd seulement contre Triangle et Hexagone |
| Carré | 57 % | perd contre Cercle, Triangle et Hexagone |
| Triangle | 71 % | écrase aussi les Cercles (98 % de valeur gardée) |
| Losange | 57 % | |
| Pentagone | **0 %** | **signalé : trop faible ?** 10 Pentagones perdent contre tout |
| Hexagone | **86 %** | **signalé : trop fort ?** seul le Chevron le bat |
| Cerf-volant | **14 %** | **signalé : trop faible ?** ne bat que le Pentagone |
| Chevron | 43 % | |

Les 6 contres annoncés par le cahier sont tous tenus à 100 % : Triangle → Carré, Losange → Triangle,
Carré → Losange, Chevron → Hexagone, Chevron → Cerf-volant, Hexagone → Triangle.
**Aucune statistique n'a été modifiée.** Le test à coût égal défavorise sans doute les unités
chères, car 10 unités à 300 or font face à 3 000 Cercles. À rediscuter avant d'y toucher.

### Mesures réelles avec combat (même machine de test, sans GPU, SwiftShader)
`npm run bench:sim` (simulation seule, combat compris) :

| Unités | Fenêtre | ms/tick moyen | 95e centile | Budget utilisé |
|---|---|---|---|---|
| 5 000 | mêlée (3-13 s) | 3,83 | 4,43 | 11 % |
| 5 000 | mêlée + tirs (30-45 s) | 0,72 | 1,61 | 2 % |
| 30 000 | mêlée (3-13 s) | 23,17 | 25,09 | 70 % |
| 30 000 | mêlée + tirs (30-45 s) | 19,12 | 22,59 | 57 % |

Navigateur (`?bench=N`, HeadlessChrome 158, 1280×720, servi en HTTP simple par l'IP du réseau) :

| ?bench | Caméra | Images/s | Sim ms/tick | Ticks/s | Abandonnés | Morts pendant la mesure | Projectiles max |
|---|---|---|---|---|---|---|---|
| 5000 | 2D | 5,3 | 3,25 | 30 | 0 | 2 510 | 410 |
| 30000 | 2D | 2,9 | 23,78 | 29,8 | 6 | 11 449 | 440 |
| 5000 | 3D | 3,7 | 2,87 | 30 | 0 | 3 158 | 448 |
| 30000 | 3D | 2,5 | 18,22 | 30 | 0 | 22 937 | 1 871 |

- La simulation tient 30 ticks/s à 30 000 unités en plein combat, avec environ 30 % de marge sur
  ce processeur. Le bilan est le même qu'à l'étape 1 pour l'affichage : les images/s faibles
  viennent du rendu logiciel (SwiftShader) sur 2 cœurs partagés avec le worker. **Les objectifs
  60 images/s à 5 000 et 30 images/s à 30 000 ne sont toujours pas vérifiés**, faute de PC avec GPU.
- Lors du **premier passage** de `?bench=30000` en 2D, la page s'est figée 21 s (0 image mesurée).
  Le second passage a donné les chiffres ci-dessus et je n'ai pas pu reproduire le gel. Il faut le
  surveiller sur une vraie machine.
- La mesure commence 3 s après la première image. À 30 000 unités, ce moment dépend du temps de
  chargement, donc la fenêtre ne tombe pas au même instant de la bataille d'un passage à l'autre.
- Console vide sur toutes les pages (accueil, duels, Roi en 3D, unités lourdes, bancs). Toutes les
  requêtes vont vers le serveur local, avec `isSecureContext` = false et aucun `SharedArrayBuffer`.

### Pas fait (hors étape 2)
- Préparation (achat, pinceaux, double-clic pour couronner le Roi), caméra SURVOL, vitesses x2/x4 :
  étape 3. Dans le duel, le Roi est le Cercle le plus proche du centre de l'armée.
- Structures : les bonus « x3 / x2 contre les structures » sont dans les données mais n'ont pas
  encore de cible.
- Compétences de l'arbre (§5 et suivants).

### Choix pris
- **Valeurs [Choix]**, toutes dans `src/data/` :
  - **Unités** : portée mesurée de bord à bord, zone du boulet 2,5, zone de l'Hexagone 2,
    6 cibles par carreau ;
  - **Projectiles** : vitesses (flèche 16, boulet 13, carreau 34), dispersion de 5 % de la distance ;
  - **Charge** : 5 unités de course, x2, recul 6 ;
  - **Ordres** : laisse TENIR 1, pression au contact en MARCHE 0,35, resserrement 0,05 par s
    (plafonné à 25 % de la vitesse) ;
  - **Roi** : rayon d'affichage 0,6.
- **Visée au point d'interception** (`interceptTime`, racine exacte). La première version visait la
  position future calculée avec le temps de vol de la distance *actuelle*. Toutes les flèches
  tombaient alors court sur une cible qui avance (40 % de touches au lieu de 70 %).
- **Répartition du tir.** Sans elle, 100 archers visaient les 10 Carrés du premier rang et la moitié
  des flèches tombait sur des morts. Les Triangles perdaient alors leur contre contre les Carrés
  (0 victoire sur 4), ce qui contredisait le cahier. Avec la répartition, 69 % des flèches touchent
  et le contre tient. Elle concerne les flèches seulement (une cible par tir).
- Les morts sont retirées en fin de tick : deux unités qui se frappent au même tick se touchent
  toutes les deux. C'est déterministe et indépendant de l'ordre des index.
- Le temps de bataille s'arrête à la victoire. Le worker continue de tourner pour l'affichage.
- La convergence latérale de l'étape 1 (décalage de toute l'armée) est remplacée par le vrai
  ciblage et, en MARCHE, par le resserrement du front.
- **Décisions de l'utilisateur après la première version** :
  - l'aura du Roi ne joue qu'au combat. Avant, tous les alliés dans le rayon allaient 30 % plus vite
    dès le départ, ce qui ouvrait un trou derrière le Roi et des brèches sur les côtés. Captures
    après correction : `docs/captures/etape2-roi.png` (approche, bloc aligné) et
    `etape2-roi-combat.png` (mêlée) ;
  - en MARCHE, **chaque unité avance à sa propre vitesse** : la cavalerie d'une armée mixte arrive
    donc la première au contact, c'est voulu.
- L'égalité est déclarée à `COMBAT.dureeMaxDuel` = 300 s pour les duels, et aussi quand les deux
  armées meurent au même tick. La grande bataille n'a pas de limite.

### Problèmes connus
- Dans la grande bataille de 30 000 unités, les archers sont aux derniers rangs et ne tirent
  qu'après environ 30 s.
- Le tampon d'événements contient 4 096 entrées par instantané. Au-delà, des éclats manquent à
  l'écran (sans effet sur la simulation).

## Étape 1 : fondations (2026-12-05)

### Fait
- Projet **TypeScript strict + Vite 8 + Vitest 5**. Scripts : `dev`, `build`, `preview`, `typecheck`,
  `test`, `bench:sim`. `vite.config.ts` avec `base: './'`.
- Les documents (`AGENTS.md`, `docs/`, `deploy/`) se trouvaient seulement sur la branche
  `prompts-arena`. Ils ont été intégrés tels quels à cette branche, sans modification, pour qu'ils
  arrivent dans `main` avec l'étape 1. `deploy/` n'a pas été modifié.
- **Simulation** (`src/sim`) dans un Web Worker, pas fixe de 30 Hz, structure de tableaux typés,
  grille spatiale (tri par comptage) et séparation entre unités pondérée par la masse.
  Aléatoire à graine et déterminisme vérifié au bit près.
- **Rendu** (`src/render`) WebGL2 instancié sans bibliothèque : 8 prismes de formes, un appel de
  dessin par forme. Interpolation entre ticks, sol sombre avec grille, zones teintées cyan et magenta.
- **Scène de démonstration** : 3 000 unités par défaut, cyan à gauche et magenta à droite, avec les
  8 formes rangées par rangs. Les deux armées avancent l'une vers l'autre et se poussent, sans combat.
- **Caméras 2D et 3D** : déplacement en glissant (le sol suit le curseur), zoom vers le curseur
  (molette ou pincer), rotation 3D (clic droit, Maj + glisser, A/E en AZERTY), ZQSD/flèches.
  Boutons 2D, 3D, Cadrer, Pause, Recommencer.
- **Compteur** : images/s, unités (total, cyan, magenta), ms/tick et ticks/s réels, nom du GPU.
- **Banc d'essai** `?bench=N` (option `&camera=3d`) : 3 s de préchauffage, puis 10 s de mesure.
  Résultat affiché en français, exposé dans `window.__RIP2_BENCH__` et écrit dans la console.
  `npm run bench:sim` mesure la simulation seule sous Node.
- 34 tests : générateur aléatoire, horloge, grille comparée à une recherche exhaustive, avancée,
  vitesses, séparation, non-traversée, déterminisme, instantanés, maillages, caméras, couleurs,
  banc d'essai.
- `docs/ARCHITECTURE.md` et `dist/` commité.

### Mesures réelles (machine de test : sandbox Arena, sans GPU)
- **Machine** : VM Linux x86_64, Intel Xeon @ 2,60 GHz, **2 cœurs logiques**, 3 Go de RAM,
  **aucun GPU**. Navigateur : Chromium 158 sans affichage. WebGL2 passe par **SwiftShader**
  (rendu logiciel sur le processeur). Fenêtre 1280 × 720, densité de pixels 1.
- Jeu servi depuis `dist/` en HTTP simple, ouvert par l'IP réseau et non par `localhost` :
  `isSecureContext = false`, `SharedArrayBuffer` absent, console vide.

| `?bench=` | Caméra | Images/s moyennes | Simulation (ms/tick) | Ticks/s (cible 30) | Ticks abandonnés |
|---|---|---|---|---|---|
| 5 000 | 2D | 7,5 | 1,98 | 30 | 0 |
| 30 000 | 2D | 3,1 | 15,96 | 30 | 0 |
| 5 000 | 3D | 4,0 | 2,11 | 30 | 0 |
| 30 000 | 3D | 2,5 | 19,33 | 30 | 0 |

Simulation seule sous Node 22 (`npm run bench:sim`, même machine, 20 s de bataille) :
5 000 unités = 2,58 ms/tick (95e centile 3,43) ; 30 000 unités = 14,83 ms/tick
(95e centile 19,63), soit 44 % du budget de 33,3 ms.

**Lecture** : la simulation tient 30 Hz à 30 000 unités sur ce processeur, sans tick abandonné.
Les images/s, en revanche, mesurent le rasteriseur logiciel SwiftShader, qui partage les 2 cœurs
avec la simulation. Elles **ne disent rien** des objectifs « 60 images/s à 5 000 » et
« 30 images/s à 30 000 » sur un PC avec carte graphique. Ces objectifs restent **non vérifiés**
tant que `?bench=5000` et `?bench=30000` n'ont pas été lancés sur une vraie machine.
Aucune valeur n'a été extrapolée.

### Pas fait (hors étape 1)
- Combat, statistiques des unités, ordres MARCHE/TENIR, Roi (étape 2).
- Préparation, pinceaux, caméra SURVOL, vitesses x2/x4 (étape 3). Une pause simple existe déjà.
- Pas de mesure sur un PC avec GPU (aucun n'était disponible).

### Choix pris
- WebGL2 brut plutôt que Three.js : 8 appels de dessin instanciés suffisent, pas de dépendance d'exécution.
- Échelle : 1 unité de monde ≈ un pas de soldat (rayon du Cercle 0,4). Vitesse en jeu =
  vitesse « cahier » × 0,6 (`MOVEMENT.echelleVitesse`). Rayons, hauteurs et masses sont des [Choix]
  regroupés dans `src/data/units.ts`.
- **2 passes de séparation** par tick. Avec une seule passe, environ 10 % des paires
  s'interpénétraient de plus de moitié au moment du contact ; avec deux, aucune (mesuré à 3 000 unités).
  Chaque paire est traitée une seule fois, ce qui a fait passer le tick de 29,5 à 15,5 ms
  à 30 000 unités.
- La convergence latérale décale l'armée entière (écart entre les deux centres) au lieu d'attirer
  chaque soldat vers le centre adverse : cela évitait que l'armée se comprime sur elle-même.
- Orientation affichée toujours tournée vers l'adversaire. Elle sert uniquement au rendu et
  n'influence pas la simulation.
- Le rythme des ticks affiché est mesuré avec l'horloge du worker (tick et temps dans l'en-tête),
  pas à la réception des messages. Un premier banc affichait à tort jusqu'à 127 ticks/s, à cause
  d'instantanés en retard reçus pendant la mesure. Corrigé, et couvert par un test.
- Worker en module ES (`worker.format: 'es'`) : il faut un navigateur récent
  (Chrome/Edge 80+, Firefox 114+, Safari 15+).
- Touches par position physique (`event.code`) : ZQSD en AZERTY = WASD en QWERTY.

### Problèmes connus
- Sans combat, les armées finissent par se contourner et continuer jusqu'au bord opposé.
  C'est attendu à cette étape ; le ciblage de l'ennemi le plus proche viendra à l'étape 2.
- La 2e passe de séparation réutilise la grille du tick : une paire très proche d'une frontière de
  case peut être manquée pour cette passe (effet négligeable, rattrapé au tick suivant).
- La simulation n'alloue rien par tick. L'échange avec le rendu crée seulement l'enveloppe JS du
  tampon transféré et une vue `Float32Array` : c'est inévitable sans `SharedArrayBuffer`.
