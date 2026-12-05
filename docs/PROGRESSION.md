# Progression simulée, niveaux 1 à 50

Sortie de `npm run progression` (script `scripts/progression.ts`, étape 5, 2026-12-05), sans
affichage. À relancer après tout changement de niveau, d'économie ou d'amélioration : le script
sort en erreur (code 1) si un niveau est impossible ou gratuit.

**Le joueur simulé** suit une règle fixe :
1. avant chaque série d'essais, il achète les améliorations d'une liste de priorités tant que la
   suivante coûte au plus 35 % de son or, puis recrute avec le reste (répartition fixe par forme) ;
2. il essaie 4 formations automatiques (rangs, ailes, ligne, colonne) en MARCHE puis en TENIR, et
   s'arrête à la première victoire. Chaque essai est une vraie bataille qui rapporte son or ;
3. au-delà de 16 défaites, le niveau est déclaré **IMPOSSIBLE**.

**Contrôle « gratuit »** : la même armée, réduite à 40 % de la valeur ennemie, ne doit gagner dans
aucune formation ni aucun ordre (au-delà de 3 000 unités ennemies : dans la formation et l'ordre
gagnants seulement).
**Armée minimale gagnante** : recherche par dichotomie (3 batailles, formation et ordre gagnants)
de la plus petite part de l'armée qui gagne encore. **HÉROÏQUE possible** (information) : elle
vaut moins de 80 % de la valeur ennemie et la victoire obtient la note.

Les niveaux 21 à 50 ont des **améliorations ennemies** (`docs/NIVEAUX.md`) : 4 aux niveaux 21-30,
12 aux niveaux 31-40 (16 au niveau 40, ville), 16 aux niveaux 41-50.

| Niv. | Unités ennemies (vagues) | Valeur ennemie | Prime | Essais | Armée (or) | Rapport | Gagné avec | Temps | Notes | Or après | Armée min. gagnante (rapport) | HÉROÏQUE possible | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 5 | 30 | 1 | 5 | 1,00 | rangs/marche | 43,7 s | DÉCISIVE | 48 | 3 (0,60) | oui | ok |
| 2 | 32 | 56 | 70 | 9 | 114 | 2,04 | rangs/marche | 12,8 s | DÉCISIVE | 139 | 61 (1,09) | non | ok |
| 3 | 86 | 158 | 100 | 1 | 213 | 1,35 | rangs/marche | 25,6 s | DÉCISIVE | 245 | 146 (0,92) | non | ok |
| 4 | 132 | 324 | 140 | 1 | 373 | 1,15 | rangs/marche | 22,5 s | - | 270 | 277 (0,85) | non | ok |
| 5 | 105 | 508 | 185 | 2 | 643 | 1,27 | ligne/marche | 34,9 s | - | 452 | 643 (1,27) | non | ok |
| 6 | 322 | 642 | 250 | 1 | 1 094 | 1,70 | rangs/marche | 23,3 s | DÉCISIVE | 761 | 672 (1,05) | non | ok |
| 7 | 330 | 846 | 320 | 1 | 1 485 | 1,76 | rangs/marche | 32,5 s | DÉCISIVE | 988 | 763 (0,90) | non | ok |
| 8 | 373 | 1 104 | 400 | 1 | 2 042 | 1,85 | rangs/marche | 28,9 s | DÉCISIVE | 1 390 | 833 (0,75) | oui | ok |
| 9 | 372 | 1 334 | 490 | 1 | 2 850 | 2,14 | rangs/marche | 19,0 s | DÉCISIVE | 1 831 | 821 (0,62) | oui | ok |
| 10 | 544 | 1 738 | 600 | 1 | 3 251 | 1,87 | rangs/marche | 75,8 s | - | 1 425 | 1 327 (0,76) | oui | ok |
| 11 | 1 080 | 2 100 | 740 | 1 | 4 075 | 1,94 | rangs/marche | 40,5 s | DÉCISIVE | 2 608 | 1 899 (0,90) | non | ok |
| 12 | 1 296 | 2 460 | 880 | 1 | 5 380 | 2,19 | rangs/marche | 45,1 s | DÉCISIVE | 3 079 | 1 612 (0,66) | oui | ok |
| 13 | 1 544 | 3 212 | 1 020 | 1 | 6 300 | 1,96 | rangs/marche | 47,1 s | DÉCISIVE | 4 552 | 1 269 (0,40) | oui | ok |
| 14 | 2 011 | 3 938 | 1 160 | 1 | 7 452 | 1,89 | rangs/marche | 41,2 s | DÉCISIVE | 4 513 | 3 083 (0,78) | oui | ok |
| 15 | 1 885 | 4 686 | 1 300 | 1 | 8 084 | 1,73 | rangs/marche | 44,5 s | DÉCISIVE | 8 153 | 5 555 (1,19) | non | ok |
| 16 | 2 284 | 5 590 | 1 490 | 1 | 10 550 | 1,89 | rangs/marche | 59,4 s | DÉCISIVE | 6 151 | 5 349 (0,96) | non | ok |
| 17 | 2 822 | 6 660 | 1 680 | 1 | 11 334 | 1,70 | rangs/marche | 50,3 s | DÉCISIVE | 7 539 | 5 162 (0,78) | oui | ok |
| 18 | 3 293 | 7 968 | 1 870 | 1 | 11 895 | 1,49 | rangs/marche | 55,6 s | DÉCISIVE | 9 733 | 3 939 (0,49) | oui | ok |
| 19 | 3 186 | 9 420 | 2 060 | 1 | 12 456 | 1,32 | rangs/marche | 48,5 s | DÉCISIVE | 12 709 | 4 727 (0,50) | oui | ok |
| 20 | 4 599 | 11 556 | 2 250 | 1 | 13 017 | 1,13 | rangs/marche | 91,5 s | DÉCISIVE | 18 918 | 5 619 (0,49) | oui | ok |
| 21 | 8 113 (6 163 en vagues) | 13 486 | 2 490 | 1 | 17 500 | 1,30 | rangs/marche | 51,5 s | DÉCISIVE | 27 057 | 6 009 (0,45) | oui | ok |
| 22 | 8 666 (5 606 en vagues) | 15 660 | 2 730 | 1 | 18 400 | 1,17 | rangs/marche | 83,0 s | DÉCISIVE | 41 057 | 8 439 (0,54) | oui | ok |
| 23 | 8 794 (6 400 en vagues) | 18 210 | 2 970 | 1 | 19 300 | 1,06 | rangs/marche | 80,3 s | - | 51 476 | 10 824 (0,59) | oui | ok |
| 24 | 8 548 (6 698 en vagues) | 25 160 | 3 210 | 1 | 19 900 | 0,79 | rangs/marche | 70,8 s | DÉCISIVE+HÉROÏQUE | 85 468 | 10 163 (0,40) | oui | ok |
| 25 | 10 797 (6 807 en vagues) | 24 120 | 3 450 | 1 | 20 500 | 0,85 | rangs/marche | 69,9 s | DÉCISIVE | 106 650 | 9 902 (0,41) | oui | ok |
| 26 | 12 480 (5 510 en vagues) | 24 530 | 3 710 | 1 | 21 100 | 0,86 | rangs/marche | 75,6 s | DÉCISIVE | 128 461 | 10 163 (0,41) | oui | ok |
| 27 | 10 946 (8 856 en vagues) | 24 810 | 3 970 | 1 | 21 700 | 0,87 | rangs/marche | 125,3 s | DÉCISIVE | 150 946 | 14 520 (0,59) | oui | ok |
| 28 | 11 892 (6 282 en vagues) | 31 880 | 4 230 | 1 | 22 300 | 0,70 | rangs/marche | 120,6 s | HÉROÏQUE | 169 146 | 13 800 (0,43) | oui | ok |
| 29 | 11 402 (7 612 en vagues) | 26 220 | 4 490 | 1 | 22 900 | 0,87 | rangs/marche | 129,6 s | DÉCISIVE | 193 480 | 12 481 (0,48) | oui | ok |
| 30 | 12 104 (5 390 en vagues) | 26 650 | 4 750 | 1 | 23 500 | 0,88 | rangs/marche | 116,2 s | DÉCISIVE | 218 447 | 11 281 (0,42) | oui | ok |
| 31 | 11 374 | 26 720 | 5 010 | 1 | 24 100 | 0,90 | rangs/marche | 69,7 s | DÉCISIVE | 243 809 | 16 260 (0,61) | oui | ok |
| 32 | 11 198 | 27 596 | 5 270 | 1 | 24 400 | 0,88 | rangs/marche | 50,5 s | DÉCISIVE | 270 678 | 19 846 (0,72) | oui | ok |
| 33 | 11 712 | 27 644 | 5 530 | 1 | 24 400 | 0,88 | rangs/marche | 87,8 s | DÉCISIVE | 298 088 | 11 880 (0,43) | oui | ok |
| 34 | 11 216 | 28 320 | 5 790 | 1 | 24 400 | 0,86 | rangs/marche | 113,3 s | - | 317 078 | 19 869 (0,70) | oui | ok |
| 35 | 11 154 | 28 704 | 6 050 | 1 | 24 400 | 0,85 | rangs/marche | 67,8 s | DÉCISIVE | 346 105 | 16 668 (0,58) | oui | ok |
| 36 | 10 178 | 28 868 | 6 310 | 1 | 24 400 | 0,85 | rangs/marche | 160,1 s | - | 365 888 | 16 681 (0,58) | oui | ok |
| 37 | 12 382 | 29 700 | 6 570 | 1 | 24 400 | 0,82 | rangs/marche | 111,6 s | DÉCISIVE | 396 431 | 14 161 (0,48) | oui | ok |
| 38 | 14 740 (9 200 en vagues) | 30 380 | 6 830 | 1 | 24 400 | 0,80 | rangs/marche | 131,5 s | DÉCISIVE | 427 911 | 15 361 (0,51) | oui | ok |
| 39 | 7 460 | 30 340 | 7 090 | 1 | 24 400 | 0,80 | rangs/marche | 62,0 s | - | 449 460 | 24 400 (0,80) | non | ok |
| 40 | 10 186 | 31 380 | 7 350 | 1 | 24 400 | 0,78 | rangs/marche | 174,2 s | HÉROÏQUE | 471 572 | 17 460 (0,56) | oui | ok |
| 41 | 15 235 | 31 075 | 7 610 | 1 | 24 400 | 0,79 | rangs/marche | 95,4 s | HÉROÏQUE | 493 816 | 24 400 (0,79) | oui | ok |
| 42 | 14 645 | 31 988 | 7 870 | 1 | 24 400 | 0,76 | rangs/marche | 158,7 s | HÉROÏQUE | 516 718 | 24 400 (0,76) | oui | ok |
| 43 | 14 939 (11 369 en vagues) | 32 770 | 8 130 | 1 | 24 400 | 0,74 | rangs/marche | 172,0 s | HÉROÏQUE | 540 370 | 24 400 (0,74) | oui | ok |
| 44 | 16 822 | 33 000 | 8 390 | 1 | 24 400 | 0,74 | rangs/marche | 163,1 s | HÉROÏQUE | 564 259 | 24 400 (0,74) | oui | ok |
| 45 | 18 676 (12 216 en vagues) | 32 880 | 8 650 | 1 | 24 400 | 0,74 | rangs/marche | 201,9 s | DÉCISIVE+HÉROÏQUE | 621 104 | 17 558 (0,53) | oui | ok |
| 46 | 15 404 | 33 728 | 8 910 | 1 | 24 400 | 0,72 | rangs/marche | 87,1 s | HÉROÏQUE | 646 105 | 24 400 (0,72) | oui | ok |
| 47 | 16 062 | 34 120 | 9 170 | 1 | 24 400 | 0,72 | rangs/marche | 192,3 s | HÉROÏQUE | 671 345 | 19 006 (0,56) | oui | ok |
| 48 | 23 120 | 35 100 | 9 430 | 1 | 24 400 | 0,70 | rangs/marche | 82,4 s | HÉROÏQUE | 697 362 | 17 710 (0,50) | oui | ok |
| 49 | 14 724 (6 032 en vagues) | 35 660 | 9 690 | 1 | 24 400 | 0,68 | rangs/marche | 181,1 s | HÉROÏQUE | 724 071 | 17 747 (0,50) | oui | ok |
| 50 | 15 030 (4 396 en vagues) | 35 836 | 9 950 | 1 | 24 400 | 0,68 | rangs/marche | 179,4 s | HÉROÏQUE | 751 164 | 17 761 (0,50) | oui | ok |

Achats du joueur simulé (identifiants de `src/data/skills.ts`) :
- niveau 2 : squares, triangles, diamonds ;
- niveau 3 : ccap1 ;
- niveau 4 : scap1, tcap1 ;
- niveau 7 : c_general, c_blades, t_rapid, s_pikes, d_sabres, dcap1 ;
- niveau 8 : e_chest, tcap2 ;
- niveau 9 : scap2, c_voice ;
- niveau 10 : pentagons, dcap2, kites, ccap2, s_wall ;
- niveau 11 : t_barbed, hexagons ;
- niveau 12 : d_blooded, t_longbows, c_kingsarmor ;
- niveau 13 : pcap1, e_mastery, s_mail ;
- niveau 14 : ccap3, scap3 ;
- niveau 16 : tcap3, dcap3, c_blades2, t_rapid2, d_sabres2, hcap1 ;
- niveau 17 : kcap1, h_plate, s_thorns, t_pierce, t_fire, d_lance, e_bounties ;
- niveau 18 : a_arms, a_reserves, s_pavise, c_latch, c_mitosis, c_kegs, s_pavise2, h_wide, k_mounts ;
- niveau 19 : hcap2, kcap2, pcap2, p_longguns ;
- niveau 20 : p_splash, h_bastion, k_dread ;
- niveau 21 : chevrons .

Fin : 62 améliorations sur 62 (dès le niveau 21), armée maximale de 24 400 or dès le niveau 32,
751 164 or restants au niveau 50. **Aucun niveau impossible ni gratuit.**

**Lecture**
- Chaque niveau de 11 à 50 est gagné au premier essai (rangs, MARCHE) : le joueur simulé arrive
  toujours avec une armée plus riche que nécessaire. L'armée minimale gagnante (colonne « Armée
  min. ») donne la vraie difficulté : de 0,40 à 1,19 fois la valeur ennemie.
- À partir du niveau 32, le joueur a l'armée maximale (24 400 or, 3 971 unités) : la difficulté
  vient de la valeur ennemie (27 000 à 36 000 or) et des améliorations ennemies. Le rapport armée /
  ennemi descend de 0,88 à 0,68 au niveau 50.
- L'or s'accumule (113 000 au niveau 26, 751 000 au niveau 50) : voir `docs/RETOURS_EQUILIBRAGE.md`.
- Les batailles ont une graine fixe : le tableau est reproductible à l'identique.
