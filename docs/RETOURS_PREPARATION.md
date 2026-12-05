# Retours de jeu sur la préparation (5 décembre 2026, soir)

## Prompt pour Arena

```
Récupère les derniers commits de ta branche. Lis AGENTS.md, docs/RETOURS_PREPARATION.md et
docs/JOURNAL.md. Réalise la section « Travail demandé », rien d'autre, dans la Pull Request en cours.
Si docs/RETOURS_EQUILIBRAGE.md n'est pas encore réalisé, fais-le d'abord, dans un commit séparé.
Annonce ton plan, respecte la « définition de terminé », mets à jour le cahier des charges
(§4 et §5) et montre des captures.
À la fin, commite et envoie sur GitHub tout ce que tu as fait (code, tests, docs, captures, dist/),
puis confirme le numéro du dernier commit présent sur la branche.
```

## Travail demandé
Ces demandes du propriétaire remplacent les anciennes tailles de pinceau (7x7 et 8x8) et le
trajet à 3 points.

### 1. Taille réglable du pinceau et de la gomme
Aujourd'hui la gomme n'enlève qu'une unité et le pinceau pose au minimum 49 unités.
- Un réglage de taille en **nombre d'unités par coup, de 1 à 1 000** : curseur à progression
  logarithmique, saisie directe et raccourcis 1, 10, 50, 100, 500, 1 000.
- Le pinceau et la gomme ont chacun leur taille, mémorisée.
- Un seul outil Pinceau (il remplace petit et grand) et un outil Gomme.
- Le nombre demandé est exact quand la place et le stock le permettent (bloc à peu près carré).
  Les grosses unités comptent pour 1 chacune.
- L'aperçu sous le curseur montre la zone réellement touchée. Raccourcis clavier ou Ctrl + molette
  pour changer la taille. Un coup de pinceau ou de gomme s'annule en une fois.

### 2. Ordres modifiables et flèche courbe
- Renommer l'outil « Sélection » en **« Ordres »** (copier, coller, déplacer y restent).
- Un clic ou une touche sur un groupe qui a un ordre, ou sur sa flèche, le sélectionne en entier,
  sans avoir à l'encadrer à nouveau. Ses réglages actuels s'affichent et sont tous modifiables
  (MARCHE/TENIR, attente, flèche), avec « Supprimer l'ordre ».
- Remplacer le trajet à 3 points par **une seule flèche** : on tire du groupe vers la destination,
  puis on **courbe la flèche avec une poignée en son centre**. La poignée et la pointe restent
  déplaçables à tout moment avant COMBATTRE.
- Le groupe suit la courbe dessinée (échantillonnée en points de passage), combat en route,
  reprend, et contourne les murs.
- Les anciens trajets enregistrés restent chargeables.

### 3. Tuiles des unités plus claires
Aujourd'hui, avec une capacité de 100 et 50 achetés, la tuile affiche « 50/50 » (placés / possédés),
ce qu'on lit comme une capacité pleine.
- En grand : **« 50 / 100 »** = possédés / capacité, avec le mot « Armée » et une jauge.
- En dessous, séparément : **« À placer : N »** (ou « Tout est placé »).
- Prix et boutons d'achat identifiés comme tels. Une courte légende ou infobulle explique les termes.
- Lisible aux quatre tailles d'écran du test des chevauchements.

### 4. Aperçu des unités avant de les poser
- Avant tout dépôt (pinceau, collage, formation, déplacement), les unités qui vont être posées
  apparaissent **en surbrillance** à leur emplacement exact, avec leur forme et leur nombre.
- Les emplacements impossibles (hors zone, occupés, stock épuisé) se distinguent en gris.
- À la gomme, les unités qui vont être retirées sont mises en surbrillance.
- Au tactile : appuyer montre l'aperçu, qu'on peut faire glisser ; relâcher pose.

### 5. La note HÉROÏQUE doit être atteignable
Le propriétaire la juge impossible. Aujourd'hui il faut gagner avec une armée valant moins de 80 %
de l'armée ennemie (`seuilHeroique`). Le dernier tableau de `docs/PROGRESSION.md` ne la trouvait
possible avec des formations automatiques que sur une partie des niveaux.
- Remplace le seuil unique par un **plafond d'or par niveau**, affiché avant le combat
  (« HÉROÏQUE : gagner avec une armée de N or au maximum ») sur la jauge et l'écran des niveaux.
- Pour chacun des 10 niveaux, fournis une armée sous le plafond qui gagne réellement, avec les
  seules améliorations disponibles à ce stade, et un test qui la rejoue. Prévois une marge :
  la victoire ne doit pas dépendre d'un placement à la case près.
- Au niveau 1, vérifie que le joueur peut comprendre qu'il faut laisser des unités de côté.
- Donne le tableau niveau / valeur ennemie / plafond / armée gagnante.

## Tests attendus
Tailles 1, 10 et 1 000 (pose et gomme), annulation ; re-sélection et modification d'un ordre ;
flèche courbée suivie en combat ; aperçu identique à ce qui est posé ; HÉROÏQUE gagnée sur les 10 niveaux ; ancien trajet relu ; texte des tuiles avec 50 possédés sur 100.
