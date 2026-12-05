# Journal de construction de RIP2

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
