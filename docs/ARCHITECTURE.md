# Architecture de RIP2

```
src/
  data/     Toutes les valeurs réglables (formes, vitesses, couleurs, champ, caméra, banc d'essai)
  sim/      Simulation pure + worker (aucun accès au DOM ni à WebGL)
  render/   WebGL2 instancié, caméras, géométrie des formes
  ui/       Compteurs, contrôles souris/tactile/clavier, banc d'essai
  main.ts   Assemble le tout (thread principal)
tests/      Vitest (simulation, grille, déterminisme, caméras, données, banc d'essai)
scripts/    Outils Node sans affichage (npm run bench:sim)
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
  limites du champ, génération…), puis 6 flottants par unité `prevX, prevY, x, y, orientation, équipe`,
  **rangés par forme**.

## Simulation (`src/sim`)
- `World` : structure de tableaux (`Float32Array`/`Uint8Array`) allouée une fois.
  Aucun objet par soldat ni par tick.
- `SpatialGrid` : grille uniforme reconstruite à chaque tick par **tri par comptage**
  (stable, donc déterministe). Taille de case = 2 × le plus grand rayon.
- `stepWorld` : marche vers l'adversaire, puis **2 passes de séparation** (Jacobi : lecture des
  positions du début de passe). Chaque paire n'est examinée qu'une fois (case + 4 voisines
  « en avant »), et la poussée est répartie selon la masse.
- **Déterminisme** : `Rng` à graine (mulberry32, entiers 32 bits). Seules les opérations IEEE exactes
  (`+ - * / sqrt`) influencent les positions ; `atan2` ne sert qu'à l'orientation affichée.
  Même graine = positions identiques au bit près (testé).
- `SimEngine` regroupe le tout sans API de navigateur : utilisable dans le worker, les tests et Node.

## Rendu (`src/render`)
- WebGL2 brut, sans bibliothèque. Une géométrie de prisme par forme (dessus en éventail + flancs).
  **Un appel `drawElementsInstanced` par forme** (8 au maximum) + 1 pour le sol. Comme WebGL2
  n'a pas de *baseInstance*, on décale les pointeurs d'attributs d'instance pour chaque forme.
- En 2D, seul le dessus est dessiné, avec une taille minimale à l'écran pour rester lisible
  en dézoomant. En 3D, les flancs sont ombrés.
- Le sol est dessiné par un shader : grille anti-crénelée, bordure, zones de déploiement teintées.
- `Camera` : 2D orthographique de dessus et 3D perspective en orbite. Le déplacement « attrape » le
  sol (le point sous le curseur suit le curseur) et le zoom se fait vers le curseur.

## Règles à garder
- Toute valeur d'équilibrage ou de couleur va dans `src/data/`.
- Cyan `#00E5FF` = joueur, magenta `#FF2BD6` = ennemi.
- Pas de CDN, de police distante, de service worker ni d'API réservée au HTTPS. `base: './'`.
- Après toute modification : `npm run typecheck && npm test && npm run build`, puis commiter `dist/`.
