# RIP2

Jeu de bataille automatique dans le navigateur : on peint son armée de formes **magenta**,
on donne un ordre, et on regarde des milliers de soldats affronter l'armée **cyan**. L'interface
est magenta, comme votre armée : tout ce qui est cyan appartient à l'ennemi.
Projet personnel, inspiré du genre de *We March as One* (dux), avec code, visuels,
sons, textes et niveaux originaux.

| Fichier | Rôle |
|---|---|
| [`docs/PROMPTS_ARENA.md`](docs/PROMPTS_ARENA.md) | **Commence ici** : les prompts à copier dans Arena, dans l'ordre |
| [`docs/CAHIER_DES_CHARGES.md`](docs/CAHIER_DES_CHARGES.md) | Description complète du jeu |
| [`docs/OBSERVATIONS.md`](docs/OBSERVATIONS.md) | Tes notes en jouant à la démo originale (corrige le cahier des charges) |
| [`docs/RASPBERRY_PI.md`](docs/RASPBERRY_PI.md) | Héberger le jeu chez toi |
| [`AGENTS.md`](AGENTS.md) | Règles permanentes pour l'agent |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Organisation du code (simulation, rendu, interface, données) |
| [`docs/JOURNAL.md`](docs/JOURNAL.md) | Ce qui a été fait à chaque étape, choix, mesures, problèmes connus |
| [`docs/PROGRESSION.md`](docs/PROGRESSION.md) | Progression simulée sur les niveaux 1 à 50, avant / après équilibrage, joueur adroit (`npm run progression`) |

## Commandes
```bash
npm install
npm run dev        # serveur de développement (http://localhost:5173)
npm run typecheck  # vérification TypeScript
npm test           # tests Vitest
npm run build      # reconstruit dist/ (à commiter)
npm run preview    # sert dist/ comme le Raspberry Pi
npm run bench:sim  # coût de la simulation seule (combat compris), sans affichage
npm run sim -- --joueur triangle:100 --ennemi carre:100 --repetitions 3   # un duel sans affichage
npm run sim -- --rapport --sortie docs/EQUILIBRE.md                     # équilibre à coût égal
npm run progression                           # joueur simulé sur les niveaux 1 à 10 (erreur si un niveau est impossible ou gratuit)
npm run adroit -- journal.log                 # or du joueur adroit recalculé depuis un journal de npm run progression
npm run parcours -- http://localhost:4173/   # parcours Playwright de l'écran de préparation (après npm run preview)
npm run parcours:etape4 -- http://localhost:4173/   # parcours Playwright de la campagne
npm run parcours:modes -- http://localhost:4173/    # parcours Playwright du menu principal et des modes (étape 6)
npm run modes                                  # rejoue les solutions des puzzles Tactique et des défis Rassemblement
npm run parcours:bacasable -- http://localhost:4173/  # parcours Playwright du Bac à sable et de l'éditeur (étape 7)
npm run parcours:finitions -- http://localhost:4173/  # chaque mode de bout en bout, sons, options, succès (étape 8)
npm run parcours:couleurs -- http://localhost:4173/ tests/fixtures/stockage-a514e08.json  # couleurs inversées, anciennes sauvegardes
npm run sim:empreinte          # empreinte de 6 batailles : doit rester identique après une optimisation
npm run bench:navigateur -- http://localhost:4173/ 5000 30000   # ?bench= dans un vrai navigateur (Playwright)
```
Pour les parcours, installer une fois le navigateur : `npx playwright install chromium`.

## Jouer
La page s'ouvre sur le **menu principal** (bouton « Modes » en haut à droite pour y revenir) :
- **Campagne** : les 50 niveaux, armée et or conservés (détails ci-dessous) ;
- **Tactique** : 15 puzzles, armée imposée, ni or ni Roi ; NIVEAUX liste les puzzles (avec un
  indice) ; trouver le placement et les ordres qui gagnent ;
- **Commandement** : votre armée de campagne sur les niveaux débloqués, ni or ni étoiles ; en
  combat, le panneau du bas à droite choisit la cible (Armée, G1… pour les groupes de la
  préparation, ou une forme ; on peut aussi toucher un groupe sur le champ), donne CHARGER, TENIR ou
  ALLER ICI (puis toucher la destination) et lance les pouvoirs Ralliement, Pluie de flèches et
  Rempart (choisir, puis toucher le champ) payés en points de **Bataille** gagnés pendant le combat ;
- **Rassemblement** : 15 défis, un budget neuf à chaque fois ; acheter avec +1 / +10 / Max dans les
  cases de forme (formes interdites grisées), « Rendre l'armée » rembourse ; rien n'est conservé ;
- **Bac à sable** : vos propres batailles. ÉDITEUR ouvre un panneau à gauche : peindre le terrain
  (mur, porte, bâtiment, roc, rivière, pont : glisser un rectangle ; gomme), tracer les zones de
  déploiement, peindre l'armée cyan (forme, unités par coup), son ordre et son Roi, la taille du
  champ, le chronomètre ; Annuler (Ctrl+Z), Échap ferme. L'armée magenta se peint comme d'habitude,
  sans limite. ATOUTS : les améliorations de chaque armée, à cocher. NIVEAUX : enregistrer sous un
  nom, charger, exporter / importer un fichier JSON (vérifié, message clair sinon ; format dans
  `docs/NIVEAUX.md`). COMBATTRE teste le niveau. Une forme se débloque quand on l'a rencontrée dans
  un autre mode (le Cercle d'emblée).

**Options** (bouton en haut à droite, ou dans le menu principal) : volume général, de la bataille
et de l'interface, couper le son ; qualité d'affichage (basse, moyenne, haute : résolution du
dessin) ; particules (aucune, réduites, normales, abondantes) ; secousses de l'écran. Elles sont
gardées dans le navigateur et ne changent rien aux batailles. Les sons sont fabriqués par le
navigateur (WebAudio), sans fichier ; ils démarrent au premier clic ou à la première touche.
**Succès** : 21 succès locaux (victoires, notes, Roi en vie, ennemis vaincus, puzzles, défis,
niveau enregistré…), annoncés en jeu ; la liste montre ceux qui restent, avec leur progression.

Tactique, Rassemblement et Bac à sable ne touchent jamais la sauvegarde de campagne (ils ont leurs
propres clés) ; Commandement la lit sans l'écrire. L'adresse retient le mode (`?mode=tactique&defi=t03`).

La **campagne** commence au niveau 1, avec 0 or et 5 Cercles, à l'écran de préparation :
- en haut : NIVEAUX (les 50 niveaux, débloqués un à un, et les batailles d'essai), ARMÉE
  (recruter avec l'or, exporter / importer / recommencer la sauvegarde), AMÉLIORATIONS (l'arbre des
  62 améliorations : clic pour le détail, « Acheter » ou double-clic) et l'or disponible ;
- l'or vient des batailles : une part de la valeur des ennemis tués tant que le niveau n'est pas
  gagné (même en cas de défaite : 35 % aux niveaux 1 à 10, puis une part propre à chaque niveau qui
  baisse jusqu'à 0,65 %, affichée dans NIVEAUX), une prime à la première victoire, moins en rejouant ; notes
  DÉCISIVE (+25 %), HÉROÏQUE, MAÎTRISÉ (+25 % de plus) et étoiles par niveau ; HÉROÏQUE = gagner
  avec une armée placée de N or au plus (plafond affiché avant la bataille et dans NIVEAUX : on
  peut laisser des unités de côté) ;
- l'armée possédée doit tenir dans la zone de déploiement : « Places : occupées / disponibles » en
  bas (Cercle, Carré, Triangle, Losange : 1 case ; Pentagone, Cerf-volant, Chevron : 4 ;
  Hexagone : 9) ; TOUT PLACER pose toute la réserve ;
- la progression est enregistrée automatiquement dans le navigateur.

Préparer l'armée :
- choisir une forme dans la palette du bas (touches 1 à 8 ; chaque tuile montre « Armée
  possédés / capacité » avec une jauge, « À placer : N » et le prix), puis **glisser** dans la zone
  magenta avec le **Pinceau** (P) ; la **Gomme** (X) retire des unités. Chacun a sa taille, en unités
  par coup, de 1 à 1 000 (curseur, saisie, boutons 1 / 10 / 50 / 100 / 500 / 1 000, touches [ et ]
  ou Ctrl+molette), gardée d'une visite à l'autre ; un coup pose exactement ce nombre (en bloc à peu
  près carré) si la place et la réserve le permettent ;
- **aperçu avant de poser** : sous le curseur (ou au doigt, tant qu'il appuie) les unités exactes
  qui seront posées, avec leur nombre ; les cases impossibles sont grises ; la gomme surligne les
  unités qu'elle retirera ; même chose pour coller, déplacer et charger une formation (Entrée ou
  toucher pour confirmer) ; ANNULER (Ctrl+Z) défait un coup entier, EFFACER vide le champ ;
- **double-clic** (ou double tape) sur un Cercle : il devient le **Roi** (un seul par armée ; en
  campagne, il faut l'amélioration « Le Roi ») ;
- outil **Ordres** (O) : encadrer des unités, ou toucher un groupe déjà commandé (ou sa flèche)
  pour le resélectionner en entier ; le panneau montre et modifie ses ordres (MARCHE / TENIR,
  ATTENDRE 0 à 60 s, FLÈCHE, « Supprimer l'ordre ») ; **FLÈCHE** : glisser du groupe vers sa
  destination, puis courber avec la poignée du milieu (poignée et pointe restent déplaçables jusqu'à
  COMBATTRE) ; aussi glisser le cadre pour **déplacer**, Copier (Ctrl+C), Coller (Ctrl+V puis clic),
  Supprimer (Suppr) ;
- Formations : enregistrer / charger des formations (dans le navigateur) ; la formation en cours
  est gardée d'une visite à l'autre ;
- MARCHE / TENIR (M), puis **COMBATTRE** (Entrée) : l'ordre ne change plus pendant le combat ;
- en combat : Pause (Espace), x1 / x2 / x4 (touches 1, 2, 3), caméras 2D / 3D / Survol (C),
  Cadrer (F), Infos (I). L'écran de résultat propose « Recommencer » (retour à la préparation,
  formation conservée) et « Niveau suivant ». Avec l'amélioration « Réserves », le bouton Renforts
  permet, pendant les 15 premières secondes, de poser la réserve d'un clic sur le champ.

Autres modes (adresse) :
- `?mode=campagne`, `?mode=tactique`, `?mode=commandement`, `?mode=rassemblement` (et `&defi=r04`) :
  ouvre directement un mode, sans le menu ;
- `?essai` : ouvre une bataille d'essai (réserve d'essai, toutes les formes, sans or) ;
- banc d'essai : ajouter `?bench=5000` ou `?bench=30000` à l'adresse (et `&camera=3d` pour la vue 3D) ;
- `&qualite=basse|moyenne|haute`, `&particules=aucune|reduites|normales|abondantes`, `&son=0|1` :
  remplacent les options pour cette visite seulement (rien n'est enregistré) ;
- duel de test : bouton « Duel » (touche T), ou une adresse comme
  `?duel=triangle:100/carre:100&ordres=marche,tenir&roi=0,0&graine=42` ;
- `?demo` (et `?graine=N`) : la grande bataille de démonstration de l'étape 1.
