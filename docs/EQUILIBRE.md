# Équilibre à coût égal (3 000 or par armée)

Généré par `npm run sim -- --rapport --budget 3000 --graines 2`. Chaque case : **taux de victoire de la ligne** contre la colonne, puis la part de sa valeur que la ligne garde en moyenne. 4 batailles par paire (2 graine(s) × 2 côtés), MARCHE contre MARCHE, sans Roi ni compétence. Effectifs : Cercle 3000, Carré 1000, Triangle 1000, Losange 600, Pentagone 10, Hexagone 10, Cerf-volant 10, Chevron 3.

Les améliorations ne sont pas mesurées ici : ni celles du joueur, ni celles que l'ennemi reçoit à partir du niveau 21 (`AMEL_1`, `AMEL_2`, `AMEL_3`, voir `docs/PROGRESSION.md`). Elles changent la force d'une armée sans changer sa valeur en or.

| ligne \ colonne | Cercle | Carré | Triangle | Losange | Pentagone | Hexagone | Cerf-volant | Chevron | **moyenne** |
|---|---|---|---|---|---|---|---|---|---|
| **Cercle** | – | 100 % · 13 % | 0 % · 0 % | 100 % · 15 % | 100 % · 75 % | 0 % · 0 % | 100 % · 88 % | 100 % · 87 % | **71 %** |
| **Carré** | 0 % · 0 % | – | 0 % · 0 % | 100 % · 74 % | 100 % · 83 % | 0 % · 0 % | 100 % · 91 % | 100 % · 64 % | **57 %** |
| **Triangle** | 100 % · 98 % | 100 % · 98 % | – | 0 % · 0 % | 100 % · 84 % | 0 % · 0 % | 100 % · 94 % | 100 % · 83 % | **71 %** |
| **Losange** | 0 % · 0 % | 0 % · 0 % | 100 % · 44 % | – | 100 % · 89 % | 0 % · 0 % | 100 % · 83 % | 100 % · 58 % | **57 %** |
| **Pentagone** | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | – | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | **0 %** |
| **Hexagone** | 100 % · 100 % | 100 % · 100 % | 100 % · 73 % | 100 % · 100 % | 100 % · 100 % | – | 100 % · 100 % | 0 % · 0 % | **86 %** |
| **Cerf-volant** | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | 100 % · 100 % | 0 % · 0 % | – | 0 % · 0 % | **14 %** |
| **Chevron** | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | 0 % · 0 % | 100 % · 100 % | 100 % · 100 % | 100 % · 100 % | – | **43 %** |

## Contres annoncés par le cahier des charges

| Contre | Règle | Victoires | Valeur gardée | Tenu ? |
|---|---|---|---|---|
| Triangle → Carré | Triangle x1,75 contre Carré ; Carré subit x0,70 des flèches | 100 % | 98 % | oui |
| Losange → Triangle | Losange x1,5 contre Triangle ; Losange subit x0,55 des flèches | 100 % | 44 % | oui |
| Carré → Losange | Carré x1,5 contre Losange ; Carré subit x0,35 de la cavalerie | 100 % | 74 % | oui |
| Chevron → Hexagone | Chevron x1,5 contre les grosses unités ; Hexagone subit x1,20 des carreaux | 100 % | 100 % | oui |
| Chevron → Cerf-volant | Chevron x1,5 contre les grosses unités ; Cerf-volant subit x0,42 des carreaux | 100 % | 100 % | oui |
| Hexagone → Triangle | Hexagone subit x0,30 des flèches | 100 % | 73 % | oui |

## Formes signalées
- **Pentagone** : 0 % de victoires moyennes à coût égal (trop faible ?).
- **Hexagone** : 86 % de victoires moyennes à coût égal (trop forte ?).
- **Cerf-volant** : 14 % de victoires moyennes à coût égal (trop faible ?).

Machine : Intel(R) Xeon(R) Processor @ 2.60GHz, Node v22.22.3. Calcul : 109,2 s.
