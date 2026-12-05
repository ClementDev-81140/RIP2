# Progression simulée, niveaux 1 à 50

Sortie de `npm run progression` (script `scripts/progression.ts`) **après les retours d'équilibrage**
(`docs/RETOURS_EQUILIBRAGE.md`, 2026-12-05) : or des batailles 35 % des ennemis tués (10 % en
rejouant), DÉCISIVE et MAÎTRISÉ +25 % chacune, primes des niveaux 1 à 10 : 30, 80, 100, 80, 100,
120, 140, 170, 200, 250 (niveaux 11 à 50 : `primeNiveau` dans `scripts/generer-niveaux.ts`), limite
de place. Aucune statistique d'unité ni composition de niveau n'a changé. À relancer après tout
changement de niveau, d'économie ou d'amélioration : le script sort en erreur (code 1) si un niveau
est impossible ou gratuit (394 batailles, 1 h 45 sur la machine de test).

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
de la plus petite part de l'armée qui gagne encore. La colonne « HÉROÏQUE possible » de ce tableau
date de l'ancienne règle (armée sous 80 % de l'ennemie) ; la note HÉROÏQUE suit désormais un
**plafond en or par niveau** (section suivante).

**Le joueur adroit** (`npm run adroit -- <journal>`) gagne chaque niveau au premier essai avec
DÉCISIVE : son or cumulé est comparé au prix de tout l'arbre et de l'armée maximale.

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

## Après équilibrage

| Niv. | Unités ennemies (vagues) | Valeur ennemie | Prime | Essais | Armée (or) | Rapport | Gagné avec | Temps | Notes | Or après | Armée min. gagnante (rapport) | HÉROÏQUE possible | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 5 | 30 | 1 | 5 | 1,00 | rangs/marche | 43,7 s | DÉCISIVE | 40 | 3 (0,60) | oui | ok |
| 2 | 32 | 56 | 80 | 9 | 72 | 1,29 | rangs/marche | 13,2 s | DÉCISIVE | 125 | 52 (0,93) | non | ok |
| 3 | 86 | 158 | 100 | 1 | 157 | 0,99 | rangs/marche | 34,2 s | - | 155 | 138 (0,87) | non | ok |
| 4 | 132 | 324 | 80 | 2 | 272 | 0,84 | ligne/marche | 32,1 s | - | 303 | 272 (0,84) | non | ok |
| 5 | 105 | 508 | 100 | 9 | 628 | 1,24 | rangs/marche | 37,3 s | - | 278 | 517 (1,02) | non | ok |
| 6 | 322 | 642 | 120 | 1 | 906 | 1,41 | rangs/marche | 22,5 s | DÉCISIVE | 431 | 574 (0,89) | non | ok |
| 7 | 330 | 846 | 140 | 1 | 1 185 | 1,40 | rangs/marche | 36,6 s | - | 482 | 754 (0,89) | non | ok |
| 8 | 373 | 1 104 | 170 | 1 | 1 650 | 1,49 | rangs/marche | 28,7 s | DÉCISIVE | 782 | 737 (0,67) | oui | ok |
| 9 | 372 | 1 334 | 200 | 1 | 1 650 | 1,24 | rangs/marche | 21,4 s | DÉCISIVE | 1 699 | 946 (0,71) | oui | ok |
| 10 | 544 | 1 738 | 250 | 1 | 2 628 | 1,51 | rangs/marche | 79,1 s | - | 945 | 1 415 (0,81) | non | ok |
| 11 | 1 080 | 2 100 | 310 | 1 | 2 850 | 1,36 | rangs/marche | 46,4 s | - | 1 873 | 1 839 (0,88) | non | ok |
| 12 | 1 296 | 2 460 | 370 | 1 | 3 293 | 1,34 | rangs/marche | 52,5 s | - | 1 354 | 1 843 (0,75) | oui | ok |
| 13 | 1 544 | 3 212 | 430 | 9 | 6 500 | 2,02 | rangs/marche | 54,4 s | DÉCISIVE | 2 513 | 1 574 (0,49) | oui | ok |
| 14 | 2 011 | 3 938 | 490 | 1 | 7 400 | 1,88 | rangs/marche | 51,7 s | DÉCISIVE | 4 182 | 3 583 (0,91) | non | ok |
| 15 | 1 885 | 4 686 | 550 | 1 | 8 675 | 1,85 | rangs/marche | 59,3 s | DÉCISIVE | 4 768 | 4 641 (0,99) | non | ok |
| 16 | 2 284 | 5 590 | 630 | 1 | 10 250 | 1,83 | rangs/marche | 62,6 s | DÉCISIVE | 6 749 | 5 961 (1,07) | non | ok |
| 17 | 2 822 | 6 660 | 710 | 1 | 11 700 | 1,76 | rangs/marche | 54,1 s | DÉCISIVE | 4 630 | 4 477 (0,67) | oui | ok |
| 18 | 3 293 | 7 968 | 790 | 1 | 11 700 | 1,47 | rangs/marche | 70,1 s | DÉCISIVE | 6 251 | 6 046 (0,76) | oui | ok |
| 19 | 3 186 | 9 420 | 870 | 1 | 11 700 | 1,24 | rangs/marche | 46,4 s | DÉCISIVE | 6 491 | 5 031 (0,53) | oui | ok |
| 20 | 4 599 | 11 556 | 950 | 1 | 11 700 | 1,01 | rangs/marche | 101,2 s | DÉCISIVE | 10 529 | 4 867 (0,42) | oui | ok |
| 21 | 8 113 (6 163 en vagues) | 13 486 | 1 050 | 1 | 13 200 | 0,98 | rangs/marche | 56,3 s | DÉCISIVE | 9 793 | 5 845 (0,43) | oui | ok |
| 22 | 8 666 (5 606 en vagues) | 15 660 | 1 150 | 1 | 14 100 | 0,90 | rangs/marche | 85,1 s | DÉCISIVE | 15 171 | 9 961 (0,64) | oui | ok |
| 23 | 8 794 (6 400 en vagues) | 18 210 | 1 250 | 1 | 16 000 | 0,88 | rangs/marche | 83,4 s | - | 18 697 | 12 648 (0,69) | oui | ok |
| 24 | 8 548 (6 698 en vagues) | 25 160 | 1 350 | 1 | 16 900 | 0,67 | rangs/marche | 69,6 s | HÉROÏQUE | 29 049 | 10 644 (0,42) | oui | ok |
| 25 | 10 797 (6 807 en vagues) | 24 120 | 1 450 | 1 | 17 800 | 0,74 | rangs/marche | 72,2 s | DÉCISIVE+HÉROÏQUE | 47 608 | 11 687 (0,48) | oui | ok |
| 26 | 12 480 (5 510 en vagues) | 24 530 | 1 560 | 1 | 18 400 | 0,75 | rangs/marche | 79,8 s | DÉCISIVE+HÉROÏQUE | 66 892 | 10 848 (0,44) | oui | ok |
| 27 | 10 946 (8 856 en vagues) | 24 810 | 1 670 | 1 | 19 000 | 0,77 | rangs/marche | 126,4 s | DÉCISIVE+HÉROÏQUE | 86 641 | 14 687 (0,59) | oui | ok |
| 28 | 11 892 (6 282 en vagues) | 31 880 | 1 780 | 1 | 19 600 | 0,61 | rangs/marche | 121,5 s | HÉROÏQUE | 100 393 | 14 725 (0,46) | oui | ok |
| 29 | 11 402 (7 612 en vagues) | 26 220 | 1 890 | 1 | 20 200 | 0,77 | rangs/marche | 131,0 s | DÉCISIVE+HÉROÏQUE | 121 594 | 13 067 (0,50) | oui | ok |
| 30 | 12 104 (5 390 en vagues) | 26 650 | 2 000 | 1 | 20 800 | 0,78 | rangs/marche | 122,9 s | DÉCISIVE+HÉROÏQUE | 143 223 | 11 926 (0,45) | oui | ok |
| 31 | 11 374 | 26 720 | 2 110 | 1 | 21 400 | 0,80 | rangs/marche | 78,6 s | DÉCISIVE | 158 443 | 17 544 (0,66) | oui | ok |
| 32 | 11 198 | 27 596 | 2 220 | 1 | 22 000 | 0,80 | rangs/marche | 58,8 s | HÉROÏQUE | 171 169 | 19 570 (0,71) | oui | ok |
| 33 | 11 712 | 27 644 | 2 330 | 1 | 22 600 | 0,82 | rangs/marche | 98,6 s | DÉCISIVE | 187 116 | 12 976 (0,47) | oui | ok |
| 34 | 11 216 | 28 320 | 2 440 | 1 | 23 200 | 0,82 | rangs/marche | 102,6 s | - | 200 263 | 23 200 (0,82) | non | ok |
| 35 | 11 154 | 28 704 | 2 550 | 1 | 23 800 | 0,83 | rangs/marche | 75,3 s | DÉCISIVE | 217 083 | 16 719 (0,58) | oui | ok |
| 36 | 10 178 | 28 868 | 2 660 | 1 | 24 400 | 0,85 | rangs/marche | 160,1 s | - | 230 663 | 16 681 (0,58) | oui | ok |
| 37 | 12 382 | 29 700 | 2 770 | 1 | 24 400 | 0,82 | rangs/marche | 111,6 s | DÉCISIVE | 248 865 | 14 161 (0,48) | oui | ok |
| 38 | 14 740 (9 200 en vagues) | 30 380 | 2 880 | 1 | 24 400 | 0,80 | rangs/marche | 131,5 s | DÉCISIVE | 267 605 | 15 361 (0,51) | oui | ok |
| 39 | 7 460 | 30 340 | 2 990 | 1 | 24 400 | 0,80 | rangs/marche | 62,0 s | - | 282 975 | 24 400 (0,80) | non | ok |
| 40 | 10 186 | 31 380 | 3 100 | 1 | 24 400 | 0,78 | rangs/marche | 174,2 s | HÉROÏQUE | 298 686 | 17 460 (0,56) | oui | ok |
| 41 | 15 235 | 31 075 | 3 210 | 1 | 24 400 | 0,79 | rangs/marche | 95,4 s | HÉROÏQUE | 314 381 | 24 400 (0,79) | oui | ok |
| 42 | 14 645 | 31 988 | 3 320 | 1 | 24 400 | 0,76 | rangs/marche | 158,7 s | HÉROÏQUE | 330 518 | 24 400 (0,76) | oui | ok |
| 43 | 14 939 (11 369 en vagues) | 32 770 | 3 430 | 1 | 24 400 | 0,74 | rangs/marche | 172,0 s | HÉROÏQUE | 347 197 | 24 400 (0,74) | oui | ok |
| 44 | 16 822 | 33 000 | 3 540 | 1 | 24 400 | 0,74 | rangs/marche | 163,1 s | HÉROÏQUE | 363 936 | 24 400 (0,74) | oui | ok |
| 45 | 18 676 (12 216 en vagues) | 32 880 | 3 650 | 1 | 24 400 | 0,74 | rangs/marche | 201,9 s | DÉCISIVE+HÉROÏQUE | 393 654 | 17 558 (0,53) | oui | ok |
| 46 | 15 404 | 33 728 | 3 760 | 1 | 24 400 | 0,72 | rangs/marche | 87,1 s | HÉROÏQUE | 411 135 | 24 400 (0,72) | oui | ok |
| 47 | 16 062 | 34 120 | 3 870 | 1 | 24 400 | 0,72 | rangs/marche | 192,3 s | HÉROÏQUE | 428 668 | 19 006 (0,56) | oui | ok |
| 48 | 23 120 | 35 100 | 3 980 | 1 | 24 400 | 0,70 | rangs/marche | 82,4 s | HÉROÏQUE | 446 760 | 17 710 (0,50) | oui | ok |
| 49 | 14 724 (6 032 en vagues) | 35 660 | 4 090 | 1 | 24 400 | 0,68 | rangs/marche | 181,1 s | HÉROÏQUE | 465 348 | 17 747 (0,50) | oui | ok |
| 50 | 15 030 (4 396 en vagues) | 35 836 | 4 200 | 1 | 24 400 | 0,68 | rangs/marche | 179,4 s | HÉROÏQUE | 484 145 | 17 761 (0,50) | oui | ok |

Achats du joueur simulé (identifiants de `src/data/skills.ts`) :
- niveau 2 : squares, triangles, diamonds ;
- niveau 3 : ccap1 ;
- niveau 4 : scap1 ;
- niveau 5 : tcap1, c_general, c_blades, t_rapid, s_pikes, d_sabres, dcap1 ;
- niveau 7 : e_chest ;
- niveau 10 : tcap2, scap2, c_voice ;
- niveau 12 : pentagons, dcap2, kites, ccap2, s_wall ;
- niveau 13 : t_barbed, hexagons, d_blooded, t_longbows, c_kingsarmor, pcap1, e_mastery, s_mail, ccap3 ;
- niveau 15 : scap3 ;
- niveau 17 : tcap3, dcap3, c_blades2, t_rapid2 ;
- niveau 18 : d_sabres2, hcap1, kcap1, h_plate, s_thorns ;
- niveau 19 : t_pierce, t_fire, d_lance, e_bounties, a_arms, a_reserves, s_pavise, c_latch, c_mitosis, c_kegs ;
- niveau 20 : s_pavise2, h_wide, k_mounts ;
- niveau 21 : hcap2, kcap2, pcap2, p_longguns, p_splash ;
- niveau 22 : h_bastion, k_dread ;
- niveau 23 : chevrons .

Fin : 62 améliorations sur 62 (dès le niveau 23, au lieu du 21), armée maximale de 24 400 or,
484 145 or restants au niveau 50 (751 164 avant). **Aucun niveau impossible ni gratuit.**

## Avant / après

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

## Joueur adroit

| Niveau | Or gagné en tout (adroit) | Tout acheter (arbre + armée max.) | Il lui manque | Part payable | Place (joueur simulé) |
|---|---|---|---|---|---|
| 1 | 48 | 60 092 | 60 044 | 0 % | 5 / 2 048 |
| 2 | 197 | 60 092 | 59 895 | 0 % | 46 / 2 048 |
| 3 | 430 | 60 092 | 59 662 | 1 % | 93 / 2 048 |
| 4 | 720 | 60 092 | 59 372 | 1 % | 156 / 2 048 |
| 5 | 1 137 | 60 092 | 58 955 | 2 % | 350 / 2 048 |
| 6 | 1 654 | 60 092 | 58 438 | 3 % | 496 / 2 048 |
| 7 | 2 374 | 60 092 | 57 718 | 4 % | 641 / 2 048 |
| 8 | 3 292 | 60 092 | 56 800 | 5 % | 770 / 2 048 |
| 9 | 4 392 | 60 092 | 55 700 | 7 % | 770 / 2 048 |
| 10 | 5 808 | 61 396 | 55 588 | 9 % | 1 096 / 3 200 |
| 11 | 7 532 | 61 396 | 53 864 | 12 % | 1 170 / 3 200 |
| 12 | 9 563 | 61 396 | 51 833 | 16 % | 1 561 / 3 200 |
| 13 | 12 594 | 61 396 | 48 802 | 21 % | 3 041 / 3 200 |
| 14 | 16 237 | 61 396 | 45 159 | 26 % | 3 058 / 3 200 |
| 15 | 20 508 | 62 068 | 41 560 | 33 % | 3 200 / 3 872 |
| 16 | 25 552 | 62 068 | 36 516 | 41 % | 3 442 / 3 872 |
| 17 | 31 482 | 62 068 | 30 586 | 51 % | 3 872 / 3 872 |
| 18 | 38 461 | 62 068 | 23 607 | 62 % | 3 872 / 3 872 |
| 19 | 46 647 | 62 068 | 15 421 | 75 % | 3 872 / 3 872 |
| 20 | 56 456 | 62 420 | 5 964 | 90 % | 3 872 / 4 608 |
| 21 | 67 738 | 62 420 | PEUT TOUT ACHETER | 109 % | 4 009 / 4 608 |
| 22 | 80 728 | 62 420 | PEUT TOUT ACHETER | 129 % | 4 026 / 4 608 |
| 23 | 95 634 | 62 420 | PEUT TOUT ACHETER | 153 % | 4 047 / 4 608 |
| 24 | 115 518 | 62 420 | PEUT TOUT ACHETER | 185 % | 4 064 / 4 608 |
| 25 | 134 977 | 62 420 | PEUT TOUT ACHETER | 216 % | 4 081 / 4 608 |
| 26 | 154 861 | 62 420 | PEUT TOUT ACHETER | 248 % | 4 094 / 4 608 |
| 27 | 175 210 | 62 420 | PEUT TOUT ACHETER | 281 % | 4 107 / 4 608 |
| 28 | 200 559 | 62 420 | PEUT TOUT ACHETER | 321 % | 4 120 / 4 608 |
| 29 | 222 360 | 62 420 | PEUT TOUT ACHETER | 356 % | 4 133 / 4 608 |
| 30 | 244 589 | 62 420 | PEUT TOUT ACHETER | 392 % | 4 146 / 5 200 |
| 31 | 267 000 | 62 420 | PEUT TOUT ACHETER | 428 % | 4 159 / 5 200 |
| 32 | 290 423 | 62 420 | PEUT TOUT ACHETER | 465 % | 4 172 / 5 200 |
| 33 | 313 874 | 62 420 | PEUT TOUT ACHETER | 503 % | 4 185 / 5 200 |
| 34 | 338 120 | 62 420 | PEUT TOUT ACHETER | 542 % | 4 198 / 5 200 |
| 35 | 362 783 | 62 420 | PEUT TOUT ACHETER | 581 % | 4 211 / 5 200 |
| 36 | 387 812 | 62 420 | PEUT TOUT ACHETER | 621 % | 4 224 / 5 200 |
| 37 | 413 584 | 62 420 | PEUT TOUT ACHETER | 663 % | 4 224 / 5 200 |
| 38 | 440 094 | 62 420 | PEUT TOUT ACHETER | 705 % | 4 224 / 5 200 |
| 39 | 467 032 | 62 420 | PEUT TOUT ACHETER | 748 % | 4 224 / 5 200 |
| 40 | 494 714 | 62 420 | PEUT TOUT ACHETER | 793 % | 4 224 / 5 824 |
| 41 | 522 382 | 62 420 | PEUT TOUT ACHETER | 837 % | 4 224 / 5 824 |
| 42 | 550 858 | 62 420 | PEUT TOUT ACHETER | 883 % | 4 224 / 5 824 |
| 43 | 580 202 | 62 420 | PEUT TOUT ACHETER | 930 % | 4 224 / 5 824 |
| 44 | 609 768 | 62 420 | PEUT TOUT ACHETER | 977 % | 4 224 / 5 824 |
| 45 | 639 486 | 62 420 | PEUT TOUT ACHETER | 1024 % | 4 224 / 5 824 |
| 46 | 670 197 | 62 420 | PEUT TOUT ACHETER | 1074 % | 4 224 / 5 824 |
| 47 | 701 170 | 62 420 | PEUT TOUT ACHETER | 1123 % | 4 224 / 6 048 |
| 48 | 733 087 | 62 420 | PEUT TOUT ACHETER | 1174 % | 4 224 / 6 048 |
| 49 | 765 760 | 62 420 | PEUT TOUT ACHETER | 1227 % | 4 224 / 6 272 |
| 50 | 798 788 | 62 420 | PEUT TOUT ACHETER | 1280 % | 4 224 / 6 272 |


## Lecture

- Niveaux 1 à 20 : le joueur adroit ne peut pas tout acheter (9 % de l'arbre et de l'armée
  maximale au niveau 10, 90 % au niveau 20) ; il doit choisir entre recruter et améliorer.
- **À partir du niveau 21, il peut tout acheter** (109 %, puis jusqu'à 1 280 % au niveau 50) :
  l'objectif « ne jamais pouvoir tout acheter » n'est tenu que jusqu'au niveau 20. En cause, les
  niveaux 11 à 50 : 35 % d'une armée ennemie de 13 000 à 36 000 or, plus la prime et les notes,
  rapportent 10 000 à 30 000 or par niveau, pour un total à acheter de 62 420 or.
- Niveau 5 : 9 essais. Avec 530 or d'armée, les 8 dispositions perdent ; l'or gagné par ces
  défaites (10 %) permet de recruter jusqu'à 628 or, qui gagnent en rangs / MARCHE. Niveau 13 :
  9 essais. Avec 4 045 or, défaites en MARCHE et temps écoulé en TENIR ; à 6 500 or, victoire au
  premier essai suivant. Ce sont les deux bosses de la courbe ; un joueur qui place mieux ses unités
  passe avec moins (armée minimale 517 et 1 574 or).
- L'armée minimale gagnante (colonne « Armée min. ») donne la vraie difficulté : de 0,49 à 0,93 fois
  la valeur ennemie aux niveaux 1 à 14.
- Les batailles ont une graine fixe : le tableau est reproductible à l'identique.
