# RIP2 : transmettre les captures à Arena

5 décembre 2026. Copie du document Claude du même nom ; la section « État du dépôt » est actualisée.

Arena n'a reçu les captures ni dans sa conversation ni sur GitHub. Au dernier commit de l'étape 4,
les images de la branche d'Arena sont ses propres captures du jeu, dans `docs/captures/`.

**Pour Arena :** ce fichier ne contient aucune capture. Tant que le dossier `captures-originales/`
n'existe pas, ne devine pas leur contenu : continue avec le cahier des charges et `OBSERVATIONS.md`.

## Transmettre les captures

1. Rejoindre les captures au prochain message Arena et vérifier que les miniatures apparaissent avant d'envoyer.
2. Si elles n'arrivent toujours pas, passer par GitHub :
   - Mettre d'abord le dépôt en privé (Settings → General → Change visibility), car ce sont des images d'un jeu commercial. Vérifier ensuite qu'Arena y a toujours accès.
   - Sur la branche `arena/16a745a0-rip2`, choisir « Add file » → « Upload files », puis glisser un dossier nommé `captures-originales`.

Message à envoyer ensuite à Arena :

```
J'ai ajouté des captures du jeu qui m'inspire dans captures-originales/ sur ta branche.
Récupère les derniers commits, ouvre chaque image et dis-moi en quelques lignes ce que tu y vois.
Sers-t'en pour la disposition, les proportions et la lisibilité, sans copier d'assets ni de textes.
Reporte tes constats dans docs/OBSERVATIONS.md, puis ajuste le travail en cours.
Si tu n'arrives pas à lire les images, dis-le au lieu de deviner.
```

Autre possibilité : joindre les captures à la conversation avec Claude, qui peut les décrire en détail dans `docs/OBSERVATIONS.md`, lisible par Arena.

## État du dépôt et suite

Les étapes 1 et 2 sont dans `main` depuis la fusion de la [Pull Request #1](https://github.com/ClementDev-81140/RIP2/pull/1). Les étapes 3 et 4 attendent dans la [Pull Request #2](https://github.com/ClementDev-81140/RIP2/pull/2), ouverte. Le dépôt est public. Les étapes 2 à 4 n'ont pas été testées par Claude.

- [ ] Transmettre les captures à Arena et faire ajuster les étapes 3 et 4.
- [ ] Tester l'aperçu, puis fusionner la Pull Request #2.
- [ ] Installer ou mettre à jour le jeu sur le Raspberry Pi (`docs/RASPBERRY_PI.md` ; section « Si tu passes le dépôt en privé » le cas échéant).
- [ ] Ouvrir une nouvelle conversation Arena pour l'étape 5.
