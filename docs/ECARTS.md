# Écarts avec le cahier des charges et OBSERVATIONS.md (étape 8, 6 décembre 2026)

Comparaison point par point, après l'étape 8. Pour chaque point : **conforme**, **écart voulu**
(choix documenté, à garder sauf avis contraire), **écart à corriger** (limite connue) ou
**non vérifiable** (rien ne permet de trancher ici). Les « [Choix] » du cahier ne sont pas repris
quand RIP2 les applique tels quels.

## Cahier des charges

### §1 Concept
| Point | État | Détail |
|---|---|---|
| Auto-battler incrémental, peindre, MARCHE/TENIR, COMBATTRE | conforme | |
| Chaque soldat et chaque projectile simulés | conforme | Tableaux par champ (SoA) dans un worker à 30 Hz. |
| Or gagné même en défaite, soldats tombés revenus | conforme | Ligne « Retour » de l'écran de résultat. |
| « Dizaines de milliers » d'unités | conforme, avec réserve | 30 000 unités dans le banc. Voir §11 pour la fluidité. |

### §2 Direction visuelle
| Point | État | Détail |
|---|---|---|
| Joueur magenta `#FF2BD6`, ennemi cyan `#00E5FF`, interface magenta | conforme | Inversion puis interface magenta (`docs/RETOURS_COULEURS.md`, JOURNAL « Inversion des couleurs » et « Interface magenta ») ; texte sombre sur magenta 6,3:1 (WCAG AA) ; or gardé pour argent, pouvoirs, erreurs ; simulation identique au bit près. |
| Neutres gris et désaturés | conforme | Effets : éclats d'explosion gris neutre ; la salve de victoire, la chute d'un Roi et les pouvoirs sont de la couleur de l'armée. |
| Pas de chiffres de dégâts ni de barres de vie par soldat | conforme | Mini-barres seulement pour les grosses unités blessées (choix de l'étape 2). |
| Formes reconnaissables en dézoomant | conforme | Contour, taille minimale à l'écran. |
| Trois caméras 2D, 3D, SURVOL | conforme, écart voulu | La référence grise « survol » pendant le placement ; RIP2 le laisse actif (rien ne l'interdit). Le cadrage du survol est parfois loin de l'action. |
| Vitesse pause, x1, x2, x4 | conforme | |

### §3 Unités
| Point | État | Détail |
|---|---|---|
| Statistiques du tableau | conforme | `src/data/units.ts`. |
| Capacités de départ | conforme | |
| Pentagone | écart à corriger (équilibrage) | Il reste faible pour son prix (300 or) dans les mesures de l'équilibrage. Le cahier ne donne pas de quoi trancher. |

### §4 Combat
| Point | État | Détail |
|---|---|---|
| Ennemi le plus proche, MARCHE, TENIR | conforme | |
| Ordre verrouillé après COMBATTRE (Campagne) | conforme | |
| Ordres par groupe (MARCHE, TENIR, ATTENDRE, FLÈCHE, 16 groupes) | conforme | |
| Collisions, poussée, brèches | conforme | |
| Roi : double-clic, PV et dégâts ×10, aura +30 % | conforme | Au doigt, le double-toucher marche dans un vrai navigateur mais pas dans le contrôle automatique sans écran (limite de l'outil, voir JOURNAL étape 3). |
| Limite de temps | conforme | Niveaux « tenir » et chronomètre. |
| MARCHE/TENIR de l'armée | écart à corriger (petit) | L'ordre choisi dans un mode se retrouve dans un autre mode à la préparation suivante. |
| Archers dans la bataille de 30 000 | écart à corriger (petit) | Dans la démo du banc, ils ne tirent qu'au bout d'environ 30 s (les armées sont plus loin que leur portée). Ça concerne le scénario du banc, pas la règle. |

### §5 Préparation
| Point | État | Détail |
|---|---|---|
| Palette, pinceau, gomme, ANNULER, EFFACER, outils de formation | conforme | |
| Aperçu avant de poser | conforme | |
| Barre du bas = recrutement, TOUT PLACER, Places | conforme | |
| Aucun texte coupé de 390×844 à 3840×2160 | conforme, avec réserve | 4K contrôlé à demi-échelle seulement : le navigateur des tests plante sur une capture 4K pleine. Sur mobile, l'éditeur du Bac à sable prend 45 % de la hauteur. |

### §6 Or et §7 Arbre
| Point | État | Détail |
|---|---|---|
| Parts d'or, primes, notes, place sur le champ | conforme | Valeurs dans `src/data/campaign.ts`. |
| Arbre (62 améliorations, coûts, prérequis) | conforme | |
| Plafond HÉROÏQUE du niveau 5 | écart à corriger (petit) | Le plafond (700 or) dépasse la valeur de l'armée ennemie (508 or) : la note est facile à ce niveau. |

### §8 Modes
| Point | État | Détail |
|---|---|---|
| Campagne, Tactique (15), Commandement, Rassemblement (15), Bac à sable | conforme | Les cinq modes ont été joués jusqu'au résultat par `scripts/parcours-etape8.ts` (étape 8). |
| Tactique, Rassemblement et Bac à sable sans toucher la sauvegarde | conforme | Vérifié octet pour octet par les parcours. Les succès et les options ont leurs propres clés. |
| Pluie de flèches (Commandement) | écart à corriger (petit) | Les flèches arrivent toujours de l'arrière-gauche, quel que soit l'endroit visé. |

### §9 Campagne
| Point | État | Détail |
|---|---|---|
| 50 niveaux originaux, villes aux niveaux 10/20/30/40/50, vagues, rivières | conforme | |
| Batailles jusqu'à environ 30 000 unités | conforme | |
| Taille du champ | écart à corriger (petit) | Le plus grand champ (600 × 535) paraît petit pour 30 000 unités en vue 2D. |

### §10 Sauvegarde, son, confort
| Point | État | Détail |
|---|---|---|
| Sauvegarde automatique, versionnée, export/import | conforme | localStorage (pas d'IndexedDB : inutile à cette taille). |
| Sons WebAudio | **conforme (étape 8)** | Tout est synthétisé au vol (oscillateurs, bruit filtré), sans fichier son. Trois volumes (général, bataille, interface) et une coupure du son. Le contexte audio naît au premier geste du joueur. |
| Souris + clavier, tactile en bonus | conforme | |
| Succès locaux | **conforme (étape 8)** | 21 succès, clé `rip2.succes.v1`, annonce à l'écran, liste avec barres de progression. |

### §11 Performance
| Point | État | Détail |
|---|---|---|
| Calcul sur l'appareil qui joue, Pi = serveur de fichiers | conforme | `dist/` fonctionne servi en HTTP simple par l'adresse réseau : vérifié à l'étape 8 (voir JOURNAL). |
| 60 images/s à 5 000, ≥ 30 images/s à 30 000 (PC avec carte graphique) | **non vérifiable ici** | Le bac à sable de développement n'a pas de carte graphique : le rendu passe par SwiftShader (logiciel), à 1 à 4 images/s, des chiffres sans valeur pour cet objectif. La simulation, elle, est mesurée : 30 000 unités prennent 70 % du budget d'un tick sur un Xeon à 2,6 GHz (contre 81 % avant l'étape 8). Reste à mesurer sur un vrai PC avec `?bench=30000` ; l'option « Qualité : basse » et « Particules : aucune » sont là pour les machines modestes. |
| Banc `?bench=30000` | conforme | `npm run bench:navigateur` le pilote. `?qualite=` et `?particules=` s'ajoutent à l'adresse. |
| Événements par instantané | écart à corriger (limite) | 4 096 au plus par instantané. Au-delà, des éclats et des chocs ne s'affichent pas, sans effet sur la simulation. |

### §12 Hors périmètre
Multijoueur et unités supplémentaires : non faits, comme prévu.

## OBSERVATIONS.md (captures de référence)
| Observation | État dans RIP2 |
|---|---|
| Ennemi en haut, joueur en bas, fronts en largeur | conforme |
| Champ sur presque tout l'écran, peu de choses en haut | conforme, avec réserve : depuis l'étape 8, le haut droit a six petits boutons (Modes, Cadrer, Infos, Succès, Options, Duel). Sur petit écran, ils passent dans « Menu ». |
| Un bandeau en bas, trois groupes, gros bouton de lancement | conforme |
| Caméras au-dessus du bandeau, jauge HÉROÏQUE à droite | conforme |
| Pas de rectangle de zone | **écart voulu** : les zones restent dessinées (le cahier les demande). |
| Unités minuscules, grands blocs | conforme |
| Trajets courbes à poignée | **fait** (étapes 4 et 5 : outil Ordres, FLÈCHE à poignée). La phrase « les trajets ne sont pas ajoutés » d'OBSERVATIONS date d'avant. |
| Arbre en graphe, nœuds à icône sans texte | **écart voulu** : graphe, mais nœuds à nom (pas d'icônes propres pour 62 améliorations). |
| Recrutement dans l'écran de l'arbre, achat en maintenant « + » | **écart voulu** : recrutement aussi dans la barre du bas, achat au clic (+1, +10, Max). |
| Second compteur (drapeau) de l'arbre | non vérifiable (rôle inconnu), non repris |
| Villes : enceintes, ouvertures, bâtiments | conforme |
| Obstacles neutres près du départ | en partie : rocs dans quelques niveaux (26, 34, 47), un défi de Rassemblement et le Bac à sable ; pas dans tous les niveaux comme sur les captures. |
| Bord du champ contrasté | conforme |
| Combat, résultat, sons de la référence | non vérifiable (aucune capture) |

## Hors de l'étape 8 (signalé, pas fait)
- Inversion des couleurs d'équipe (`docs/RETOURS_COULEURS.md`) : faite depuis, puis interface
  passée au magenta (JOURNAL).
- Identité visuelle (logo, favicon, manifeste) : étape 9.
