# RIP2

Jeu de bataille automatique dans le navigateur : on peint son armée de formes **cyan**,
on donne un ordre, et on regarde des milliers de soldats affronter l'armée **magenta**.
Projet personnel, inspiré du genre de *We March as One* (dux), avec code, visuels,
sons, textes et niveaux originaux.

| Fichier | Rôle |
|---|---|
| [`docs/PROMPTS_ARENA.md`](docs/PROMPTS_ARENA.md) | **Commence ici** : les prompts à copier dans Arena, dans l'ordre |
| [`docs/CAHIER_DES_CHARGES.md`](docs/CAHIER_DES_CHARGES.md) | Description complète du jeu |
| [`docs/OBSERVATIONS.md`](docs/OBSERVATIONS.md) | Tes notes en jouant à la démo originale (corrige le cahier des charges) |
| [`docs/RASPBERRY_PI.md`](docs/RASPBERRY_PI.md) | Héberger le jeu chez toi |
| [`AGENTS.md`](AGENTS.md) | Règles permanentes pour l'agent |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Organisation du code (simulation, rendu, interface, données) |
| [`docs/JOURNAL.md`](docs/JOURNAL.md) | Ce qui a été fait à chaque étape, choix, mesures, problèmes connus |

## Commandes
```bash
npm install
npm run dev        # serveur de développement (http://localhost:5173)
npm run typecheck  # vérification TypeScript
npm test           # tests Vitest
npm run build      # reconstruit dist/ (à commiter)
npm run preview    # sert dist/ comme le Raspberry Pi
npm run bench:sim  # coût de la simulation seule, sans affichage
```
Banc d'essai dans le navigateur : ajouter `?bench=5000` ou `?bench=30000` à l'adresse
(et `&camera=3d` pour la vue 3D).
