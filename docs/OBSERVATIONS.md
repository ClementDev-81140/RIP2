# Observations en jeu

Joue à la démo gratuite sur Steam et note ici ce qui diffère du cahier des charges.
Ce fichier a priorité sur lui. Écris avec tes mots, ne recopie pas les textes du jeu.

## Sources examinées (5 décembre 2026)

Trois captures du jeu de référence, fournies par le propriétaire du projet dans un autre dépôt
(`ClementDev-81140/RIP`, dossier `docs/refs/`, fichiers `war-march-one-*`). Elles ont été **lues
seulement** : rien n'a été copié dans RIP2, ni image, ni icône, ni texte. Les notes ci-dessous
décrivent la disposition, les proportions et la lisibilité, avec nos mots.

| Fichier lu | Taille | Ce qu'il montre |
|---|---|---|
| `war-march-one-placement.jpg` | 1568 × 882 | Écran de placement d'un niveau avancé : grande armée ennemie en blocs, armée du joueur peinte, barre d'outils en bas |
| `war-march-one-recruit.png` | 680 × 401 (recadrée) | Arbre des améliorations en graphe, avec un panneau de recrutement posé dessus à droite |
| `war-march-one-buildings.png` | 685 × 469 (recadrée) | Placement sur un niveau de ville : enceintes murées avec bâtiments, petite armée du joueur, barre d'outils |

## Écran de préparation (disposition des boutons, pinceau, zoom)
- **Orientation** : l'ennemi est en **haut** de l'écran, le joueur en **bas**, de part et d'autre
  d'une ligne médiane horizontale à peine visible. Les fronts s'étalent donc **en largeur**,
  ce qui va bien avec un écran 16/9.
- **Le champ occupe presque tout l'écran.** En haut, il n'y a que deux petites étiquettes : le
  numéro du niveau dans le coin gauche, un bouton de menu dans le coin droit. Il n'y a pas de
  barre de boutons ni de compteur.
- **Un seul bandeau de commandes en bas**, centré, aux coins arrondis, sur environ les trois quarts
  de la largeur et 17 % de la hauteur. Des traits verticaux le séparent en trois groupes :
  1. à gauche, les **outils** : quatre boutons carrés (icône au-dessus d'un mot court), et dessous
     deux boutons larges pour la sélection ;
  2. au centre, la **palette** : des tuiles carrées d'environ 50 px, qui ne montrent que l'icône de
     la forme et **le nombre d'unités disponibles**, sur deux rangées. Un contour clair marque la
     tuile choisie ; les formes non disponibles sont grisées, avec 0 ;
  3. à droite, les **actions** : défaire, effacer, améliorations, niveaux, formations, puis un
     **gros bouton de lancement**, haut comme deux rangées, clair sur fond sombre, de loin le
     plus visible.
- **Juste au-dessus du bandeau** :
  - au centre, les trois boutons de caméra (2D, 3D, survol), petits et groupés ;
  - à droite, une **jauge fine** qui compare la valeur de l'armée peinte à un plafond, avec une
    coche quand l'armée reste en dessous. C'est un repère pour obtenir la note « héroïque »
    avant de lancer le combat.
- **Pas de rectangle de zone** dessiné autour des armées sur ces captures.
- Les **unités sont minuscules** par rapport au champ : de grands blocs rectangulaires de points
  serrés, séparés par des allées.
- **Trajets tracés** : sur la capture de placement, deux blocs latéraux du joueur ont un trajet
  courbe en pointillés, avec une poignée à mi-chemin et une flèche au bout. Ce mécanisme
  (contournement par un chemin dessiné) **n'est pas dans le cahier des charges**.
- **Typographie** : capitales étroites, petites, avec un bon contraste. Les boutons sont gris
  plats, légèrement en relief.

## Combat (vitesse, poussée, effets, ce que fait MARCHE / TENIR)
- Rien : aucune capture ne montre un combat en cours.

## Caméras
- Les captures sont en « 3D », mais la vue est presque verticale et l'inclinaison très faible.
- Le bouton « survol » est grisé pendant le placement.

## Or, améliorations, notes de fin
- **Arbre des améliorations en graphe**, et non en liste. Un gros nœud central (le cercle) sert de
  racine, et les branches partent dans toutes les directions.
- Les nœuds sont des **carrés avec une icône, sans texte**. Un chiffre romain dans un coin indique
  le palier (I à IV).
- **Nœud acquis** : bord et liens de la couleur du joueur, avec une petite pastille dans le coin.
  **Nœud non acquis** : gris, avec un lien gris.
- **Prix** dans une petite pastille sous le nœud : pièce et montant. Quelques nœuds ont un fond
  clair, apparemment des effets plutôt que des unités.
- **En haut à gauche de l'arbre** : l'or, en gros, avec une icône de pièce, et un second compteur
  à côté (un drapeau et 0). Son rôle ne se lit pas sur l'image.
- **Recrutement dans l'écran de l'arbre** : un panneau sombre est posé sur la droite, ouvert
  depuis le nœud racine.
  - Il a deux sections : formes de base, puis formes lourdes.
  - Chaque ligne affiche l'icône, le nom, `possédé / capacité` avec une fine barre de
    remplissage, le prix et un bouton « + ». On achète en **maintenant** le bouton appuyé.
  - Chaque section a son total, et le panneau se termine par une ligne de total.

## Niveaux et terrain
- **Ville** : deux **enceintes carrées** côte à côte, séparées par une rue.
  - Les murs épais sont gris clair. Chaque enceinte a des **ouvertures** et des **bâtiments**
    intérieurs (blocs gris en relief).
  - Les ennemis occupent les cours, et quelques groupes attendent devant les murs.
- **Obstacles neutres** : des amas de rochers ou de buissons sombres sont posés près du départ
  du joueur. On en voit aussi sur les bords du champ de placement.
- **Bord du champ** : un sol sombre presque noir, entouré d'une zone **plus claire**, aux bords
  irréguliers. Le contraste rend les limites du champ évidentes.

## Ce qu'aucune image ne permet de vérifier
- Le combat : vitesse, poussée, effets, projectiles, morts, et ce que font les ordres (il n'y a
  pas de bouton d'ordre sur ces captures).
- L'écran de résultat : notes, or gagné, étoiles, boutons.
- L'écran de sélection des niveaux et le panneau des formations.
- Le détail d'une amélioration au survol, et le coût exact des nœuds dans notre arbre (nos nœuds
  viennent du cahier, §7).
- Les vitesses de jeu, la pause, la vue 2D pure, le tactile, les sons.
- Le rôle du second compteur (drapeau) de l'écran des améliorations.
- Le comportement des trajets en pointillés et la façon de les dessiner.

## Ce que RIP2 en a tiré (étapes 3 et 4, 2026-12-05)
Tout ce qui suit est fait et vérifié par `npm run parcours` (41 contrôles) et
`npm run parcours:etape4` (49 contrôles, dont la disposition ci-dessous).
- Vue tournée : magenta en bas, cyan en haut, fronts étalés en largeur, en 2D comme en 3D
  (`CAMERA.capVue` dans `src/data/settings.ts`). La simulation n'a pas changé : seule la caméra tourne.
  Contrepartie : le champ (100 × 76) devient plus haut que large à l'écran, donc plus petit sur un
  écran 16:9 au cadrage (molette pour zoomer). `capVue: 0` rend l'ancienne vue (magenta à gauche).
- Préparation :
  - un seul bandeau centré en bas, environ 78 % de la largeur : outils | formes | actions
    (Annuler, Effacer, Améliorations, Niveaux, Formations) | MARCHE/TENIR et un COMBATTRE haut ;
  - caméras centrées juste au-dessus du bandeau ; à droite, une jauge « armée / plafond HÉROÏQUE »
    avec repère doré et coche quand l'armée est sous le plafond ;
  - niveau et or en haut à gauche ; Menu en haut à droite ;
  - plus de compteur ni d'astuce en haut pendant la préparation (le compteur revient au combat).
- Formes : tuiles carrées (environ 50 px à 1280×720), icône et nombre encore à poser en gros. Nom,
  rôle, prix et « posés / possédés » sont dans l'infobulle.
- Bord du champ plus contrasté : extérieur gris moyen (`#262b32`), sol sombre (`#0a0d12`),
  liseré plus clair (`src/data/colors.ts`).
- Améliorations :
  - le recrutement est dans le même écran, en colonne à droite : sections « Formes de base » et
    « Lourdes et élite » avec leurs totaux, barre possédés / capacité par forme, prix en pastille,
    +1 / +10 / Max, total de l'armée ;
  - nœuds acquis bordés de cyan et trait vers chaque nœud acquis en cyan ; prix en pastille ;
  - la sauvegarde (résumé, Exporter, Importer, Nouvelle campagne) est passée dans le Menu.
- Niveau 10 : deux enceintes murées (rempart de 2, porte de 8 face au joueur, deux bâtiments
  pleins dans chacune) de part et d'autre d'une grand-rue ouverte. Même composition qu'avant à
  4 Cercles près (1 738 or au lieu de 1 734) ; toujours gagnable dans `npm run progression`
  (2 essais, 113 s). Aucune unité ennemie n'est posée dans un mur (test).
- Gardé différent, volontairement :
  - nos nœuds gardent leur nom, car nous n'avons pas d'icônes propres pour 62 améliorations, et
    les noms se lisent mieux ;
  - les zones de déploiement restent dessinées, car le cahier les demande ;
  - le recrutement se fait au clic (+1, +10, Max), pas en maintenant un bouton : la capture ne
    montre pas comment le bouton « + » réagit ;
  - les trajets dessinés et les obstacles neutres ne sont pas ajoutés (hors cahier des charges).
