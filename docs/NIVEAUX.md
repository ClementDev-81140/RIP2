# Niveaux de campagne : format JSON

Les 50 niveaux sont des fichiers JSON dans `src/data/levels/` (`n01.json` … `n50.json`), lus et
validés au chargement par `src/data/levels/index.ts` (un fichier incorrect lève une erreur claire,
en français, qui nomme le niveau et le champ fautif). Les niveaux 1 à 10 sont écrits à la main ; les
niveaux 11 à 50 ont été écrits avec `node scripts/generer-niveaux.ts` (cartes et compositions
décrites en quelques lignes, effectifs calculés pour viser une valeur ennemie), puis équilibrés avec
`npm run progression`. **Les fichiers JSON font foi** : on peut les retoucher à la main ; relancer le
générateur écrase n11 à n50 (`node scripts/generer-niveaux.ts --verifier` compare sans écrire).

Ajouter un niveau : créer `nXX.json`, puis l'ajouter à la liste entre `// <imports>` et
`// </imports>` dans `src/data/levels/index.ts` (les numéros doivent se suivre).

## Repère

Unités de monde : 1 = côté d'une case de peinture (un Cercle). Le joueur (magenta) est à gauche
(x < 0), l'ennemi (cyan) à droite (x > 0) ; à l'écran la caméra tourne le champ (magenta en bas).
Le terrain est découpé en blocs de 2 × 2 (`TERRAIN.case`) alignés sur le coin du champ : des
coordonnées paires tombent juste.

## Champs

| Champ | Obligatoire | Description |
|---|---|---|
| `numero` | oui | 1 à 50, dans l'ordre des fichiers |
| `id` | oui | `n01` … `n50` (clé de la sauvegarde : ne pas renommer) |
| `nom`, `description` | oui | textes affichés (français) |
| `ordre` | oui | `marche` ou `tenir` : ordre de toute l'armée ennemie |
| `roi` | non | `true` : le Cercle le plus central de l'ennemi est son Roi |
| `prime` | oui | or de la première victoire |
| `partOr` | non | part de la valeur des ennemis tués reçue tant que le niveau n'est pas gagné, entre 0 et 1 (défaut : 0,35 ; niveaux 11 à 50 : courbe `PARTS_OR` du générateur) ; rejoué : × 10 / 35 |
| `plafondHeroique` | oui | HÉROÏQUE : armée placée de N or au plus |
| `dureeMax` | oui | chronomètre (s) |
| `objectif` | non | `aneantir` (défaut) : détruire l'armée ennemie, vagues comprises ; au chronomètre, égalité (= défaite). `survivre` : le joueur gagne s'il lui reste une unité au bout du chronomètre |
| `champ` | non | rectangle `{minX, minY, maxX, maxY}` du champ de bataille (défaut : 100 × 76) |
| `zoneJoueur`, `zoneEnnemie` | non | zones de déploiement (défaut : celles de l'écran de préparation) |
| `blocs` | oui | armée ennemie (voir ci-dessous) |
| `terrain` | non | rectangles de terrain (voir ci-dessous) |
| `vagues` | non | renforts ennemis (voir ci-dessous) |
| `ameliorations` | non | améliorations de l'armée ennemie, vagues comprises : identifiants de l'arbre (`src/data/skills.ts`) à effet de combat seulement (refusés : économie, effectifs, déblocages, Roi, mitose — liste `EFFETS_HORS_ENNEMI`) |

### Blocs

`{"forme": "carre", "x": 20, "y": 0, "profondeur": 3, "largeur": 14}` : un rectangle d'unités
centré en (x, y), `profondeur` rangs (le long de x) de `largeur` unités (le long de y). Les grosses
formes occupent plusieurs cases (Hexagone 3 × 3, Pentagone, Cerf-volant et Chevron 2 × 2). Une
unité qui chevaucherait une autre est ignorée (les tests vérifient que chaque bloc est posé en entier).

Options d'un bloc (ordres par groupe, comme pour le joueur ; au plus 16 blocs à ordre propre) :
- `"ordre": "tenir"` ou `"marche"` : remplace l'ordre de l'armée pour ce bloc ;
- `"attente": 20` : le bloc attend 20 s (1 à 60) puis marche — flanc refusé, ordre oblique ;
- `"trajet": [x1, y1, x2, y2, x3, y3]` : 1 à 3 points de passage, puis l'ennemi le plus proche
  (manœuvre de contournement).

### Terrain

`{"type": "eau", "x0": -2, "y0": -40, "x1": 2, "y1": 40}`. Le dernier rectangle décrit l'emporte
(une porte posée sur un mur, un pont posé sur l'eau).

| Type | Marche | Tirs | Destructible | Usage |
|---|---|---|---|---|
| `mur` | bloque | bloque | oui (2 500 PV) | rempart de ville, redoute ; appartient à l'ennemi |
| `porte` | bloque l'assaillant, s'ouvre pour l'ennemi | bloque | oui (700 PV) | entrée d'une enceinte |
| `batiment` | bloque | bloque | non | maisons, ruelles, goulets |
| `roc` | bloque | bloque | non | rochers, défilés |
| `eau` | bloque | laisse passer | non | rivières (on tire par-dessus) |
| `pont` | laisse passer | laisse passer | non | passage sur l'eau |

Propriétés dans `src/data/terrain.ts` (`TERRAIN_TYPES`), couleurs dans `src/data/colors.ts`
(`WALL_COLORS`, gris et teintes sombres désaturées).

### Vagues

`{"temps": 30, "ordre": "marche", "blocs": [ … ]}` : à 30 s de bataille, les blocs apparaissent
(positions absolues dans le champ, en général derrière l'armée ennemie ou aux bords haut et bas).
La victoire n'est acquise qu'une fois la dernière vague entrée et détruite. Leur valeur compte dans
la valeur ennemie (or gagné, notes) dès qu'elles sont entrées.

### Améliorations ennemies [Choix]

À l'étape 5, le joueur pouvait posséder tout l'arbre vers le niveau 20 (avec la part d'or par niveau,
le joueur simulé le finit au niveau 38 : `docs/PROGRESSION.md`). Une armée améliorée vaut
alors environ trois fois son or face à une armée nue : 20 % de l'armée maximale battait le niveau
21. Le générateur donne donc des améliorations à l'ennemi par tranche : 21-30 lames, mailles, tir
rapide, sabres ; 31-40 la plupart des améliorations de statistiques (12) ; 41-50 les mêmes plus
épines, flèches barbelées, hexagones larges et sabres sanglants (16). La valeur ennemie (or) ne
change pas.

Un premier essai donnait aux niveaux 41-50 toutes les améliorations qui ont un sens pour l'ennemi
(30) : l'armée maximale, entièrement améliorée, perdait alors les niveaux 41, 42, 46, 47 et 49. La
tranche 41-50 a été réduite jusqu'à ce que l'armée maximale gagne chaque niveau
(`npm run niveaux:blocages`), tout en gardant une marge (voir `docs/PROGRESSION.md`).

## Navigation

Chaque armée suit un champ de flux (Dijkstra sur la grille du terrain, 8 voisins sans couper les
coins) vers les ennemis, recalculé tous les 15 ticks (les deux armées décalées d'un demi-cycle) et
dès qu'un bloc tombe. Chaque case garde une direction précalculée (`aim`) : le pilotage d'une unité
coûte une lecture de tableau, quel que soit le nombre d'unités. Les murs et portes ennemis coûtent
1 + PV / 40 cases : les assaillants préfèrent une porte ou un détour court à un rempart. L'eau, les
bâtiments et les rochers sont infranchissables (coût infini).

**Bouchon.** Seule l'unité dont la case suivante du chemin est un bloc ennemi le frappe. Devant une
porte étroite, la foule se serre le long du battant et ne le frappe jamais : elle attend son tour.
Une unité presque à l'arrêt (vitesse sous `TERRAIN.bouchonVitesse` = 25 % de la sienne) frappe donc
une porte ennemie voisine à sa portée (ou un pan de mur entamé jusqu'aux PV d'une porte), même hors
de son chemin. Un mur intact n'est pas visé : la foule ne s'arrête pas pour saper un rempart. Au
niveau 40, l'armée maximale passait 259 s avec 139 unités bloquées devant une porte ; avec cette
règle, 169 s et aucune.

## Contrôles automatiques

`tests/levels.test.ts` : 50 niveaux numérotés, villes aux niveaux 10, 20, 30, 40 et 50, thèmes par
tranche, repères de valeur du cahier, blocs posés en entier, aucune unité sur un obstacle, terrain
hors de la zone du joueur, chaque bloc ennemi accessible à pied depuis la zone du joueur, refus des
fichiers incorrects.

`npm run niveaux:blocages` (`scripts/niveaux-blocages.ts`, options `--de 11 --a 50`) : chaque niveau
joué avec l'armée maximale en formation automatique. Une unité en MARCHE qui bouge de moins de 1,5
en 20 s sans ennemi à sa portée (réelle) + 6, alors que l'ennemi a des unités sur le champ, est
**en file** si au moins 5 alliés l'entourent (elle attend derrière un front, le long d'un mur vers
une porte) et **bloquée** sinon, ou si elle reste immobile et sans combat 120 s d'affilée. La plus
longue attente de chaque niveau est relevée. Le script relève aussi
le temps de calcul par tick (moyenne et pire fenêtre de 2 s) et l'effectif simultané maximal ;
code 1 si une unité est bloquée.

`?bench=n48` dans l'adresse du jeu : banc d'essai sur un niveau (armée maximale, rangs, MARCHE) ;
20 s de préchauffage pour arriver à la mêlée, puis 20 s de mesure des images par seconde.

`npm run progression` : équilibre (voir `docs/PROGRESSION.md`). `npm run parcours:etape5` : niveaux
dans le navigateur (préparation, vagues, plus gros niveau, banc d'essai).

## Fichiers du Bac à sable (`rip2-niveau`, version 1)

Le Bac à sable exporte et importe des fichiers JSON (`src/sandbox/level.ts`, réglages dans
`src/data/bacasable.ts`). Ils reprennent les champs des niveaux de campagne ci-dessus, avec ces
différences :

| Champ | Obligatoire | Description |
|---|---|---|
| `format` | oui | `"rip2-niveau"` (un fichier sans `format` mais avec `blocs` est lu comme un niveau de campagne) |
| `version` | oui | `1` ; une version plus récente est refusée avec un message |
| `nom` | non | 40 caractères au plus (défaut : « Niveau importé ») |
| `numero`, `id`, `description`, `prime`, `partOr`, `plafondHeroique` | non | ignorés (sans objet hors campagne) |
| `dureeMax` | non | 10 à 3 600 s (défaut : 180) |
| `champ` | non | centré ou non, 40 × 30 à 280 × 240 |
| `blocs` | non | armée cyan (peut être vide) |
| `ameliorations` | non | atouts de l'armée cyan (mêmes règles que les niveaux de campagne) |
| `joueur` | non | `{ "ordre": "marche", "blocs": [...], "roi": [x, y], "ameliorations": [...] }` : armée magenta (mêmes blocs que l'armée cyan), Cercle à la position `roi` couronné, atouts magenta (améliorations à effet de bataille ; le Roi magenta demande `c_general`) |

Contrôles à l'import (tout est vérifié avant de remplacer le niveau en cours ; le message nomme
l'armée, le bloc et le champ fautifs) : JSON valide, 2 Mo au plus, types de chaque champ, formes
connues, zones dans le champ, sans chevauchement et d'au moins 4 de côté, terrain dans le champ
(400 rectangles au plus), 30 000 unités au plus par armée et par vague, identifiants d'améliorations
connus. Au chargement, les unités magenta sans place dans leur zone sont comptées dans le message, et les
formes encore verrouillées sont gardées mais signalées (non peignables).

Exemple minimal :

```json
{
  "format": "rip2-niveau",
  "version": 1,
  "nom": "Gué",
  "ordre": "marche",
  "dureeMax": 180,
  "champ": { "minX": -50, "minY": -38, "maxX": 50, "maxY": 38 },
  "terrain": [
    { "type": "eau", "x0": -2, "y0": -38, "x1": 2, "y1": 38 },
    { "type": "pont", "x0": -2, "y0": -4, "x1": 2, "y1": 4 }
  ],
  "blocs": [{ "forme": "carre", "x": 26, "y": 0, "profondeur": 4, "largeur": 16 }],
  "joueur": { "ordre": "tenir", "blocs": [{ "forme": "cercle", "x": -26, "y": 0, "profondeur": 6, "largeur": 20 }] }
}
```
