# Rééquilibrage après test des niveaux 1 à 10 (5 décembre 2026)

Retour du propriétaire : « les 10 niveaux sont bien, mais on gagne trop d'or et on peut acheter
plus d'unités qu'on peut en poser ».

## Prompt pour Arena

```
Récupère les derniers commits de ta branche. Lis AGENTS.md, docs/RETOURS_EQUILIBRAGE.md et
docs/JOURNAL.md. Réalise la section « Travail demandé », rien d'autre, dans la Pull Request en cours.
Annonce d'abord ton plan. Relance toutes les vérifications, donne le tableau de progression
avant/après, mets à jour le cahier des charges (§6 et §9), docs/PROGRESSION.md et le journal.
```

## Constats mesurés (commit da2c77c)
- Zone de déploiement du joueur : **2 048 cases**.
- Emprise : Cercle, Carré, Triangle, Losange = 1 case ; Pentagone, Cerf-volant, Chevron = 4 ;
  Hexagone = 9.
- Capacités avec tout l'arbre : **3 971 unités, 4 224 cases**, soit plus du double de la zone.
  Avec les Effectifs II des quatre formes de base : déjà 1 920 cases, sans aucune unité lourde.
- Niveaux 1 à 10 : 5 271 or sans note, 7 907 avec DÉCISIVE partout, 10 542 si tout est MAÎTRISÉ,
  sans compter les rejeux. La valeur ennemie du niveau 10 est de 1 738 or.

## Travail demandé

### 1. On ne peut pas acheter ce qu'on ne peut pas poser
- Les cases occupées par **toute l'armée possédée** ne dépassent jamais la place disponible
  (surface de la zone de déploiement, calculée et non écrite en dur).
- La barre du bas affiche « Places : occupées / disponibles ».
- Un achat impossible est grisé avec la raison « Plus de place sur le champ » ; « Max » respecte
  à la fois l'or, la capacité et la place.
- Toute armée achetable doit pouvoir être posée en entier, y compris avec un mélange d'unités de
  tailles différentes. Ajoute un bouton « Tout placer » si aucun moyen simple ne le permet,
  et un test sur des mélanges au maximum.
- Sauvegarde existante au-dessus de la limite : retirer l'excédent, le rembourser au prix d'achat
  et l'annoncer. Les formations enregistrées restent chargeables.
- Pour l'étape 5 : la taille de la zone devient une donnée de niveau, afin que les grandes
  batailles puissent l'agrandir. La limite est alors celle de la plus grande zone débloquée.

### 2. Moins d'or
Valeurs de départ, essayées avec `npm run progression` sur le commit da2c77c :

| Réglage (`src/data/campaign.ts`) | Avant | Après |
|---|---|---|
| partPremiere | 0,40 | 0,35 |
| partRejoue | 0,20 | 0,10 |
| bonusDecisive | 0,50 | 0,25 |
| bonusMaitrise | 0,50 | 0,25 |
| Primes niveaux 1 à 10 | 30, 70, 100, 140, 185, 250, 320, 400, 490, 600 | 30, 80, 100, 80, 100, 120, 140, 170, 200, 250 |

Résultat de cet essai (sans la limite de place) : aucun niveau impossible ni gratuit ;
or sans note 3 620 (-31 %), DÉCISIVE partout 5 430, tout MAÎTRISÉ 7 241 ; au niveau 10,
armée simulée de 2 628 or (avant 3 251), 17 améliorations (avant 22), 945 or restants (avant 1 847).
Les niveaux 2 et 5 demandent 9 essais au joueur simulé (avant : 9 et 2).

- Applique ces valeurs, puis ajuste si besoin. Le niveau 5 à 9 essais est à surveiller.
- Ajoute à `npm run progression` un **joueur adroit** (gagne au premier essai avec DÉCISIVE) et
  affiche son or restant à chaque niveau : il ne doit pas pouvoir tout acheter, et doit avoir à
  choisir entre recruter et améliorer.
- Mets à jour les tests et les textes d'interface qui citent les anciennes parts (40 %, 20 %, +50 %).
- Ne change aucune statistique d'unité ni composition de niveau sans le signaler.
