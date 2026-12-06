# Progression simulée, niveaux 1 à 50

Sortie de `npm run progression` (script `scripts/progression.ts`) avec la **part d'or par niveau**
(2026-12-05) : niveaux 1 à 10 inchangés (35 % des ennemis tués, 10 % en rejouant, DÉCISIVE et
MAÎTRISÉ +25 % chacune, primes 30, 80, 100, 80, 100, 120, 140, 170, 200, 250) ; niveaux 11 à 50 :
part d'or propre au niveau (`partOr` dans `src/data/levels/nNN.json`, de 31,9 % au niveau 11 à
0,65 % aux niveaux 45 à 50) et primes réduites. Prix de l'arbre, statistiques des unités et armées
ennemies inchangés. À relancer après tout changement de niveau, d'économie ou d'amélioration : le
script sort en erreur (code 1) si un niveau est impossible ou gratuit (402 batailles, 1 h 10 sur la
machine de test).

**Le joueur simulé** suit une règle fixe :
1. avant chaque série d'essais, il achète les améliorations d'une liste de priorités tant que la
   suivante coûte au plus 35 % de son or, puis recrute avec le reste (répartition fixe par forme),
   sans dépasser la place de la zone de déploiement ;
2. il essaie 4 formations automatiques (rangs, ailes, ligne, colonne) en MARCHE puis en TENIR, et
   s'arrête à la première victoire. Chaque essai est une vraie bataille qui rapporte son or ;
3. au-delà de 16 défaites, le niveau est déclaré **IMPOSSIBLE**.

**Contrôle « gratuit »** : la même armée, réduite à 40 % de la valeur ennemie, ne doit gagner dans
aucune formation ni aucun ordre (au-delà de 3 000 unités ennemies : dans la formation et l'ordre
gagnants seulement).
**Armée minimale gagnante** : recherche par dichotomie (3 batailles, formation et ordre gagnants)
de la plus petite part de l'armée qui gagne encore. **HÉROÏQUE possible** (information) : elle tient
sous le plafond HÉROÏQUE du niveau et gagne.

**Le joueur adroit** (`npm run adroit -- <journal>`) gagne chaque niveau au premier essai avec
DÉCISIVE (jamais HÉROÏQUE, donc jamais MAÎTRISÉ), en tuant tous les ennemis, avec les améliorations
d'or du joueur simulé : son or cumulé est comparé au prix de tout l'arbre (38 020 or) et de l'armée
maximale qui tient dans la place (24 400 or au-delà du niveau 20), soit 62 420 or.

## HÉROÏQUE : plafond en or par niveau

La note HÉROÏQUE demande de gagner avec une **armée placée valant au plus le plafond du niveau**
(affiché avant la bataille sur la jauge et dans l'écran des niveaux). Seules les unités placées
comptent : on peut laisser des unités en réserve. Pour les niveaux 1 à 10, le plafond vient d'une
armée qui gagne vraiment avec les seules améliorations que le joueur simulé possède à ce niveau
(`scripts/plafonds.ts`, plafond ≈ 1,25 × sa valeur, arrondi) ; `tests/heroique.test.ts` rejoue
chacune de ces batailles. Les niveaux 11 à 50 gardent pour l'instant l'ancienne règle convertie en
or (80 % de la valeur ennemie).

| Niveau | Valeur ennemie | Plafond HÉROÏQUE | Armée gagnante (rejouée par le test) | Valeur | Disposition |
|---|---|---|---|---|---|
| 1 | 5 | 4 | 3 Cercles (sur les 5 possédés : en laisser de côté) | 3 | rangs / MARCHE |
| 2 | 56 | 60 | 15 Triangles | 45 | rangs / TENIR |
| 3 | 158 | 100 | 26 Triangles | 78 | rangs / MARCHE |
| 4 | 324 | 305 | 94 Cercles, 19 Carrés, 22 Triangles, 5 Losanges | 242 | colonne / TENIR |
| 5 | 508 | 700 | 202 Cercles, 44 Carrés, 52 Triangles, 13 Losanges | 555 | ligne / MARCHE |
| 6 | 642 | 650 | 179 Cercles, 41 Carrés, 49 Triangles, 13 Losanges | 514 | rangs / TENIR |
| 7 | 846 | 365 | 97 Triangles | 291 | ligne / MARCHE |
| 8 | 1 104 | 425 | 113 Triangles | 339 | ligne / MARCHE |
| 9 | 1 334 | 830 | 162 Cercles, 60 Carrés, 60 Triangles, 28 Losanges | 662 | rangs / TENIR |
| 10 | 1 738 | 1 130 | 300 Triangles | 900 | rangs / MARCHE |

Au niveau 5, aucune armée moins chère que l'ennemi n'a été trouvée (la meilleure vaut 555 or pour
508 en face) : le plafond y est donc au-dessus de la valeur ennemie.

## Part d'or des niveaux 11 à 50 : avant / après

But : le joueur adroit ne doit pas pouvoir tout acheter avant le niveau 45 environ, sans niveau
impossible. **Avant**, il le pouvait dès le niveau 23 ; **après**, dès le niveau **46** (99 % au
niveau 45, il lui manque 630 or). Le joueur simulé gagne toujours les 50 niveaux (aucun niveau
impossible ni gratuit).

La part d'or baisse de façon géométrique entre des repères (`PARTS_OR`, `scripts/generer-niveaux.ts`) :
35 % au niveau 10, 14 % au niveau 20, 2,6 % au niveau 30, 0,65 % aux niveaux 45 à 50. Rejouer un
niveau rapporte la même fraction de sa part (10 / 35, soit 10 % aux niveaux 1 à 10).

**Primes des niveaux 11 à 50, réduites aussi** : à elles seules, les anciennes primes des niveaux 11
à 44 (60 800 or, 84 000 avec DÉCISIVE et Trésor de guerre) suffisaient à tout acheter, même avec
une part d'or nulle. Elles montent maintenant de 260 (niveau 11) à 350 (niveau 20), puis
redescendent à 150 (niveaux 45 à 50).

| Niv. | Part d'or | Prime | Essais | Armée engagée (or) | Or du joueur simulé après la victoire | Adroit : or gagné en tout | Adroit : part payable de « tout acheter » |
|---|---|---|---|---|---|---|---|
| 11 | 35 % → 31,9 % | 310 → 260 | 1 → 1 | 2 850 → 2 850 | 1 873 → 1 747 | 6 278 → 6 121 | 10 % → 10 % |
| 12 | 35 % → 29,1 % | 370 → 270 | 1 → 1 | 3 293 → 3 367 | 1 354 → 1 086 | 7 971 → 7 478 | 13 % → 12 % |
| 13 | 35 % → 26,6 % | 430 → 280 | 9 → 9 | 6 500 → 5 400 | 2 513 → 2 193 | 10 108 → 9 037 | 16 % → 15 % |
| 14 | 35 % → 24,3 % | 490 → 290 | 1 → 1 | 7 400 → 6 300 | 4 182 → 3 005 | 12 677 → 10 749 | 21 % → 18 % |
| 15 | 35 % → 22,1 % | 550 → 300 | 1 → 1 | 8 675 → 8 255 | 4 768 → 1 839 | 15 688 → 12 588 | 25 % → 20 % |
| 16 | 35 % → 20,2 % | 630 → 310 | 1 → 1 | 10 250 → 9 200 | 6 749 → 2 873 | 19 244 → 14 567 | 31 % → 23 % |
| 17 | 35 % → 18,4 % | 710 → 320 | 1 → 1 | 11 700 → 9 200 | 4 630 → 5 001 | 23 425 → 16 695 | 38 % → 27 % |
| 18 | 35 % → 16,8 % | 790 → 330 | 1 → 1 | 11 700 → 10 250 | 6 251 → 5 098 | 28 346 → 18 992 | 46 % → 31 % |
| 19 | 35 % → 15,3 % | 870 → 340 | 1 → 1 | 11 700 → 10 250 | 6 491 → 7 062 | 34 136 → 21 446 | 55 % → 35 % |
| 20 | 35 % → 14 % | 950 → 350 | 1 → 1 | 11 700 → 11 700 | 10 529 → 2 927 | 41 074 → 24 152 | 66 % → 39 % |
| 21 | 35 % → 11,8 % | 1 050 → 340 | 1 → 1 | 13 200 → 12 600 | 9 793 → 2 656 | 49 038 → 26 813 | 79 % → 43 % |
| 22 | 35 % → 10 % | 1 150 → 330 | 1 → 1 | 14 100 → 13 200 | 15 171 → 3 442 | 58 216 → 29 420 | 93 % → 47 % |
| 23 | 35 % → 8,45 % | 1 250 → 320 | 1 → 9 | 16 000 → 14 400 | 18 697 → 4 825 | 68 738 → 32 016 | 110 % → 51 % |
| 24 | 35 % → 7,14 % | 1 350 → 310 | 1 → 1 | 16 900 → 15 000 | 29 049 → 5 122 | 82 783 → 34 992 | 133 % → 56 % |
| 25 | 35 % → 6,03 % | 1 450 → 300 | 1 → 1 | 17 800 → 15 600 | 47 608 → 6 613 | 96 555 → 37 574 | 155 % → 60 % |
| 26 | 35 % → 5,1 % | 1 560 → 290 | 1 → 1 | 18 400 → 16 500 | 66 892 → 4 708 | 110 605 → 39 793 | 177 % → 64 % |
| 27 | 35 % → 4,31 % | 1 670 → 280 | 1 → 1 | 19 000 → 17 400 | 86 641 → 4 052 | 125 001 → 41 808 | 200 % → 67 % |
| 28 | 35 % → 3,64 % | 1 780 → 270 | 1 → 1 | 19 600 → 18 300 | 100 393 → 3 545 | 142 911 → 43 895 | 229 % → 70 % |
| 29 | 35 % → 3,08 % | 1 890 → 260 | 1 → 1 | 20 200 → 19 200 | 121 594 → 4 947 | 158 348 → 45 583 | 254 % → 73 % |
| 30 | 35 % → 2,6 % | 2 000 → 250 | 1 → 1 | 20 800 → 20 100 | 143 223 → 4 426 | 174 063 → 47 019 | 279 % → 75 % |
| 31 | 35 % → 2,37 % | 2 110 → 240 | 1 → 1 | 21 400 → 20 700 | 158 443 → 5 589 | 189 883 → 48 280 | 304 % → 77 % |
| 32 | 35 % → 2,16 % | 2 220 → 240 | 1 → 1 | 22 000 → 21 300 | 171 169 → 6 169 | 206 476 → 49 690 | 331 % → 80 % |
| 33 | 35 % → 1,97 % | 2 330 → 230 | 1 → 1 | 22 600 → 21 900 | 187 116 → 6 461 | 223 023 → 50 795 | 357 % → 81 % |
| 34 | 35 % → 1,8 % | 2 440 → 220 | 1 → 1 | 23 200 → 22 500 | 200 263 → 6 824 | 240 167 → 51 958 | 385 % → 83 % |
| 35 | 35 % → 1,64 % | 2 550 → 220 | 1 → 1 | 23 800 → 23 100 | 217 083 → 7 274 | 257 587 → 53 008 | 413 % → 85 % |
| 36 | 35 % → 1,49 % | 2 660 → 210 | 1 → 1 | 24 400 → 23 400 | 230 663 → 7 818 | 275 277 → 54 028 | 441 % → 87 % |
| 37 | 35 % → 1,36 % | 2 770 → 200 | 1 → 1 | 24 400 → 23 400 | 248 865 → 9 096 | 293 479 → 54 958 | 470 % → 88 % |
| 38 | 35 % → 1,24 % | 2 880 → 200 | 1 → 1 | 24 400 → 24 400 | 267 605 → 6 049 | 312 219 → 55 911 | 500 % → 90 % |
| 39 | 35 % → 1,13 % | 2 990 → 190 | 1 → 1 | 24 400 → 24 400 | 282 975 → 7 035 | 331 331 → 57 044 | 531 % → 91 % |
| 40 | 35 % → 1,03 % | 3 100 → 180 | 1 → 1 | 24 400 → 24 400 | 298 686 → 7 809 | 350 915 → 57 956 | 562 % → 93 % |
| 41 | 35 % → 0,94 % | 3 210 → 180 | 1 → 1 | 24 400 → 24 400 | 314 381 → 8 528 | 370 484 → 58 805 | 594 % → 94 % |
| 42 | 35 % → 0,86 % | 3 320 → 170 | 1 → 1 | 24 400 → 24 400 | 330 518 → 9 188 | 390 613 → 59 587 | 626 % → 95 % |
| 43 | 35 % → 0,78 % | 3 430 → 160 | 1 → 1 | 24 400 → 24 400 | 347 197 → 9 935 | 411 390 → 60 448 | 659 % → 97 % |
| 44 | 35 % → 0,71 % | 3 540 → 160 | 1 → 1 | 24 400 → 24 400 | 363 936 → 10 509 | 432 279 → 61 130 | 693 % → 98 % |
| 45 | 35 % → 0,65 % | 3 650 → 150 | 1 → 1 | 24 400 → 24 400 | 393 654 → 11 378 | 453 281 → 61 790 | 726 % → 99 % |
| 46 | 35 % → 0,65 % | 3 760 → 150 | 1 → 1 | 24 400 → 24 400 | 411 135 → 12 144 | 475 043 → 62 658 | 761 % → 100 % (peut tout acheter) |
| 47 | 35 % → 0,65 % | 3 870 → 150 | 1 → 1 | 24 400 → 24 400 | 428 668 → 12 693 | 496 925 → 63 309 | 796 % → 101 % (peut tout acheter) |
| 48 | 35 % → 0,65 % | 3 980 → 150 | 1 → 1 | 24 400 → 24 400 | 446 760 → 13 309 | 519 489 → 64 029 | 832 % → 103 % (peut tout acheter) |
| 49 | 35 % → 0,65 % | 4 090 → 150 | 1 → 1 | 24 400 → 24 400 | 465 348 → 14 089 | 542 634 → 64 914 | 869 % → 104 % (peut tout acheter) |
| 50 | 35 % → 0,65 % | 4 200 → 150 | 1 → 1 | 24 400 → 24 400 | 484 145 → 14 890 | 566 035 → 65 821 | 907 % → 105 % (peut tout acheter) |

## Tableau complet (part d'or par niveau)

| Niv. | Unités ennemies (vagues) | Valeur ennemie | Prime | Essais | Armée (or) | Rapport | Gagné avec | Temps | Notes | Or après | Armée min. gagnante (rapport) | HÉROÏQUE possible | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 5 | 30 | 1 | 5 | 1,00 | rangs/marche | 43,7 s | DÉCISIVE | 40 | 3 (0,60) | oui | ok |
| 2 | 32 | 56 | 80 | 9 | 72 | 1,29 | rangs/marche | 13,2 s | DÉCISIVE | 125 | 52 (0,93) | oui | ok |
| 3 | 86 | 158 | 100 | 1 | 157 | 0,99 | rangs/marche | 34,2 s | - | 155 | 138 (0,87) | non | ok |
| 4 | 132 | 324 | 80 | 2 | 272 | 0,84 | ligne/marche | 32,1 s | HÉROÏQUE | 303 | 272 (0,84) | oui | ok |
| 5 | 105 | 508 | 100 | 9 | 628 | 1,24 | rangs/marche | 37,3 s | HÉROÏQUE | 278 | 517 (1,02) | oui | ok |
| 6 | 322 | 642 | 120 | 1 | 906 | 1,41 | rangs/marche | 22,5 s | DÉCISIVE | 431 | 574 (0,89) | oui | ok |
| 7 | 330 | 846 | 140 | 1 | 1 185 | 1,40 | rangs/marche | 36,6 s | - | 482 | 754 (0,89) | non | ok |
| 8 | 373 | 1 104 | 170 | 1 | 1 650 | 1,49 | rangs/marche | 28,7 s | DÉCISIVE | 782 | 737 (0,67) | non | ok |
| 9 | 372 | 1 334 | 200 | 1 | 1 650 | 1,24 | rangs/marche | 21,4 s | DÉCISIVE | 1 699 | 946 (0,71) | non | ok |
| 10 | 544 | 1 738 | 250 | 1 | 2 628 | 1,51 | rangs/marche | 79,1 s | - | 945 | 1 415 (0,81) | non | ok |
| 11 | 1 080 | 2 100 | 260 | 1 | 2 850 | 1,36 | rangs/marche | 46,4 s | - | 1 747 | 1 839 (0,88) | non | ok |
| 12 | 1 296 | 2 460 | 270 | 1 | 3 367 | 1,37 | rangs/marche | 57,5 s | - | 1 086 | 1 874 (0,76) | oui | ok |
| 13 | 1 544 | 3 212 | 280 | 9 | 5 400 | 1,68 | rangs/marche | 48,8 s | DÉCISIVE | 2 193 | 1 394 (0,43) | oui | ok |
| 14 | 2 011 | 3 938 | 290 | 1 | 6 300 | 1,60 | rangs/marche | 51,8 s | DÉCISIVE | 3 005 | 3 121 (0,79) | oui | ok |
| 15 | 1 885 | 4 686 | 300 | 1 | 8 255 | 1,76 | rangs/marche | 52,4 s | DÉCISIVE | 1 839 | 4 414 (0,94) | non | ok |
| 16 | 2 284 | 5 590 | 310 | 1 | 9 200 | 1,65 | rangs/marche | 61,1 s | DÉCISIVE | 2 873 | 5 387 (0,96) | non | ok |
| 17 | 2 822 | 6 660 | 320 | 1 | 9 200 | 1,38 | rangs/marche | 54,9 s | DÉCISIVE | 5 001 | 5 509 (0,83) | non | ok |
| 18 | 3 293 | 7 968 | 330 | 1 | 10 250 | 1,29 | rangs/marche | 82,1 s | DÉCISIVE | 5 098 | 8 252 (1,04) | non | ok |
| 19 | 3 186 | 9 420 | 340 | 1 | 10 250 | 1,09 | rangs/marche | 62,4 s | - | 7 062 | 8 341 (0,89) | non | ok |
| 20 | 4 599 | 11 556 | 350 | 1 | 11 700 | 1,01 | rangs/marche | 140,8 s | - | 2 927 | 7 537 (0,65) | oui | ok |
| 21 | 8 113 (6 163 en vagues) | 13 486 | 340 | 1 | 12 600 | 0,93 | rangs/marche | 56,6 s | - | 2 656 | 9 288 (0,69) | oui | ok |
| 22 | 8 666 (5 606 en vagues) | 15 660 | 330 | 1 | 13 200 | 0,84 | rangs/marche | 110,1 s | - | 3 442 | 13 200 (0,84) | non | ok |
| 23 | 8 794 (6 400 en vagues) | 18 210 | 320 | 9 | 14 400 | 0,79 | rangs/marche | 84,5 s | HÉROÏQUE | 4 825 | 12 458 (0,68) | oui | ok |
| 24 | 8 548 (6 698 en vagues) | 25 160 | 310 | 1 | 15 000 | 0,60 | rangs/marche | 75,7 s | HÉROÏQUE | 5 122 | 10 178 (0,40) | oui | ok |
| 25 | 10 797 (6 807 en vagues) | 24 120 | 300 | 1 | 15 600 | 0,65 | rangs/marche | 79,8 s | DÉCISIVE+HÉROÏQUE | 6 613 | 10 788 (0,45) | oui | ok |
| 26 | 12 480 (5 510 en vagues) | 24 530 | 290 | 1 | 16 500 | 0,67 | rangs/marche | 86,3 s | HÉROÏQUE | 4 708 | 10 943 (0,45) | oui | ok |
| 27 | 10 946 (8 856 en vagues) | 24 810 | 280 | 1 | 17 400 | 0,70 | rangs/marche | 131,0 s | HÉROÏQUE | 4 052 | 14 243 (0,57) | oui | ok |
| 28 | 11 892 (6 282 en vagues) | 31 880 | 270 | 1 | 18 300 | 0,57 | rangs/marche | 137,4 s | HÉROÏQUE | 3 545 | 13 982 (0,44) | oui | ok |
| 29 | 11 402 (7 612 en vagues) | 26 220 | 260 | 1 | 19 200 | 0,73 | rangs/marche | 130,5 s | DÉCISIVE+HÉROÏQUE | 4 947 | 13 510 (0,52) | oui | ok |
| 30 | 12 104 (5 390 en vagues) | 26 650 | 250 | 1 | 20 100 | 0,75 | rangs/marche | 116,8 s | DÉCISIVE+HÉROÏQUE | 4 426 | 11 244 (0,42) | oui | ok |
| 31 | 11 374 | 26 720 | 240 | 1 | 20 700 | 0,77 | rangs/marche | 83,1 s | DÉCISIVE+HÉROÏQUE | 5 589 | 17 881 (0,67) | oui | ok |
| 32 | 11 198 | 27 596 | 240 | 1 | 21 300 | 0,77 | rangs/marche | 65,3 s | HÉROÏQUE | 6 169 | 19 585 (0,71) | oui | ok |
| 33 | 11 712 | 27 644 | 230 | 1 | 21 900 | 0,79 | rangs/marche | 106,8 s | HÉROÏQUE | 6 461 | 11 956 (0,43) | oui | ok |
| 34 | 11 216 | 28 320 | 220 | 1 | 22 500 | 0,79 | rangs/marche | 118,4 s | HÉROÏQUE | 6 824 | 22 500 (0,79) | oui | ok |
| 35 | 11 154 | 28 704 | 220 | 1 | 23 100 | 0,80 | rangs/marche | 78,1 s | DÉCISIVE | 7 274 | 16 779 (0,58) | oui | ok |
| 36 | 10 178 | 28 868 | 210 | 1 | 23 400 | 0,81 | rangs/marche | 167,2 s | - | 7 818 | 16 765 (0,58) | oui | ok |
| 37 | 12 382 | 29 700 | 200 | 1 | 23 400 | 0,79 | rangs/marche | 114,5 s | DÉCISIVE+HÉROÏQUE | 9 096 | 15 407 (0,52) | oui | ok |
| 38 | 14 740 (9 200 en vagues) | 30 380 | 200 | 1 | 24 400 | 0,80 | rangs/marche | 131,5 s | DÉCISIVE | 6 049 | 15 361 (0,51) | oui | ok |
| 39 | 7 460 | 30 340 | 190 | 1 | 24 400 | 0,80 | rangs/marche | 62,0 s | - | 7 035 | 24 400 (0,80) | non | ok |
| 40 | 10 186 | 31 380 | 180 | 1 | 24 400 | 0,78 | rangs/marche | 174,2 s | HÉROÏQUE | 7 809 | 17 460 (0,56) | oui | ok |
| 41 | 15 235 | 31 075 | 180 | 1 | 24 400 | 0,79 | rangs/marche | 95,4 s | HÉROÏQUE | 8 528 | 24 400 (0,79) | oui | ok |
| 42 | 14 645 | 31 988 | 170 | 1 | 24 400 | 0,76 | rangs/marche | 158,7 s | HÉROÏQUE | 9 188 | 24 400 (0,76) | oui | ok |
| 43 | 14 939 (11 369 en vagues) | 32 770 | 160 | 1 | 24 400 | 0,74 | rangs/marche | 172,0 s | HÉROÏQUE | 9 935 | 24 400 (0,74) | oui | ok |
| 44 | 16 822 | 33 000 | 160 | 1 | 24 400 | 0,74 | rangs/marche | 163,1 s | HÉROÏQUE | 10 509 | 24 400 (0,74) | oui | ok |
| 45 | 18 676 (12 216 en vagues) | 32 880 | 150 | 1 | 24 400 | 0,74 | rangs/marche | 201,9 s | DÉCISIVE+HÉROÏQUE | 11 378 | 17 558 (0,53) | oui | ok |
| 46 | 15 404 | 33 728 | 150 | 1 | 24 400 | 0,72 | rangs/marche | 87,1 s | HÉROÏQUE | 12 144 | 24 400 (0,72) | oui | ok |
| 47 | 16 062 | 34 120 | 150 | 1 | 24 400 | 0,72 | rangs/marche | 192,3 s | HÉROÏQUE | 12 693 | 19 006 (0,56) | oui | ok |
| 48 | 23 120 | 35 100 | 150 | 1 | 24 400 | 0,70 | rangs/marche | 82,4 s | HÉROÏQUE | 13 309 | 17 710 (0,50) | oui | ok |
| 49 | 14 724 (6 032 en vagues) | 35 660 | 150 | 1 | 24 400 | 0,68 | rangs/marche | 181,1 s | HÉROÏQUE | 14 089 | 17 747 (0,50) | oui | ok |
| 50 | 15 030 (4 396 en vagues) | 35 836 | 150 | 1 | 24 400 | 0,68 | rangs/marche | 179,4 s | HÉROÏQUE | 14 890 | 17 761 (0,50) | oui | ok |

Achats du joueur simulé (identifiants de `src/data/skills.ts`) :
- niveau 2 : squares, triangles, diamonds ;
- niveau 3 : ccap1 ;
- niveau 4 : scap1 ;
- niveau 5 : tcap1, c_general, c_blades, t_rapid, s_pikes, d_sabres, dcap1 ;
- niveau 7 : e_chest ;
- niveau 10 : tcap2, scap2, c_voice ;
- niveau 12 : pentagons, dcap2, kites, ccap2 ;
- niveau 13 : s_wall, t_barbed, hexagons, d_blooded, t_longbows, c_kingsarmor, pcap1, e_mastery, s_mail ;
- niveau 15 : ccap3 ;
- niveau 18 : scap3 ;
- niveau 20 : tcap3, dcap3, c_blades2, t_rapid2 ;
- niveau 21 : d_sabres2, hcap1 ;
- niveau 22 : kcap1 ;
- niveau 23 : h_plate, s_thorns, t_pierce, t_fire, d_lance, e_bounties, a_arms, a_reserves, s_pavise, c_latch, c_mitosis, c_kegs, s_pavise2, h_wide, k_mounts ;
- niveau 24 : hcap2 ;
- niveau 25 : kcap2 ;
- niveau 26 : pcap2, p_longguns ;
- niveau 27 : p_splash ;
- niveau 28 : h_bastion ;
- niveau 30 : k_dread ;
- niveau 38 : chevrons .

Fin : 62 améliorations sur 62 (au niveau 38, contre 23 avant), armée maximale de 24 400 or dès le
niveau 38, 14 890 or restants au niveau 50 (484 145 avant). **Aucun niveau impossible ni gratuit.**

## Joueur adroit (part d'or par niveau)

| Niveau | Or gagné en tout (adroit) | Tout acheter (arbre + armée max.) | Il lui manque | Part payable | Place (joueur simulé) |
|---|---|---|---|---|---|
| 1 | 40 | 60 092 | 60 052 | 0 % | 5 / 2 048 |
| 2 | 165 | 60 092 | 59 927 | 0 % | 46 / 2 048 |
| 3 | 359 | 60 092 | 59 733 | 1 % | 93 / 2 048 |
| 4 | 601 | 60 092 | 59 491 | 1 % | 156 / 2 048 |
| 5 | 948 | 60 092 | 59 144 | 2 % | 350 / 2 048 |
| 6 | 1 379 | 60 092 | 58 713 | 2 % | 350 / 2 048 |
| 7 | 1 979 | 60 092 | 58 113 | 3 % | 641 / 2 048 |
| 8 | 2 744 | 60 092 | 57 348 | 5 % | 641 / 2 048 |
| 9 | 3 661 | 60 092 | 56 431 | 6 % | 641 / 2 048 |
| 10 | 4 841 | 61 396 | 56 555 | 8 % | 1 096 / 3 200 |
| 11 | 6 121 | 61 396 | 55 275 | 10 % | 1 096 / 3 200 |
| 12 | 7 478 | 61 396 | 53 918 | 12 % | 1 627 / 3 200 |
| 13 | 9 037 | 61 396 | 52 359 | 15 % | 1 941 / 3 200 |
| 14 | 10 749 | 61 396 | 50 647 | 18 % | 1 941 / 3 200 |
| 15 | 12 588 | 62 068 | 49 480 | 20 % | 3 030 / 3 872 |
| 16 | 14 567 | 62 068 | 47 501 | 23 % | 3 030 / 3 872 |
| 17 | 16 695 | 62 068 | 45 373 | 27 % | 3 030 / 3 872 |
| 18 | 18 992 | 62 068 | 43 076 | 31 % | 3 442 / 3 872 |
| 19 | 21 446 | 62 068 | 40 622 | 35 % | 3 442 / 3 872 |
| 20 | 24 152 | 62 420 | 38 268 | 39 % | 3 872 / 4 608 |
| 21 | 26 813 | 62 420 | 35 607 | 43 % | 4 001 / 4 608 |
| 22 | 29 420 | 62 420 | 33 000 | 47 % | 4 014 / 4 608 |
| 23 | 32 016 | 62 420 | 30 404 | 51 % | 4 040 / 4 608 |
| 24 | 34 992 | 62 420 | 27 428 | 56 % | 4 053 / 4 608 |
| 25 | 37 574 | 62 420 | 24 846 | 60 % | 4 066 / 4 608 |
| 26 | 39 793 | 62 420 | 22 627 | 64 % | 4 083 / 4 608 |
| 27 | 41 808 | 62 420 | 20 612 | 67 % | 4 100 / 4 608 |
| 28 | 43 895 | 62 420 | 18 525 | 70 % | 4 117 / 4 608 |
| 29 | 45 583 | 62 420 | 16 837 | 73 % | 4 117 / 4 608 |
| 30 | 47 019 | 62 420 | 15 401 | 75 % | 4 151 / 5 200 |
| 31 | 48 280 | 62 420 | 14 140 | 77 % | 4 151 / 5 200 |
| 32 | 49 690 | 62 420 | 12 730 | 80 % | 4 151 / 5 200 |
| 33 | 50 795 | 62 420 | 11 625 | 81 % | 4 151 / 5 200 |
| 34 | 51 958 | 62 420 | 10 462 | 83 % | 4 151 / 5 200 |
| 35 | 53 008 | 62 420 | 9 412 | 85 % | 4 151 / 5 200 |
| 36 | 54 028 | 62 420 | 8 392 | 87 % | 4 151 / 5 200 |
| 37 | 54 958 | 62 420 | 7 462 | 88 % | 4 151 / 5 200 |
| 38 | 55 911 | 62 420 | 6 509 | 90 % | 4 224 / 5 200 |
| 39 | 57 044 | 62 420 | 5 376 | 91 % | 4 224 / 5 200 |
| 40 | 57 956 | 62 420 | 4 464 | 93 % | 4 224 / 5 824 |
| 41 | 58 805 | 62 420 | 3 615 | 94 % | 4 224 / 5 824 |
| 42 | 59 587 | 62 420 | 2 833 | 95 % | 4 224 / 5 824 |
| 43 | 60 448 | 62 420 | 1 972 | 97 % | 4 224 / 5 824 |
| 44 | 61 130 | 62 420 | 1 290 | 98 % | 4 224 / 5 824 |
| 45 | 61 790 | 62 420 | 630 | 99 % | 4 224 / 5 824 |
| 46 | 62 658 | 62 420 | PEUT TOUT ACHETER | 100 % | 4 224 / 5 824 |
| 47 | 63 309 | 62 420 | PEUT TOUT ACHETER | 101 % | 4 224 / 6 048 |
| 48 | 64 029 | 62 420 | PEUT TOUT ACHETER | 103 % | 4 224 / 6 048 |
| 49 | 64 914 | 62 420 | PEUT TOUT ACHETER | 104 % | 4 224 / 6 272 |
| 50 | 65 821 | 62 420 | PEUT TOUT ACHETER | 105 % | 4 224 / 6 272 |


## Historique : retours d'équilibrage (avant / après)

Primes, essais, armée et or du joueur simulé, avant et après RETOURS_EQUILIBRAGE (part de 35 % sur
tous les niveaux, avant la part d'or par niveau).

| Niv. | Prime avant → après | Essais avant → après | Armée engagée (or) avant → après | Or après la victoire, avant → après |
|---|---|---|---|---|
| 1 | 30 → 30 | 1 → 1 | 5 → 5 | 48 → 40 |
| 2 | 70 → 80 | 9 → 9 | 114 → 72 | 139 → 125 |
| 3 | 100 → 100 | 1 → 1 | 213 → 157 | 245 → 155 |
| 4 | 140 → 80 | 1 → 2 | 373 → 272 | 270 → 303 |
| 5 | 185 → 100 | 2 → 9 | 643 → 628 | 452 → 278 |
| 6 | 250 → 120 | 1 → 1 | 1 094 → 906 | 761 → 431 |
| 7 | 320 → 140 | 1 → 1 | 1 485 → 1 185 | 988 → 482 |
| 8 | 400 → 170 | 1 → 1 | 2 042 → 1 650 | 1 390 → 782 |
| 9 | 490 → 200 | 1 → 1 | 2 850 → 1 650 | 1 831 → 1 699 |
| 10 | 600 → 250 | 1 → 1 | 3 251 → 2 628 | 1 425 → 945 |
| 11 | 740 → 310 | 1 → 1 | 4 075 → 2 850 | 2 608 → 1 873 |
| 12 | 880 → 370 | 1 → 1 | 5 380 → 3 293 | 3 079 → 1 354 |
| 13 | 1 020 → 430 | 1 → 9 | 6 300 → 6 500 | 4 552 → 2 513 |
| 14 | 1 160 → 490 | 1 → 1 | 7 452 → 7 400 | 4 513 → 4 182 |
| 15 | 1 300 → 550 | 1 → 1 | 8 084 → 8 675 | 8 153 → 4 768 |
| 16 | 1 490 → 630 | 1 → 1 | 10 550 → 10 250 | 6 151 → 6 749 |
| 17 | 1 680 → 710 | 1 → 1 | 11 334 → 11 700 | 7 539 → 4 630 |
| 18 | 1 870 → 790 | 1 → 1 | 11 895 → 11 700 | 9 733 → 6 251 |
| 19 | 2 060 → 870 | 1 → 1 | 12 456 → 11 700 | 12 709 → 6 491 |
| 20 | 2 250 → 950 | 1 → 1 | 13 017 → 11 700 | 18 918 → 10 529 |
| 21 | 2 490 → 1 050 | 1 → 1 | 17 500 → 13 200 | 27 057 → 9 793 |
| 22 | 2 730 → 1 150 | 1 → 1 | 18 400 → 14 100 | 41 057 → 15 171 |
| 23 | 2 970 → 1 250 | 1 → 1 | 19 300 → 16 000 | 51 476 → 18 697 |
| 24 | 3 210 → 1 350 | 1 → 1 | 19 900 → 16 900 | 85 468 → 29 049 |
| 25 | 3 450 → 1 450 | 1 → 1 | 20 500 → 17 800 | 106 650 → 47 608 |
| 26 | 3 710 → 1 560 | 1 → 1 | 21 100 → 18 400 | 128 461 → 66 892 |
| 27 | 3 970 → 1 670 | 1 → 1 | 21 700 → 19 000 | 150 946 → 86 641 |
| 28 | 4 230 → 1 780 | 1 → 1 | 22 300 → 19 600 | 169 146 → 100 393 |
| 29 | 4 490 → 1 890 | 1 → 1 | 22 900 → 20 200 | 193 480 → 121 594 |
| 30 | 4 750 → 2 000 | 1 → 1 | 23 500 → 20 800 | 218 447 → 143 223 |
| 31 | 5 010 → 2 110 | 1 → 1 | 24 100 → 21 400 | 243 809 → 158 443 |
| 32 | 5 270 → 2 220 | 1 → 1 | 24 400 → 22 000 | 270 678 → 171 169 |
| 33 | 5 530 → 2 330 | 1 → 1 | 24 400 → 22 600 | 298 088 → 187 116 |
| 34 | 5 790 → 2 440 | 1 → 1 | 24 400 → 23 200 | 317 078 → 200 263 |
| 35 | 6 050 → 2 550 | 1 → 1 | 24 400 → 23 800 | 346 105 → 217 083 |
| 36 | 6 310 → 2 660 | 1 → 1 | 24 400 → 24 400 | 365 888 → 230 663 |
| 37 | 6 570 → 2 770 | 1 → 1 | 24 400 → 24 400 | 396 431 → 248 865 |
| 38 | 6 830 → 2 880 | 1 → 1 | 24 400 → 24 400 | 427 911 → 267 605 |
| 39 | 7 090 → 2 990 | 1 → 1 | 24 400 → 24 400 | 449 460 → 282 975 |
| 40 | 7 350 → 3 100 | 1 → 1 | 24 400 → 24 400 | 471 572 → 298 686 |
| 41 | 7 610 → 3 210 | 1 → 1 | 24 400 → 24 400 | 493 816 → 314 381 |
| 42 | 7 870 → 3 320 | 1 → 1 | 24 400 → 24 400 | 516 718 → 330 518 |
| 43 | 8 130 → 3 430 | 1 → 1 | 24 400 → 24 400 | 540 370 → 347 197 |
| 44 | 8 390 → 3 540 | 1 → 1 | 24 400 → 24 400 | 564 259 → 363 936 |
| 45 | 8 650 → 3 650 | 1 → 1 | 24 400 → 24 400 | 621 104 → 393 654 |
| 46 | 8 910 → 3 760 | 1 → 1 | 24 400 → 24 400 | 646 105 → 411 135 |
| 47 | 9 170 → 3 870 | 1 → 1 | 24 400 → 24 400 | 671 345 → 428 668 |
| 48 | 9 430 → 3 980 | 1 → 1 | 24 400 → 24 400 | 697 362 → 446 760 |
| 49 | 9 690 → 4 090 | 1 → 1 | 24 400 → 24 400 | 724 071 → 465 348 |
| 50 | 9 950 → 4 200 | 1 → 1 | 24 400 → 24 400 | 751 164 → 484 145 |

## Lecture

- Niveaux 1 à 45 : le joueur adroit ne peut pas tout acheter (8 % au niveau 10, 39 % au niveau 20,
  75 % au niveau 30, 93 % au niveau 40, 99 % au niveau 45) ; il doit choisir entre recruter et
  améliorer. Il peut tout acheter à partir du niveau 46.
- Le joueur simulé, moins riche, finit l'arbre au niveau 38 (Chevron, 3 000 or, en dernier) et
  gagne pourtant chaque niveau de 24 à 50 au premier essai : les niveaux difficiles (39, 41 à 44,
  46 : armée minimale = armée maximale) sont gagnés avec l'arbre complet.
- Bosses inchangés : niveaux 2, 5, 13 et 23 (9 essais chacun) ; le niveau 23 demandait 1 essai
  avant, il arrive maintenant avec moins d'améliorations.
- L'armée minimale gagnante (colonne « Armée min. ») donne la vraie difficulté : 0,40 à 1,04 fois la
  valeur ennemie.
- Les batailles ont une graine fixe : le tableau est reproductible à l'identique.
