# Héberger RIP2 sur ton Raspberry Pi

Prérequis : Raspberry Pi OS, connecté à ta box, et au moins l'étape 1 fusionnée dans `main`
(le dossier `dist/` doit exister).

## Installation (dépôt public)
```bash
curl -fsSLO https://raw.githubusercontent.com/ClementDev-81140/RIP2/main/deploy/install-pi.sh
sudo bash install-pi.sh
```
Puis, depuis un PC ou une tablette chez toi : `http://ADRESSE-DU-PI:8080`
(l'adresse s'affiche à la fin ; réserve-la dans ta box pour qu'elle ne change pas).

## Mettre à jour après une Pull Request fusionnée
```bash
sudo rip2-update
```

## Si tu passes le dépôt en privé
1. Sur le Pi : `sudo ssh-keygen -t ed25519 -f /root/.ssh/id_ed25519 -N ""` (si le fichier n'existe pas),
   puis `sudo cat /root/.ssh/id_ed25519.pub`.
2. GitHub > RIP2 > Settings > Deploy keys > Add : colle la clé, **sans** droit d'écriture.
3. `sudo ssh -T git@github.com` une fois ; vérifie l'empreinte avec celle publiée par GitHub avant d'accepter.
4. Copie `deploy/install-pi.sh` sur le Pi (téléchargé depuis GitHub), puis :
   `sudo REPO_URL=git@github.com:ClementDev-81140/RIP2.git bash install-pi.sh`

## Bon à savoir
- Le Pi distribue les fichiers ; c'est l'appareil qui affiche la page qui calcule la bataille.
  Jouer sur le navigateur du Pi lui-même sera limité aux petites armées.
- La sauvegarde reste dans le navigateur utilisé (export/import pour changer d'appareil).
- N'ouvre pas le port sur ta box. Pour jouer hors de chez toi, utilise un VPN comme Tailscale.
