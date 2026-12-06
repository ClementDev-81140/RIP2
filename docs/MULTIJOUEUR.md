# RIP2 en ligne : décisions et conception

## Décisions du propriétaire (6 décembre 2026)
1. **Où jouer :** à distance. Le Raspberry Pi héberge déjà un jeu et un **tunnel Cloudflare**. Le jeu
   est donc servi en HTTPS public (via le tunnel) et en HTTP sur le réseau local : le client doit
   marcher dans les deux cas (`wss://` sous HTTPS, `ws://` sous HTTP, adresse déduite de la page).
2. **Équité :** **budget égal à chaque match**. Pas d'armée de campagne, pas d'or conservé.
3. **Couleurs :** prévoir **8 couleurs de joueur** au total.
4. **Triche :** sans importance pour l'instant. À noter dans le cahier : un client modifié peut tricher.

## Principe technique
- La simulation est déterministe (même graine, mêmes armées, mêmes ordres = même bataille).
  Les joueurs n'échangent donc que des **armées peintes, des ordres et une graine**, jamais
  les positions des soldats. Chaque navigateur calcule la bataille.
- Un petit **relais WebSocket** (Node) tourne sur le Pi : salons, codes, transmission des messages,
  aucune règle de jeu hors contrôle du budget. Il reste léger pour un Pi.
- **Empreinte d'état** envoyée par chaque joueur toutes les N secondes : si elles diffèrent, la
  partie s'arrête avec un message clair (désynchronisation) au lieu de diverger en silence.
- Points de vigilance du déterminisme (constat sur le code actuel) : 3 appels à des fonctions
  trigonométriques ou exponentielles (`src/sim/command.ts`, `src/sim/engine.ts`) dont le résultat
  peut varier d'un navigateur à l'autre ; `performance.now` ne sert qu'aux statistiques du worker.

## Tunnel Cloudflare
- Cloudflare Tunnel relaie les WebSocket, mais coupe une connexion **inactive après environ 100 s** :
  le relais envoie un message de présence toutes les 25 s.
- Le nginx du Pi relaie `/ws` vers le relais local (port 8081) en conservant l'en-tête `Upgrade`.
- On ne sait pas comment le tunnel est configuré (nom public, port visé). À renseigner par le
  propriétaire : soit le tunnel pointe vers le nginx de RIP2 (`http://localhost:8080`), soit on ajoute
  un nom public dédié. Le script d'installation ne modifie ni le tunnel ni les autres sites nginx.

## Modes prévus
| Mode | Joueurs | Principe |
|---|---|---|
| Défi par code | 1 + 1 | Code d'armée à copier-coller, sans serveur |
| Duel | 1 contre 1 | Budget égal, placement secret et simultané, révélation, combat |
| Équipes | 2 contre 2 | Une zone et un budget par joueur, ordres par joueur, un Roi par joueur |
| Mêlée (retenue) | 3 à 8 | Chacun pour soi ou équipes ; demande de généraliser la simulation à plus de 2 camps |
| Plus tard | | Arène asynchrone (armée de défense enregistrée), coopération contre hordes, draft, siège, tournoi avec écran de spectateur |

## Règles communes
- **Budget :** même budget pour tous dans un salon (réglable par l'hôte, de 100 à 5 000 or), mêmes
  améliorations pour tous (préréglage « aucune », « moyennes », « toutes » choisi par l'hôte),
  toutes les formes autorisées sauf liste de formes interdites choisie par l'hôte. Les capacités
  par forme de la campagne ne s'appliquent pas ; la place de la zone et le budget limitent seuls.
- **Zones :** par joueur, de surface égale, générées selon le nombre de joueurs.
- **Salon :** code court de 5 caractères, 2 à 8 places, équipes, prêt/pas prêt, expulsion par l'hôte.
- **Placement secret :** on ne voit pas l'armée adverse avant que tous soient prêts ou que le
  délai (réglable, 60 s par défaut) soit écoulé.
- **Déconnexion :** reconnexion possible avec un jeton gardé dans le navigateur ; une armée
  absente au moment de la révélation est jouée telle quelle (ou vide si rien n'était posé).
- **Fin :** une équipe sans soldat perd ; limite de temps réglable ; match nul possible.
- **Couleurs :** 8 emplacements. En jeu par équipes, une équipe = une famille de teintes.

## Variantes retenues (6 décembre 2026)
À conserver, à réaliser après les étapes 10 à 12 :
- **Chasse au Roi :** perdre son Roi fait perdre la bataille, même avec une grande armée vivante.
  Cela donne de la valeur aux flancs et à la cavalerie. Réglage du salon, utilisable en duel,
  en 2 contre 2 (réfléchir : le Roi de chaque joueur ou d'un seul par équipe) et en solo.
- **Siège :** l'un attaque avec de l'artillerie, l'autre défend une ville avec ses murs et ses
  portes. Les deux camps sont asymétriques (budgets, formes permises et zones différents, mais
  une règle d'équité à définir : par exemple deux manches en échangeant les rôles).
- **Tournoi :** chacun dépose une armée à budget égal et la machine joue tous les matchs
  (championnat ou élimination). Un écran de spectateur pour la télévision montre les matchs et le
  classement.

- **Mêlée de 3 à 8 joueurs (retenue) :** chacun pour soi, ou plusieurs équipes. Dernier camp
  debout gagne. La simulation ne gère aujourd'hui que 2 camps (`TEAM_COUNT = 2`, tableaux d'ordres,
  de Rois, de valeurs et de pertes indexés par équipe) : il faudra la généraliser à 8 camps sans
  changer le résultat des batailles à 2 camps (même empreinte), et chercher l'ennemi le plus proche
  parmi tous les camps hostiles sans ralentir les grandes batailles (mesurer à 30 000 unités).
  Zones de déploiement réparties autour du champ selon le nombre de joueurs, 8 couleurs de la palette,
  classement final par ordre d'élimination. À faire après le 2 contre 2.

Idées à garder pour plus tard, sans priorité :
- **Bannissement :** avant le duel, chaque joueur retire une forme à l'adversaire.
- **Tactique à deux :** les puzzles existants se résolvent à deux, chacun peignant sa moitié.

Autres pistes non retenues pour l'instant : coopération contre des hordes, draft, arène asynchrone
avec classement.
