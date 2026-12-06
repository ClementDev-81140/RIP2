# RIP2 : cahier des charges

## 0. Fiabilité des informations
- **[Officiel]** : page Steam du jeu original.
- **[Fans]** : wikis de joueurs, en partie tirés de la démo. Non vérifié, parfois contradictoire.
- **[Choix]** : décision prise pour RIP2 faute d'information. À corriger via `OBSERVATIONS.md`.

## 1. Concept [Officiel]
Auto-battler incrémental : on commence avec quelques formes et on bâtit une armée de dizaines
de milliers. On peint ses troupes sur le champ de bataille, on choisit MARCHE ou TENIR, on lance
le combat. Chaque soldat et chaque projectile est simulé individuellement. Les ennemis vaincus
rapportent de l'or même en cas de défaite ; les soldats tombés reviennent à la bataille suivante.

## 2. Direction visuelle
- Minimaliste, formes géométriques, fond sombre, front de contact lumineux [Fans/Choix].
- Joueur **magenta `#FF2BD6`**, ennemi **cyan `#00E5FF`** (inversion demandée dans
  `docs/RETOURS_COULEURS.md`) ; unités, projectiles, particules, mini-barres, zones de déploiement,
  liseré des murs et portes, aperçus de pose, flèches d'ordres, jauges, tuiles et pouvoirs suivent
  la même règle. Interface (boutons actifs, sélection, curseurs, COMBATTRE, titres, focus) :
  **magenta** comme le joueur, texte sombre sur fond magenta (WCAG AA) ; le cyan ne désigne que
  l'ennemi ; or pour l'argent, les pouvoirs et les erreurs.
- Neutres (terrain, murs, eau) : gris et tons sombres désaturés, bien distincts des deux équipes [Choix].
- Pas de chiffres de dégâts ni de barres de vie sur chaque soldat [Fans].
- La forme doit rester reconnaissable en dézoomant (contour, taille).
- Trois caméras : **2D** (dessus), **3D** (isométrique/perspective), **SURVOL** (cinématique/libre) [Officiel].
- Contrôle de la vitesse de jeu (pause, x1, x2, x4) [Fans/Choix].

## 3. Unités [Fans, données de la démo]
| Unité | Rôle | Or | PV | Dégâts | Intervalle (s) | Portée | Vitesse | Particularités |
|---|---|---|---|---|---|---|---|---|
| Cercle | infanterie | 1 | 10 | 4 | 0,70 | 0,75 | 3 | seul pouvant devenir Roi |
| Carré | mur | 3 | 28 | 6 | 0,90 | 1,5 | 3 | x1,5 contre Losange ; subit x0,70 des flèches, x0,35 de la cavalerie |
| Triangle | archer | 3 | 12 | 7 | 2,47 | 16,5 | 3 | x1,75 contre Carré |
| Losange | cavalerie | 5 | 40 | 11 | 1,15 | 1,4 | 5 | x1,5 contre Triangle ; subit x0,55 des flèches ; charge |
| Pentagone | artillerie | 300 | 200 | 10 (zone) | 6,30 | 40 | 3 | x3 contre les structures |
| Hexagone | colosse | 300 | 1800 | 14 (zone) | 1,20 | 4,5 | 3 | subit : mêlée x0,80, flèches x0,30, explosifs x0,50, cavalerie x0,30, carreaux x1,20 |
| Cerf-volant | cavalerie lourde | 300 | 800 | 30 | 0,60 | 3,8 | 5 | x2 contre structures ; subit flèches x0,50, carreaux x0,42 |
| Chevron | baliste d'élite | 1000 | 2400 | 400 (perçant) | 2,10 | 33 | 3 | x1,5 contre les grosses unités |

Capacité de départ (puis augmentée par l'arbre) [Fans, valeurs de base déduites des totaux] :
Cercle 100, Carré 50, Triangle 50, Losange 20, Pentagone 2, Hexagone 4, Cerf-volant 4,
Chevron [Choix] 1.

## 4. Combat
- Chaque unité vise l'ennemi le plus proche ; la forme de la formation décide des affrontements [Fans].
- **MARCHE** : l'armée avance, continue après le contact, le front se resserre.
  **TENIR** : les unités gardent leur position peinte, largeur et profondeur conservées [Fans].
- En Campagne, l'ordre est verrouillé après COMBATTRE [Fans].
- **Ordres par groupe** [Choix, retours de l'étape 4 ; demandes de joueurs] : avec l'outil **Ordres**
  (ex-« Sélection », RETOURS_PREPARATION), un groupe d'unités reçoit son propre ordre, qui remplace
  celui de l'armée pour lui ; toucher un groupe commandé ou sa flèche le resélectionne en entier, ses
  réglages s'affichent et se modifient, « Supprimer l'ordre » le rend à l'ordre de l'armée :
  - **MARCHE** ou **TENIR** (tout le combat) ; sans sélection, MARCHE/TENIR s'appliquent à toute l'armée ;
  - **ATTENDRE puis MARCHER** : le groupe tient sa place 1 à 60 s (frappe ce qui entre à portée,
    sans poursuivre), puis marche ;
  - **FLÈCHE** (remplace le trajet à 3 points) : glisser du groupe vers sa destination, puis courber
    la flèche avec la poignée du milieu ; poignée et pointe restent déplaçables jusqu'à COMBATTRE.
    Le groupe suit la courbe échantillonnée (1 à 6 points selon la courbure) en contournant les
    murs, se bat s'il croise l'ennemi en route, puis reprend ; au bout, il marche. Les anciens
    trajets enregistrés (formations, sauvegardes) se chargent et se suivent tels quels ;
  - ATTENDRE et FLÈCHE se combinent ; 16 groupes au plus par armée ;
  - le numéro du groupe, sa flèche et son attente sont dessinés sur le terrain ; en combat, un compte
    à rebours s'affiche jusqu'au départ ;
  - les ordres suivent copier, coller, déplacer, ANNULER, les formations enregistrées et la sauvegarde ;
    les anciennes formations sans ordres se chargent toujours ;
  - verrouillés après COMBATTRE en Campagne, comme l'ordre de l'armée.
- Collisions et poussée : les lignes plient, des brèches s'ouvrent [Officiel/Fans].
- **Roi** : double-clic sur un Cercle en préparation (après achat). 10x PV et dégâts, alliés proches
  30 % plus rapides, un seul par armée [Fans].
- Fin : une armée détruite. Limite de temps sur certains niveaux [Fans].

## 5. Préparation [Fans]
Palette des formes en bas ; glisser pour peindre dans sa zone, dans la limite des unités possédées ;
ANNULER (un coup entier) ; EFFACER ; boutons AMÉLIORATIONS, NIVEAUX, MARCHE/TENIR, COMBATTRE.
Outils de formation : copier, coller, déplacer, enregistrer [Officiel/Fans].

[Choix, RETOURS_PREPARATION] **Pinceau et gomme** (remplacent les pinceaux 7x7 / 8x8) :
- deux outils, **Pinceau** (P) et **Gomme** (X), chacun avec sa taille en **unités par coup**, de 1
  à 1 000 : curseur logarithmique, saisie directe, raccourcis 1 / 10 / 50 / 100 / 500 / 1 000,
  touches [ et ] (ou - et +) et Ctrl+molette ; tailles retenues dans le navigateur (pinceau 50 et
  gomme 10 au départ) ;
- un coup pose exactement N unités (bloc à peu près carré autour du curseur) quand la place et la
  réserve le permettent, sinon ce qui tient ; une grosse forme compte pour 1 ; la gomme retire les
  N unités les plus proches ; un coup s'annule d'un seul ANNULER.

[Choix, RETOURS_PREPARATION] **Aperçu avant de poser** : pinceau, collage, formation chargée et
déplacement montrent les unités exactes qui seront posées (forme et nombre affiché) ; les cases
impossibles (hors zone, occupées, au-delà de la réserve) sont grises ; la gomme surligne les unités
qu'elle retirera. Ce qui est posé est identique à l'aperçu. Au doigt : appuyer montre l'aperçu,
glisser le déplace, relâcher pose. Une formation chargée attend une confirmation (Entrée ou toucher).

[Choix, retours de l'étape 4] **Barre du bas = recrutement** (plus de panneau Armée ni de colonne
RECRUTEMENT) :
- l'or est affiché en grand dans la barre du bas, à côté de COMBATTRE, et se met à jour partout
  dès un achat ;
- chaque tuile de forme montre en grand « **Armée** possédés / capacité » (ex. 50 / 100) avec une
  jauge, puis à part « À placer : N » ou « Tout est placé », et le prix « N or/u » ; boutons
  **+1**, **+10** et **Max** dont le nom complet (bulle et lecteur d'écran) dit l'achat et son prix
  (« +1 : acheter 1 Triangle pour 3 or ») ; légende des tuiles en bulle ; lisible aux 4 tailles du
  test de chevauchement ; un bouton impossible reste visible, grisé, et dit pourquoi (or,
  capacité, « Plus de place sur le champ ») ; « Max » respecte l'or, la capacité et la place ;
  acheter ne déclenche pas de peinture ;
- « **Places : occupées / disponibles** » (cases de toute l'armée possédée / place du §6) dans la
  barre du bas, en campagne ; bouton **TOUT PLACER** : pose toute la réserve dans les cases libres
  (si la place libre est trop morcelée pour les grosses formes, l'armée entière est reposée en
  bloc ; ANNULER revient en arrière) ;
- une forme verrouillée montre et achète son déblocage, avec les mêmes prérequis que l'arbre ;
- un achat est définitif : ANNULER ne l'annule pas ;
- pas d'achat en Essai ni en Duel (tuiles sans boutons) ;
- bouton **SAUVEGARDE** : exporter, importer, nouvelle campagne ;
- outil Ordres avec une sélection : un panneau d'ordres apparaît au-dessus de la barre (voir §4,
  ordres par groupe) ; outil Pinceau ou Gomme : le panneau de taille.

**Écrans** : aucun texte coupé ni bloc qui en recouvre un autre de 390x844 à 3840x2160. Sur petit
écran, les boutons secondaires passent dans un menu et la barre du bas défile horizontalement,
l'or, l'ordre et COMBATTRE restant visibles. Un test automatique le vérifie à 390x844, 600x535,
1280x720 et 3840x2160.

## 6. Or [Fans, interprétation à confirmer ; parts réduites après test, RETOURS_EQUILIBRAGE]
- Départ : 0 or, 5 Cercles gratuits.
- Niveau non réussi auparavant : chaque ennemi vaincu paie la **part d'or du niveau**, victoire ou
  défaite (40 % chez les fans) : 35 % aux niveaux 1 à 10 ; [Choix, après test] aux niveaux 11 à 50,
  part propre à chaque niveau (`partOr`, donnée de niveau) qui baisse progressivement : 31,9 % au
  niveau 11, 14 % au 20, 2,6 % au 30, 0,65 % du 45 au 50.
- Première victoire : prime de niveau en plus (voir §9).
- Niveau rejoué : 10 % de la valeur des ennemis vaincus aux niveaux 1 à 10 (20 % chez les fans) ;
  ensuite, la part d'or du niveau × 10 / 35.
- Notes : DÉCISIVE +25 %, MAÎTRISÉ (3 étoiles) +25 % (+50 % chez les fans).
- Valeurs dans `src/data/campaign.ts` (`ECONOMIE`). Retour du propriétaire après les niveaux 1 à
  10 : « on gagne trop d'or ». Repère : un joueur adroit (premier essai, DÉCISIVE partout) ne doit
  jamais pouvoir tout acheter et doit choisir entre recruter et améliorer (`npm run progression`).
  Mesuré (`docs/PROGRESSION.md`) : avec la part d'or par niveau, il ne peut pas tout acheter avant le
  niveau 46 (99 % au niveau 45) ; avec 35 % partout, il le pouvait dès le niveau 23.
- **Place sur le champ** [Choix] : les cases occupées par toute l'armée possédée (1 case par
  forme de base, 4 pour Pentagone, Cerf-volant et Chevron, 9 pour l'Hexagone) ne dépassent jamais
  la surface de la plus grande zone de déploiement des niveaux débloqués (donnée de niveau,
  calculée). Un achat au-delà est refusé (« Plus de place sur le champ »). Une ancienne sauvegarde
  au-dessus de la limite perd l'excédent (le moins d'or par case d'abord), remboursé au prix d'achat.
- Aucune perte définitive de troupes.
- [Choix] DÉCISIVE = victoire avec au moins 50 % de la valeur de son armée en vie.
  HÉROÏQUE [Choix, RETOURS_PREPARATION ; remplace « moins de 80 % de l'armée ennemie »] = victoire
  avec une armée **placée** valant au plus le **plafond en or du niveau** (`plafondHeroique`,
  donnée de niveau), affiché avant la bataille (« HÉROÏQUE : gagner avec une armée de N or au
  maximum ») sur la jauge et dans l'écran des niveaux. Les unités laissées en réserve ne comptent
  pas. Niveaux 1 à 10 : plafond tiré d'une armée gagnante réelle, avec les seules améliorations
  disponibles alors, plus une marge (`docs/PROGRESSION.md`, `tests/heroique.test.ts`) ; niveau 1 :
  4 or, on gagne en laissant un Cercle de côté. Niveaux 11 à 50 : l'ancienne règle convertie en or.
  MAÎTRISÉ = DÉCISIVE et HÉROÏQUE obtenues sur le même niveau.

## 7. Arbre de compétences [Fans, démo]
Achats définitifs. Format : `id` Nom, coût en or, prérequis, effet. Racine `circles` gratuite.
Les déblocages de formes (`squares`, `triangles`, `diamonds`, `pentagons`, `hexagons`, `kites`,
`chevrons`) s'achètent aussi depuis la tuile de la forme dans la barre du bas, aux mêmes conditions ;
les effectifs (`*cap*`) fixent la capacité affichée sur chaque tuile [Choix, retours de l'étape 4].

**Économie**
- `e_chest` Trésor de guerre, 150, circles : +10 % d'or des batailles
- `e_mastery` Maîtrise, 260, e_chest : +20 % d'or sur les niveaux 3 étoiles
- `e_bounties` Primes, 700, e_mastery : +10 or par unité lourde/élite tuée
- `a_arms` Armes combinées, 900, e_chest : +5 % cadence par type d'unité présent
- `a_reserves` Réserves, 450, a_arms : garder jusqu'à 25 % de l'armée, à déployer dans les 30 premières s [Choix, retours de l'étape 4 ; 15 s auparavant]

**Cercle et Roi**
- `ccap1/2/3` Effectifs I-III, 40/250/1050, en chaîne depuis circles : +300/+600/+1100
- `c_general` Le Roi, 160, ccap1 · `c_voice` Voix de commandement, 200, c_general : rayon d'aura x2
- `c_kingsarmor` Armure royale, 450, c_general : Roi subit -90 %
- `c_blades` Lames vives I, 40, circles : +10 % attaque · `c_blades2` II, 700, c_blades : +50 % cadence
- `c_latch` Agrippement, 250, ccap2 : ralentit lourds/élites de 25 %
- `c_mitosis` Mitose, 300, ccap2 : 15 % qu'un Cercle tombé se divise en deux
- `c_kegs` Barils de poudre, 350, c_mitosis : 6 % qu'un Cercle tombé explose

**Carré et Hexagone**
- `squares` Carrés, 5, circles · `scap1/2/3` 40/240/1150, en chaîne : +100/+200/+350
- `s_pikes` Longues piques, 40, squares : +25 % portée
- `s_wall` Mur de boucliers, 200, scap1 : -4 % de dégâts par Carré adjacent, max -32 %
- `s_thorns` Épines, 400, s_wall : renvoie 50 % des dégâts de mêlée
- `s_pavise` Pavois I, 450, scap1 : bloque le 1er projectile · `s_pavise2` II, 900, s_pavise : les 2 premiers
- `s_mail` Cotte de mailles, 450, scap2 : +25 % PV
- `hexagons` Hexagones, 350, scap2 · `hcap1` 700, hexagons : +6 · `hcap2` 1500, hcap1 : +10
- `h_plate` Plaques de fer, 700, hcap1 : +30 % PV · `h_wide` Choc large, 1100, hexagons : +25 % rayon
- `h_bastion` Bastion, 1300, h_plate : alliés proches subissent -25 %

**Triangle, Pentagone, Chevron**
- `triangles` Triangles, 5, circles · `tcap1/2/3` 45/280/2000, en chaîne : +100/+200/+350
- `t_rapid` Tir rapide I, 40, triangles : +10 % · `t_rapid2` II, 1000, t_rapid : +15 %
- `t_barbed` Flèches barbelées, 250, tcap1 : ralentit de 25 % pendant 2 s
- `t_longbows` Arcs longs, 450, tcap1 : +15 % portée
- `t_pierce` Flèches perçantes, 600, t_longbows : 2e cible à 10 %
- `t_fire` Flèches enflammées, 900, t_barbed : brûlure
- `pentagons` Pentagones, 350, tcap2 · `pcap1` 700, pentagons : +3 · `pcap2` 1500, pcap1 : +5
- `p_longguns` Longs canons, 1300, pentagons : +20 % portée
- `p_splash` Grande explosion, 1400, pcap1 : +15 % de zone
- `chevrons` Chevron, 3000, pcap2

**Losange et Cerf-volant**
- `diamonds` Losanges, 5, circles · `dcap1/2/3` 50/280/1150, en chaîne : +50/+150/+200
- `d_sabres` Sabres affûtés I, 40, diamonds : +10 % attaque · `d_sabres2` II, 800, d_sabres : +50 % cadence
- `d_blooded` Baptême du sang, 400, dcap1 : cadence x2 pendant 4 s après une charge
- `d_lance` Lance, 650, d_blooded : première charge plus longue et plus forte
- `kites` Cerfs-volants, 350, dcap2 · `kcap1` 700, kites : +6 · `kcap2` 1500, kcap1 : +10
- `k_mounts` Montures fraîches, 900, kites : cadence +70 %
- `k_dread` Effroi, 1600, kcap2 : ennemis proches attaquent 40 % moins vite

## 8. Modes [Officiel + Fans]
1. **Campagne** : 50 niveaux, armée et or conservés.
2. **Tactique** : armée imposée, ni recrutement ni or, pas de Roi ; puzzles de placement et d'ordres.
3. **Commandement** : armée de campagne, ordres en temps réel et pouvoirs coûtant une ressource de bataille.
   [Choix] pouvoirs : Ralliement (vitesse), Pluie de flèches, Rempart (dégâts subis réduits).
4. **Rassemblement** : budget neuf à chaque bataille, on choisit son armée ; rien n'est conservé.

[Choix, étape 6] Menu principal à l'ouverture (bouton « Modes » en préparation pour y revenir) :
- Tactique : 15 puzzles originaux (`src/data/tactique.ts`), graine fixe par puzzle ; chacun a une
  solution vérifiée par `tests/modes.test.ts`, et aucune disposition automatique ne le résout.
- Rassemblement : 15 défis à budget fixe (`src/data/rassemblement.ts`), formes permises et Roi par
  défi ; achats +1 / +10 / Max dans les cases de forme, « Rendre l'armée » rembourse tout.
- Commandement : niveaux débloqués de la campagne, armée et améliorations de la campagne (sans
  réserve), ni or ni étoiles. En combat : cible (armée, groupe de la préparation ou forme),
  CHARGER, TENIR, ALLER ICI ; ressource Bataille (40 au départ, +2,5 par seconde, 100 au plus) ;
  Ralliement 30 (vitesse ×1,6, 8 s), Pluie de flèches 45 (70 flèches), Rempart 40 (dégâts subis
  ×0,5, 10 s). Valeurs dans `src/data/commandement.ts`.
- Tactique et Rassemblement ne lisent ni n'écrivent la sauvegarde de campagne : leur progrès
  (puzzles et défis réussis, record) a sa propre clé ; Commandement lit la sauvegarde sans l'écrire.
5. **Bac à sable** : éditeur de niveaux (terrain, bâtiments, rivières, zones de déploiement, les deux
   armées), sauvegarde, export/import JSON ; unités débloquées en les rencontrant ailleurs ;
   écran des atouts regroupant les améliorations.

[Choix, étape 7] Bac à sable :
- Éditeur en panneau latéral (le champ reste visible) : mur, porte, bâtiment, roc, rivière, pont
  (glisser un rectangle, grille de 2), gomme du terrain, zones magenta et cyan (sans chevauchement),
  pinceau et gomme de l'armée cyan (1 à 1 000 unités par coup), ordre et Roi cyan, taille du
  champ (40 × 30 à 280 × 240, centré), chronomètre et objectif, Annuler. L'armée magenta se peint avec
  les outils habituels de la préparation, sans limite pour les formes débloquées.
- Écran ATOUTS : les améliorations à effet de bataille, par branche, à cocher pour chaque armée, ni
  or ni prérequis ; celles qui n'ont pas de sens pour l'ennemi sont grisées côté cyan (comme dans
  les niveaux de campagne) ; le Roi magenta demande « Général ».
- Fichier `rip2-niveau` version 1 (détails dans `docs/NIVEAUX.md`) : le format des niveaux de
  campagne, plus `joueur` (armée magenta, atouts, Roi). Un fichier est vérifié en entier avant de
  remplacer le niveau en cours ; un fichier de niveau de campagne s'importe aussi. 40 niveaux
  enregistrés au plus, 30 000 unités par armée, 400 rectangles de terrain.
- Déblocage : une forme est débloquée dès qu'elle apparaît dans une bataille d'un autre mode (dans
  l'une ou l'autre armée, vagues et réserve comprises) ou dans l'armée de campagne possédée ; au
  départ, le Cercle seulement. Les formes verrouillées restent visibles, grisées.
- Tester (COMBATTRE) : graine fixe, ni or, ni étoiles, ni progression. Le Bac à sable a ses propres
  clés de stockage (niveaux, brouillon, rencontres) et ne touche jamais la sauvegarde de campagne.

## 9. Campagne (niveaux originaux)
- Niveaux 1-10 : plaine, formations simples. 11-20 : flanc refusé, rivières et ponts.
- 21-30 : hordes en vagues. 31-40 : couloirs, fortifications, noyau dur. 41-50 : variantes plus intenses.
- Villes (murs, portes, brèches) aux niveaux 10, 20, 30, 40, 50 [Fans].
- Repères de difficulté [Fans, démo à 25 niveaux, chiffres incohérents entre eux] :

| Niveau | Valeur ennemie (or) | Prime 1re victoire (fans) | Prime RIP2 [Choix] |
|---|---|---|---|
| 1 | 5 | 30 | 30 |
| 2 | 56 | 70 | 80 |
| 5 | 508 | 185 | 100 |
| 10 | 1725 | 600 | 250 |
| 15 | 4620 | 1300 | 300 |
| 20 | 11613 | 2250 | 350 |
| 25 | 24012 | 3450 | 300 |
| 30 | - | - | 250 |
| 45 à 50 | - | - | 150 |

[Choix, RETOURS_EQUILIBRAGE] Primes des niveaux 1 à 10 : 30, 80, 100, 80, 100, 120, 140, 170,
200, 250. [Choix, part d'or par niveau] Niveaux 11 à 50 : 260 au niveau 11, 350 au niveau 20, puis
150 aux niveaux 45 à 50 (`scripts/generer-niveaux.ts`) ; les anciennes primes (310 à 4 200) suffisaient
à elles seules à tout acheter vers le niveau 38. L'or vient surtout de la part d'or du niveau (§6).
La zone de déploiement du joueur est une donnée de niveau (`zoneJoueur`) : les grandes batailles
l'agrandissent, et la place disponible pour l'armée avec elle (§6).

[Choix] Étaler cette courbe sur 50 niveaux, jusqu'à des batailles d'environ 30 000 unités,
puis ajuster avec un simulateur sans affichage. Compositions et cartes **inventées pour RIP2**.

## 10. Sauvegarde, son, confort
- Sauvegarde automatique dans le navigateur (localStorage/IndexedDB), versionnée, avec
  export/import en fichier. La sauvegarde reste sur l'appareil qui joue.
- Sons synthétisés par WebAudio ou créés pour le projet. [Choix, étape 8] Tous synthétisés au vol
  (`src/data/sons.ts`) ; volumes général, bataille, interface et coupure dans l'écran Options, avec
  la qualité d'affichage, les particules et les secousses (`src/data/options.ts`).
- Jouable souris + clavier ; tactile (tablette) en bonus.
- Succès locaux. [Choix, étape 8] 21 succès (`src/data/succes.ts`), clé de stockage à part.

## 11. Performance
Le Raspberry Pi ne fait que distribuer les fichiers : le calcul se fait sur l'appareil qui joue.
Objectifs sur PC : 60 images/s à 5 000 unités ; au moins 30 images/s à 30 000 sur un PC avec carte graphique.
Inclure un banc d'essai accessible par `?bench=30000`.

## 12. Hors périmètre pour l'instant
Multijoueur ; types d'unités supplémentaires du jeu complet (des joueurs en citent 14,
statistiques non disponibles).
