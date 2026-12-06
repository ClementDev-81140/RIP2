# Règles pour l'agent qui construit RIP2

## Avant de coder
1. Lis `docs/CAHIER_DES_CHARGES.md`, puis `docs/OBSERVATIONS.md`.
   En cas de contradiction, **OBSERVATIONS.md gagne** (c'est ce que le propriétaire a vu en jeu).
2. Si des captures d'écran sont jointes à la conversation, elles priment sur le texte
   pour la disposition de l'interface et les proportions (jamais pour copier des assets).
3. Annonce ton plan en quelques lignes, puis réalise **uniquement** l'étape demandée.

## Contraintes techniques (non négociables)
- TypeScript strict + Vite. Rendu WebGL2 instancié (Three.js autorisé). Pas de moteur lourd.
- Simulation dans un Web Worker, pas de temps fixe (30 Hz), séparée du rendu.
- Données des unités en tableaux typés (structure de tableaux), grille spatiale pour les voisins.
  Aucun objet JS alloué par soldat ni par tick.
- Aléatoire à graine : même armée + même niveau + mêmes ordres = même résultat.
- Le jeu est servi en **HTTP simple sur un réseau local** : n'utilise ni SharedArrayBuffer,
  ni service worker, ni aucune API réservée aux contextes sécurisés (HTTPS).
  Échange avec le worker par ArrayBuffer transférables.
- Aucune ressource externe à l'exécution (pas de CDN, pas de police distante, pas d'analytics).
- `vite.config.ts` : `base: './'`.
- Tout l'équilibrage (unités, compétences, niveaux, or, couleurs) dans des fichiers de données
  sous `src/data/`, jamais en dur dans la logique.
- Interface en **français**.

## Contenu
- Nom du jeu : **RIP2**. Le nom « We March as One » n'apparaît nulle part dans le jeu.
- Tout est créé ici : aucun fichier, code, son, musique, police, logo, texte ou niveau
  extrait ou recopié du jeu original.
- Couleurs : joueur = magenta `#FF2BD6`, ennemi = cyan `#00E5FF` ; interface (boutons, sélection,
  accents, titres, focus, survol) **magenta**, comme le joueur ; texte sombre `#08060A` sur fond
  magenta (contraste WCAG AA vérifié par test). Or `#E6C86E` réservé à l'argent, aux pouvoirs et aux
  erreurs. Rien d'interface en cyan : le cyan désigne toujours l'ennemi. Aucun bleu/rouge d'équipe. Valeurs dans `src/data/colors.ts` seulement (le CSS les
  reçoit par `--joueur`, `--ennemi`, `--accent`) ; dans le code, dire `joueur` / `ennemi`, jamais
  le nom d'une couleur.

## Définition de « terminé » (à chaque étape)
- `npm run typecheck`, `npm test` et `npm run build` réussissent.
- Le dossier `dist/` reconstruit est **commité** (le Raspberry Pi le sert tel quel, sans Node).
- Tu as ouvert le jeu dans un navigateur, sans erreur console, et tu le montres (aperçu ou capture).
- `docs/JOURNAL.md` mis à jour : fait, pas fait, choix pris, problèmes connus.
- Une seule Pull Request vers `main`, avec une liste « comment tester » en français.
- Ne prétends jamais qu'un test ou une vérification a réussi si tu ne l'as pas lancé.
- Ne casse pas les étapes précédentes. Ne modifie pas `deploy/` sans le signaler.
