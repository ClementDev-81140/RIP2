# Architecture de RIP2

```
src/
  data/     Toutes les valeurs réglables : unités et multiplicateurs (units.ts), combat, ordres,
            projectiles, charge, Roi (combat.ts), champ, démo, préréglages de duel (battle.ts),
            couleurs, caméra, effets, banc d'essai
  sim/      Simulation pure + worker (aucun accès au DOM ni à WebGL)
  render/   WebGL2 instancié, caméras, géométrie des formes
  ui/       Compteurs, contrôles souris/tactile/clavier, panneau de duel, banc d'essai
  main.ts   Assemble le tout (thread principal)
tests/      Vitest (simulation, grille, déterminisme, caméras, données, banc d'essai)
scripts/    Outils Node sans affichage (npm run sim, npm run bench:sim)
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
  leurs effectifs par forme, leur ordre et leur Roi, temps limite). `pause` met en pause.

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
- `Camera` : 2D orthographique de dessus et 3D perspective en orbite. Le déplacement « attrape » le
  sol (le point sous le curseur suit le curseur) et le zoom se fait vers le curseur.

## Règles à garder
- Toute valeur d'équilibrage ou de couleur va dans `src/data/`.
- Cyan `#00E5FF` = joueur, magenta `#FF2BD6` = ennemi.
- Pas de CDN, de police distante, de service worker ni d'API réservée au HTTPS. `base: './'`.
- Après toute modification : `npm run typecheck && npm test && npm run build`, puis commiter `dist/`.
