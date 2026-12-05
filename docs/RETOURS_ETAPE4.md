# Retours après l'étape 4 (5 décembre 2026)

Capture du propriétaire sur RIP2 : `docs/retours/etape4-menus.png` (fenêtre étroite).

## Prompt pour Arena

```
Récupère les derniers commits de ta branche. Lis AGENTS.md, docs/RETOURS_ETAPE4.md,
docs/JOURNAL.md, puis ouvre docs/retours/etape4-menus.png.
Réalise les 3 points de la section « Travail demandé », rien d'autre, dans la Pull Request en cours.
Annonce d'abord ton plan en quelques lignes. Mets à jour les sections 4, 5 et 7 du cahier des charges,
respecte la « définition de terminé » d'AGENTS.md et montre des captures.
```

## Ce que l'on sait du jeu original sur les ordres
Source : avis de joueurs sur Steam (https://steamcommunity.com/app/5189160/reviews/), non vérifiés en jeu.
- On peut faire tenir une unité sur place pendant une durée choisie.
- On peut lui faire prendre un autre chemin que celui par défaut (réglage de direction de marche,
  qu'un joueur juge sommaire et bogué).
- Un joueur parle de réserves à placer dans les 30 premières secondes.
La page du magasin ne cite que MARCHE et TENIR. L'interface exacte de ces réglages est inconnue :
tout ce qui la décrit ci-dessous est un **[Choix]** pour RIP2.

## Travail demandé

### 1. Barre du bas et recrutement réunis
- L'or possédé est affiché en grand dans la barre du bas.
- Chaque case de forme montre : placées / possédées, capacité, prix, et permet d'acheter +1, +10, Max
  directement. Bouton désactivé (avec la raison) si l'or ou la capacité manque.
- Toucher la forme la sélectionne pour peindre ; les boutons d'achat ne déclenchent pas la peinture.
- Une forme verrouillée affiche le prix du déblocage et permet de l'acheter depuis la barre
  (avec les mêmes prérequis que l'arbre).
- Supprimer le panneau Armée. Déplacer la sauvegarde (exporter, importer, nouvelle campagne)
  dans un bouton « Sauvegarde ».
- L'or se met à jour partout aussitôt. ANNULER n'annule pas un achat.
- En duel et en bataille d'essai, pas d'achat.

### 2. Ordres par groupe
- Avec l'outil Sélection, on choisit un groupe d'unités peintes et on lui donne :
  - **MARCHE** (par défaut) ;
  - **TENIR** pendant tout le combat ;
  - **ATTENDRE puis MARCHER** : durée réglable de 1 à 60 s ;
  - **TRAJET** : flèche tracée à la souris ou au doigt, jusqu'à 3 points de passage. Le groupe suit le
    trajet, combat ce qui entre à portée, reprend sa route, puis attaque normalement au bout.
    L'attente et le trajet peuvent se combiner.
- Sans sélection, les boutons MARCHE / TENIR s'appliquent à toute l'armée.
- Pendant l'attente, chaque unité garde sa place et frappe ce qui est à portée.
- Les groupes sont lisibles : numéro, flèche, durée ; compte à rebours pendant le combat.
- Copier, coller, déplacer, ANNULER, formations enregistrées et sauvegarde conservent les ordres.
  Les anciennes sauvegardes et formations restent chargeables.
- En campagne, les ordres sont verrouillés après COMBATTRE.
- Technique : ordre stocké par unité en tableaux typés, aucune allocation par soldat ni par tick,
  déterminisme conservé, contournement des murs toujours valable le long d'un trajet.
- Tests : attente respectée à un tick près, trajet suivi, combat en route, combinaison des deux,
  même graine = même résultat, ancienne sauvegarde relue.
- Fenêtre des réserves : passer de 15 à 30 secondes.

### 3. Interface qui se chevauche
Sur la capture : le compteur « Armée … placées » et « contre … unités » recouvrent les boutons du haut,
le panneau Armée masque le champ et la barre du bas est coupée par MARCHE / COMBATTRE.
- Aucun chevauchement ni texte coupé à 390x844, 600x535, 1280x720 et 3840x2160.
- Sur petit écran, regrouper les boutons secondaires dans un menu et rendre la barre du bas défilante.
- Ajouter un test Playwright qui vérifie, à ces 4 tailles, que les blocs de l'interface ne se recouvrent pas.
