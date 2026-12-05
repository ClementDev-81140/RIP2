# Progression simulée, niveaux 1 à 10

Sortie de `npm run progression` (script `scripts/progression.ts`, étape 4, 2026-12-05), sans
affichage. À relancer après tout changement de niveau, d'économie ou d'amélioration : le script
sort en erreur (code 1) si un niveau est impossible ou gratuit.

**Le joueur simulé** suit une règle fixe :
1. avant chaque série d'essais, il achète les améliorations d'une liste de priorités tant que la
   suivante coûte au plus 35 % de son or, puis recrute avec le reste (répartition fixe par forme) ;
2. il essaie 4 formations automatiques (rangs, ailes, ligne, colonne) en MARCHE puis en TENIR, et
   s'arrête à la première victoire. Chaque essai est une vraie bataille qui rapporte son or ;
3. au-delà de 16 défaites, le niveau est déclaré **IMPOSSIBLE**.

**Contrôle « gratuit »** : la même armée, réduite à 40 % de la valeur ennemie, ne doit gagner dans
aucune formation ni aucun ordre.
**HÉROÏQUE possible** (information, non bloquant) : la même armée réduite à 79 % de la valeur
ennemie gagne-t-elle dans au moins une formation automatique ?

| Niv. | Valeur ennemie | Prime | Essais | Armée (or) | Rapport | Gagné avec | Temps | Notes | Or après | HÉROÏQUE possible | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 30 | 1 | 5 | 1,00 | rangs/marche | 43,7 s | DÉCISIVE | 48 | oui | ok |
| 2 | 56 | 70 | 9 | 114 | 2,04 | rangs/marche | 12,8 s | DÉCISIVE | 139 | non | ok |
| 3 | 158 | 100 | 1 | 213 | 1,35 | rangs/marche | 25,6 s | DÉCISIVE | 245 | non | ok |
| 4 | 324 | 140 | 1 | 373 | 1,15 | rangs/marche | 22,5 s | - | 270 | oui | ok |
| 5 | 508 | 185 | 2 | 643 | 1,27 | ligne/marche | 34,9 s | - | 452 | non | ok |
| 6 | 642 | 250 | 1 | 1 094 | 1,70 | rangs/marche | 23,3 s | DÉCISIVE | 761 | non | ok |
| 7 | 846 | 320 | 1 | 1 485 | 1,76 | rangs/marche | 32,5 s | DÉCISIVE | 988 | oui | ok |
| 8 | 1 104 | 400 | 1 | 2 042 | 1,85 | rangs/marche | 28,9 s | DÉCISIVE | 1 390 | oui | ok |
| 9 | 1 334 | 490 | 1 | 2 664 | 2,00 | rangs/marche | 19,6 s | DÉCISIVE | 1 831 | oui | ok |
| 10 | 1 738 | 600 | 2 | 3 251 | 1,87 | ligne/marche | 113,3 s | - | 1 847 | oui | ok |

Achats du joueur simulé :
- niveau 2 : Carrés, Triangles, Losanges ;
- niveau 3 : Effectifs I ;
- niveau 4 : Carrés et Triangles effectifs I ;
- niveau 7 : Le Roi, Lames vives I, Tir rapide I, Longues piques, Sabres affûtés I, Losanges effectifs I ;
- niveau 8 : Trésor de guerre, Triangles effectifs II ;
- niveau 9 : Carrés effectifs II, Voix de commandement ;
- niveau 10 : Pentagones, Losanges effectifs II, Cerfs-volants, Effectifs II, Mur de boucliers.

Fin : 22 améliorations sur 62, 1 847 or restants. **Aucun niveau impossible ni gratuit.**
HÉROÏQUE atteignable avec les formations automatiques sur 6 niveaux sur 10.

**Lecture**
- Niveau 2 : 9 essais. Le joueur arrive avec les 5 Cercles et 48 or. Ses premières défaites
  rapportent de l'or (40 % des ennemis tués), qu'il dépense en recrues : la progression ne bloque
  jamais, mais il faut parfois rejouer un niveau.
- Le « rapport » (armée du joueur / valeur ennemie) au moment de la victoire varie de 1,0 à 2,0 avec
  ce joueur simple : un vrai joueur, qui peint mieux ses formations, gagne avec moins.
- Les batailles ont une graine fixe : le tableau est reproductible à l'identique.
