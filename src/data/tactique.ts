// Mode Tactique (cahier §8) : armée imposée, ni recrutement ni or, pas de Roi ; puzzles de placement
// et d'ordres. 15 puzzles originaux (créations RIP2). Chaque puzzle a au moins une solution vérifiée
// par tests/modes.test.ts, et aucune disposition automatique (« Tout placer », rangs, ligne, colonne,
// ailes, en MARCHE ou en TENIR) ne le résout : il faut réfléchir au placement ou aux ordres.
import type { Scenario, ScenarioSolution } from './scenario.ts';
import type { ShapeId } from './units.ts';

export interface TacticPuzzle extends Scenario {
  /** Armée imposée (unités par forme), sans Roi. */
  readonly armee: Readonly<Partial<Record<ShapeId, number>>>;
  /** Indice affiché sous la description. */
  readonly indice: string;
  readonly solution: ScenarioSolution;
}

export const TACTIQUE: readonly TacticPuzzle[] = [
  {
    numero: 1,
    id: 't01',
    nom: 'Le goulet',
    description: 'Une horde de Cercles marche sur vous. Une barre rocheuse coupe le champ, percée d’un seul passage.',
    indice: 'Bouchez le passage avec les Carrés et laissez les Triangles tirer par-dessus. Ne sortez pas.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 24, triangle: 32 },
    terrain: [
      { type: 'roc', x0: -30, y0: -38, x1: -26, y1: -3 },
      { type: 'roc', x0: -30, y0: 3, x1: -26, y1: 38 },
    ],
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 10, largeur: 20 },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'carre', x: -33, y: 0, profondeur: 3, largeur: 8 },
        { forme: 'triangle', x: -40, y: 0, profondeur: 4, largeur: 8 },
      ],
    },
  },
  {
    numero: 2,
    id: 't02',
    nom: 'Chacun son adversaire',
    description: 'Des Carrés au nord, des Triangles au sud. Vous avez des Triangles et des Losanges.',
    indice: 'Les Triangles usent les Carrés de loin ; les Losanges fondent sur les archers.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { triangle: 24, losange: 20 },
    blocs: [
      { forme: 'carre', x: 20, y: -20, profondeur: 3, largeur: 12 },
      { forme: 'triangle', x: 20, y: 20, profondeur: 3, largeur: 12 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'triangle', x: -16, y: -20, profondeur: 2, largeur: 12 },
        { forme: 'losange', x: -14, y: 20, profondeur: 2, largeur: 10 },
      ],
    },
  },
  {
    numero: 3,
    id: 't03',
    nom: 'Le miroir',
    description: 'Cette fois les Triangles sont au nord et les Losanges ennemis au sud.',
    indice: 'Les Carrés arrêtent la cavalerie ; vos Losanges chargent les archers.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 24, losange: 16 },
    blocs: [
      { forme: 'triangle', x: 20, y: -20, profondeur: 3, largeur: 12 },
      { forme: 'losange', x: 20, y: 20, profondeur: 3, largeur: 10 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'losange', x: -14, y: -20, profondeur: 2, largeur: 8 },
        { forme: 'carre', x: -16, y: 20, profondeur: 2, largeur: 12 },
      ],
    },
  },
  {
    numero: 4,
    id: 't04',
    nom: 'Trois contre trois',
    description: 'Losanges, Carrés et Triangles ennemis, côte à côte. Votre armée a les mêmes formes.',
    indice: 'Chaque forme a sa proie : Carré contre Losange, Triangle contre Carré, Losange contre Triangle.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 20, triangle: 20, losange: 16 },
    blocs: [
      { forme: 'losange', x: 20, y: -24, profondeur: 2, largeur: 12 },
      { forme: 'carre', x: 20, y: 0, profondeur: 2, largeur: 12 },
      { forme: 'triangle', x: 20, y: 24, profondeur: 2, largeur: 12 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'carre', x: -16, y: -24, profondeur: 2, largeur: 10 },
        { forme: 'triangle', x: -16, y: 0, profondeur: 2, largeur: 10 },
        { forme: 'losange', x: -14, y: 24, profondeur: 2, largeur: 8 },
      ],
    },
  },
  {
    numero: 5,
    id: 't05',
    nom: 'Deux passages',
    description: 'La barre rocheuse a deux brèches, au nord et au sud. Les Cercles chercheront les deux.',
    indice: 'Partagez l’armée : un bouchon de Carrés et un tir de Triangles derrière chaque brèche.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 24, triangle: 30 },
    terrain: [
      { type: 'roc', x0: -30, y0: -38, x1: -26, y1: -23 },
      { type: 'roc', x0: -30, y0: -17, x1: -26, y1: 17 },
      { type: 'roc', x0: -30, y0: 23, x1: -26, y1: 38 },
    ],
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 9, largeur: 20 },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'carre', x: -33, y: -20, profondeur: 3, largeur: 4 },
        { forme: 'carre', x: -33, y: 20, profondeur: 3, largeur: 4 },
        { forme: 'triangle', x: -39, y: -14, profondeur: 3, largeur: 5 },
        { forme: 'triangle', x: -39, y: 14, profondeur: 3, largeur: 5 },
      ],
    },
  },
  {
    numero: 6,
    id: 't06',
    nom: 'Embuscade',
    description: 'Des Cercles en face… et des Losanges qui surgissent derrière vos lignes peu après le début.',
    indice: 'Placez les Carrés au fond de votre zone, face à l’arrière ; les Triangles devant eux.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 20, triangle: 30 },
    blocs: [
      { forme: 'cercle', x: 22, y: 0, profondeur: 6, largeur: 14 },
    ],
    vagues: [
      { temps: 6, blocs: [{ forme: 'losange', x: -47, y: 0, profondeur: 2, largeur: 14 }] },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'carre', x: -40, y: 0, profondeur: 2, largeur: 10 },
        { forme: 'triangle', x: -30, y: 0, profondeur: 3, largeur: 10 },
      ],
    },
  },
  {
    numero: 7,
    id: 't07',
    nom: 'Le marteau et l’enclume',
    description: 'Une ligne de Cercles protège des archers ; l’ennemi ne bouge pas.',
    indice: 'Les Losanges partent tout de suite par les ailes ; les Cercles attendent quelques secondes, puis avancent.',
    ordre: 'tenir',
    roi: false,
    dureeMax: 180,
    armee: { losange: 16, cercle: 40 },
    blocs: [
      { forme: 'cercle', x: 18, y: 0, profondeur: 4, largeur: 16 },
      { forme: 'triangle', x: 24, y: 0, profondeur: 2, largeur: 16 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'cercle', x: -16, y: 0, profondeur: 2, largeur: 20, attente: 12 },
        { forme: 'losange', x: -24, y: -30, profondeur: 2, largeur: 4, trajet: [8, -36, 26, -8] },
        { forme: 'losange', x: -24, y: 30, profondeur: 2, largeur: 4, trajet: [8, 36, 26, 8] },
      ],
    },
  },
  {
    numero: 8,
    id: 't08',
    nom: 'Prendre à revers',
    description: 'Une ligne de Carrés protège des archers qui ne bougent pas.',
    indice: 'Les Losanges contournent par les ailes (trajet) ; les Triangles attendent un peu avant d’avancer.',
    ordre: 'tenir',
    roi: false,
    dureeMax: 180,
    armee: { losange: 20, triangle: 24 },
    blocs: [
      { forme: 'carre', x: 16, y: 0, profondeur: 2, largeur: 14 },
      { forme: 'triangle', x: 21, y: 0, profondeur: 2, largeur: 18 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'losange', x: -20, y: -26, profondeur: 2, largeur: 5, trajet: [6, -34, 24, -10] },
        { forme: 'losange', x: -20, y: 26, profondeur: 2, largeur: 5, trajet: [6, 34, 24, 10] },
        { forme: 'triangle', x: -20, y: 0, profondeur: 3, largeur: 8, attente: 15 },
      ],
    },
  },
  {
    numero: 9,
    id: 't09',
    nom: 'Contre-batterie',
    description: 'Deux Pentagones tirent de loin derrière un rideau de Cercles.',
    indice: 'Deux petits groupes de Losanges filent sur les Pentagones par les bords ; le reste attend.',
    ordre: 'tenir',
    roi: false,
    dureeMax: 180,
    armee: { triangle: 24, losange: 8 },
    blocs: [
      { forme: 'cercle', x: 18, y: 0, profondeur: 6, largeur: 16 },
      { forme: 'pentagone', x: 38, y: -8, profondeur: 1, largeur: 1 },
      { forme: 'pentagone', x: 38, y: 8, profondeur: 1, largeur: 1 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'losange', x: -20, y: -30, profondeur: 2, largeur: 2, trajet: [10, -35, 38, -10] },
        { forme: 'losange', x: -20, y: 30, profondeur: 2, largeur: 2, trajet: [10, 35, 38, 10] },
        { forme: 'triangle', x: -18, y: 0, profondeur: 3, largeur: 8, attente: 12 },
      ],
    },
  },
  {
    numero: 10,
    id: 't10',
    nom: 'La rivière',
    description: 'Une rivière traverse votre zone ; un seul pont, tout au nord.',
    indice: 'Restez derrière l’eau : quelques Carrés gardent le pont, les Triangles tirent sur la rive.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 12, triangle: 36 },
    terrain: [
      { type: 'eau', x0: -28, y0: -38, x1: -24, y1: 38 },
      { type: 'pont', x0: -28, y0: 30, x1: -24, y1: 36 },
    ],
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 9, largeur: 18 },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'triangle', x: -31, y: 6, profondeur: 3, largeur: 12 },
        { forme: 'carre', x: -31, y: 27, profondeur: 2, largeur: 6 },
      ],
    },
  },
  {
    numero: 11,
    id: 't11',
    nom: 'Le gant retourné',
    description: 'Cavalerie sur les deux ailes, archers au centre.',
    indice: 'Carrés face aux Losanges ennemis, vos propres Losanges au centre contre les archers.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 20, losange: 12, triangle: 10 },
    blocs: [
      { forme: 'losange', x: 20, y: -24, profondeur: 2, largeur: 6 },
      { forme: 'triangle', x: 22, y: 0, profondeur: 2, largeur: 12 },
      { forme: 'losange', x: 20, y: 24, profondeur: 2, largeur: 6 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'carre', x: -15, y: -24, profondeur: 2, largeur: 5 },
        { forme: 'carre', x: -15, y: 24, profondeur: 2, largeur: 5 },
        { forme: 'losange', x: -14, y: 0, profondeur: 2, largeur: 6 },
        { forme: 'triangle', x: -20, y: 0, profondeur: 2, largeur: 5 },
      ],
    },
  },
  {
    numero: 12,
    id: 't12',
    nom: 'La cour',
    description: 'Tenez 40 secondes face à une foule de Cercles. Des bâtiments forment une cour à une seule entrée.',
    indice: 'Entrez dans la cour : Carrés à l’entrée, Triangles au fond.',
    ordre: 'marche',
    roi: false,
    dureeMax: 40,
    objectif: 'survivre',
    armee: { carre: 16, triangle: 24 },
    terrain: [
      { type: 'batiment', x0: -46, y0: -10, x1: -42, y1: 10 },
      { type: 'batiment', x0: -46, y0: -12, x1: -30, y1: -8 },
      { type: 'batiment', x0: -46, y0: 8, x1: -30, y1: 12 },
      { type: 'batiment', x0: -32, y0: -12, x1: -28, y1: -3 },
      { type: 'batiment', x0: -32, y0: 3, x1: -28, y1: 12 },
    ],
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 10, largeur: 20 },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'carre', x: -34, y: 0, profondeur: 2, largeur: 6 },
        { forme: 'triangle', x: -39, y: 0, profondeur: 4, largeur: 6 },
      ],
    },
  },
  {
    numero: 13,
    id: 't13',
    nom: 'La fuite',
    description: 'Survivez 40 secondes avec quelques Losanges contre une armée bien plus forte.',
    indice: 'Ne combattez pas : faites courir vos Losanges tout autour du champ (trajet).',
    ordre: 'marche',
    roi: false,
    dureeMax: 40,
    objectif: 'survivre',
    armee: { losange: 16 },
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 8, largeur: 20 },
      { forme: 'losange', x: 30, y: 0, profondeur: 2, largeur: 6 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'losange', x: -40, y: -28, profondeur: 2, largeur: 8, trajet: [-46, 30, 40, 34, 44, -34, -46, -34, -46, 30] },
      ],
    },
  },
  {
    numero: 14,
    id: 't14',
    nom: 'L’appât',
    description: 'Survivez 40 secondes : la cavalerie ennemie charge ce qu’elle voit en premier.',
    indice: 'Offrez-lui des Cercles loin de vos Carrés, que vous regroupez dans un coin.',
    ordre: 'marche',
    roi: false,
    dureeMax: 40,
    objectif: 'survivre',
    armee: { carre: 24, cercle: 30 },
    blocs: [
      { forme: 'losange', x: 22, y: 0, profondeur: 4, largeur: 12 },
      { forme: 'triangle', x: 30, y: 0, profondeur: 2, largeur: 10 },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'carre', x: -42, y: -26, profondeur: 3, largeur: 8 },
        { forme: 'cercle', x: -30, y: 24, profondeur: 3, largeur: 10, trajet: [-40, 30] },
      ],
    },
  },
  {
    numero: 15,
    id: 't15',
    nom: 'Le pont',
    description: 'Une rivière coupe le champ en deux. Une masse de Cercles devra passer par l’unique pont.',
    indice: 'N’allez pas au-devant : attendez au débouché du pont, Carrés devant, Triangles juste derrière.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    armee: { carre: 20, triangle: 30 },
    terrain: [
      { type: 'eau', x0: -2, y0: -38, x1: 2, y1: 38 },
      { type: 'pont', x0: -2, y0: 18, x1: 2, y1: 26 },
    ],
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 11, largeur: 17 },
    ],
    solution: {
      ordre: 'tenir',
      blocs: [
        { forme: 'carre', x: -13, y: 22, profondeur: 2, largeur: 10 },
        { forme: 'triangle', x: -18, y: 22, profondeur: 3, largeur: 10 },
      ],
    },
  },
];
