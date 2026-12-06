# Retours de jeu : couleurs de l'interface, réinitialisation des achats, barre du bas, ordres, déplacement de la carte

Demande unique. Lis AGENTS.md et docs/JOURNAL.md. Remplace la demande « interface tout en magenta » de
RETOURS_COULEURS.md si elle n'est pas encore faite ; si elle est déjà faite, la corrige avec les points 1 à 5.

## 1. Couleurs : magenta exact, mais varié
- Le magenta est exactement `#FF00FF` (joueur et interface). Mets à jour `src/data/colors.ts`, le logo et le favicon sur cette valeur, et remplace partout l'ancien `#FF2BD6`.
- L'interface ne doit pas être uniquement magenta. Sur un fond sombre, un magenta pur et plein partout fatigue : adoucis-le (aplats foncés, bordures et textes magenta, magenta vif réservé à l'action principale).
- Ajoute deux couleurs d'accent, définies dans les données (pas en dur) :
  - **or/jaune** : trophées, succès, or gagné, récompenses, notes, pouvoirs ;
  - **cyan** : informations et boutons secondaires uniquement en dehors du champ, en un peu de touches. Le cyan est la couleur de l'ennemi : aucun élément cyan de l'interface ne doit se trouver sur le champ ni indiquer un camp.
- Sur le champ, seules les couleurs d'équipe (magenta joueur, cyan ennemi) existent, avec l'or pour les pouvoirs.
- Contraste du texte WCAG AA partout. Régénère les captures du menu principal, de l'écran de résultat, des succès et des options.

## 2. Réinitialiser les achats de troupes
- Dans la préparation (et le panneau des retours/recrutement), un bouton « Réinitialiser les achats » qui rend **exactement** l'or dépensé en troupes, retire les troupes achetées et les retire du champ, pour pouvoir essayer une autre composition.
- Confirmation avant d'agir. Aucun gain d'or possible (le remboursement est égal au prix payé, y compris les paliers de prix).
- Si c'est simple, propose aussi la même réinitialisation pour l'arbre des améliorations, avec son propre bouton et sa confirmation. Sinon, note-le dans docs/ECARTS.md.
- Disponible avant COMBATTRE seulement, dans tous les modes qui permettent d'acheter. Sauvegardé, annulable une fois par ANNULER si c'est faisable.
- Tests : remboursement exact après plusieurs achats, sauvegarde cohérente, aucun gain d'or.

## 3. Pinceau et sélection de troupe dans la barre du bas
- Le pinceau (taille, forme) et la sélection du type de troupe ne doivent plus être au-dessus du champ. Ils vont dans la barre du bas, en bas à GAUCHE, sous ou à côté de la gomme, des ordres, d'ANNULER et d'EFFACER, comme un seul groupe d'outils.
- Libère le haut de l'écran. Vérifie l'affichage de 390×844 à 3840×2160 sans texte coupé ni recouvrement des boutons de caméra et de la jauge HÉROÏQUE.

## 4. Flèches d'ordres
- Les flèches d'ordres (et leurs poignées) ne sont affichées que pendant la préparation. Elles disparaissent au démarrage du combat (au clic sur COMBATTRE) et reviennent si on retourne à la préparation.

## 5. Déplacer la carte à la souris pendant la préparation
- Pendant la préparation comme pendant le combat, on peut déplacer la carte à la souris (clic molette ou clic droit maintenu, et la manière déjà utilisée pendant le combat), sans gêner la pose des unités. Zoom à la molette dans les deux phases.
- Au tactile : deux doigts pour déplacer et zoomer, un doigt pour peindre.

## Fin
Mets à jour docs/RETOURS_COULEURS.md, AGENTS.md (règle de couleurs), docs/ECARTS.md, docs/JOURNAL.md. Relance typecheck, tests, build, les parcours existants (ajoute un parcours pour les points 2 à 5), le test de même graine (résultats de simulation identiques) et vérifie qu'aucune console n'a d'erreur.
Commite et envoie tout sur GitHub et confirme le numéro du dernier commit.
