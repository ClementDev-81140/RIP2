// Mode Rassemblement (cahier §8) : un budget neuf à chaque bataille, on choisit son armée, rien n'est
// conservé. 15 défis à budget fixe (créations RIP2) ; chacun a une armée qui gagne en respectant le
// budget et les formes permises, vérifiée par tests/modes.test.ts.
import type { Scenario, ScenarioSolution } from './scenario.ts';
import type { ShapeId } from './units.ts';

export interface Challenge extends Scenario {
  /** Budget (or) pour composer l'armée. */
  readonly budget: number;
  /** Formes permises (toutes si absent). */
  readonly formes?: readonly ShapeId[];
  /** Le Roi est-il permis ? (Cercle couronné, gratuit) */
  readonly roiPermis: boolean;
  readonly solution: ScenarioSolution;
}

export const DEFIS: readonly Challenge[] = [
  {
    numero: 1,
    id: 'r01',
    nom: 'Premier budget',
    description: '60 pièces d’or contre une troupe de Cercles qui avance. Que choisir ?',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 60,
    roiPermis: true,
    blocs: [
      { forme: 'cercle', x: 22, y: 0, profondeur: 6, largeur: 10 },
    ],
    solution: { ordre: 'tenir', armee: { triangle: 20 }, disposition: 'rangs' },
  },
  {
    numero: 2,
    id: 'r02',
    nom: 'Mur et flèches',
    description: 'Des Carrés devant, des Triangles derrière. Avec 120 or, qu’est-ce qui perce un mur ?',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 120,
    roiPermis: true,
    blocs: [
      { forme: 'carre', x: 18, y: 0, profondeur: 2, largeur: 10 },
      { forme: 'triangle', x: 24, y: 0, profondeur: 3, largeur: 10 },
    ],
    solution: { ordre: 'marche', armee: { triangle: 40 }, disposition: 'rangs' },
  },
  {
    numero: 3,
    id: 'r03',
    nom: 'Charge de cavalerie',
    description: 'Des Losanges vont charger. 90 or pour les arrêter.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 90,
    roiPermis: true,
    blocs: [
      { forme: 'losange', x: 22, y: 0, profondeur: 3, largeur: 8 },
    ],
    solution: { ordre: 'marche', armee: { carre: 30 }, disposition: 'rangs' },
  },
  {
    numero: 4,
    id: 'r04',
    nom: 'Rien que des Cercles',
    description: 'Seuls les Cercles sont à vendre. Assez nombreux, ils viennent à bout de tout.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 100,
    formes: ['cercle'],
    roiPermis: true,
    blocs: [
      { forme: 'carre', x: 20, y: 0, profondeur: 3, largeur: 10 },
    ],
    solution: { ordre: 'marche', armee: { cercle: 100 }, disposition: 'rangs' },
  },
  {
    numero: 5,
    id: 'r05',
    nom: 'Sans archers',
    description: 'Archers ennemis retranchés derrière des Cercles, et pas un Triangle à vendre.',
    ordre: 'tenir',
    roi: false,
    dureeMax: 180,
    budget: 140,
    formes: ['cercle', 'carre', 'losange'],
    roiPermis: true,
    blocs: [
      { forme: 'cercle', x: 18, y: 0, profondeur: 3, largeur: 14 },
      { forme: 'triangle', x: 24, y: 0, profondeur: 3, largeur: 12 },
    ],
    solution: { ordre: 'marche', armee: { losange: 28 }, disposition: 'rangs' },
  },
  {
    numero: 6,
    id: 'r06',
    nom: 'La horde',
    description: 'Deux cents Cercles. Vous n’avez que 180 or.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 180,
    roiPermis: true,
    blocs: [
      { forme: 'cercle', x: 22, y: 0, profondeur: 10, largeur: 20 },
    ],
    solution: { ordre: 'marche', armee: { triangle: 60 }, disposition: 'rangs' },
  },
  {
    numero: 7,
    id: 'r07',
    nom: 'Batterie ennemie',
    description: 'Deux Pentagones bombardent derrière leurs Cercles. Inutile d’en acheter autant : visez vite.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 200,
    roiPermis: true,
    blocs: [
      { forme: 'cercle', x: 18, y: 0, profondeur: 6, largeur: 12 },
      { forme: 'pentagone', x: 38, y: -8, profondeur: 1, largeur: 1 },
      { forme: 'pentagone', x: 38, y: 8, profondeur: 1, largeur: 1 },
    ],
    solution: { ordre: 'marche', armee: { losange: 40 }, disposition: 'rangs' },
  },
  {
    numero: 8,
    id: 'r08',
    nom: 'Le colosse',
    description: 'Un Hexagone de 1 800 PV escorté de Cercles. 400 or pour l’abattre.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 400,
    roiPermis: true,
    blocs: [
      { forme: 'hexagone', x: 22, y: 0, profondeur: 1, largeur: 1 },
      { forme: 'cercle', x: 26, y: 0, profondeur: 2, largeur: 10 },
    ],
    solution: { ordre: 'marche', armee: { cerfVolant: 1, triangle: 30 }, disposition: 'rangs' },
  },
  {
    numero: 9,
    id: 'r09',
    nom: 'Le défilé',
    description: 'Une barre rocheuse, un seul passage, et une horde de Cercles en face. 170 or.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 170,
    roiPermis: true,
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
    numero: 10,
    id: 'r10',
    nom: 'Quarante pièces',
    description: 'Survivez 45 secondes contre une armée entière avec seulement 40 or.',
    ordre: 'marche',
    roi: false,
    dureeMax: 45,
    objectif: 'survivre',
    budget: 40,
    roiPermis: false,
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 8, largeur: 20 },
      { forme: 'losange', x: 30, y: 0, profondeur: 2, largeur: 6 },
    ],
    solution: {
      ordre: 'marche',
      blocs: [
        { forme: 'losange', x: -40, y: -28, profondeur: 2, largeur: 4, trajet: [-46, 30, 40, 34, 44, -34, -46, -34, -46, 30] },
      ],
    },
  },
  {
    numero: 11,
    id: 'r11',
    nom: 'Dans le dos',
    description: 'Des Cercles en face, et des Losanges qui surgissent derrière vos lignes.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 150,
    roiPermis: true,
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
    numero: 12,
    id: 'r12',
    nom: 'Le pont',
    description: 'Une rivière, un pont, et une masse de Cercles qui doit le franchir.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 150,
    roiPermis: true,
    terrain: [
      { type: 'eau', x0: -2, y0: -38, x1: 2, y1: 38 },
      { type: 'pont', x0: -2, y0: 18, x1: 2, y1: 26 },
    ],
    blocs: [
      { forme: 'cercle', x: 24, y: 0, profondeur: 11, largeur: 17 },
    ],
    solution: { ordre: 'marche', armee: { triangle: 50 }, disposition: 'tout' },
  },
  {
    numero: 13,
    id: 'r13',
    nom: 'Cerfs-volants',
    description: 'Deux Cerfs-volants (800 PV, très rapides) protègent des archers. 180 or.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 180,
    roiPermis: true,
    blocs: [
      { forme: 'cerfVolant', x: 22, y: -10, profondeur: 1, largeur: 1 },
      { forme: 'cerfVolant', x: 22, y: 10, profondeur: 1, largeur: 1 },
      { forme: 'triangle', x: 28, y: 0, profondeur: 2, largeur: 12 },
    ],
    solution: { ordre: 'marche', armee: { carre: 60 }, disposition: 'rangs' },
  },
  {
    numero: 14,
    id: 'r14',
    nom: 'La baliste',
    description: 'Une Baliste abat une unité par tir derrière un mur de Carrés. Le nombre est votre arme.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 300,
    roiPermis: true,
    blocs: [
      { forme: 'chevron', x: 36, y: 0, profondeur: 1, largeur: 1 },
      { forme: 'carre', x: 20, y: 0, profondeur: 3, largeur: 10 },
    ],
    solution: { ordre: 'marche', armee: { cercle: 300 }, disposition: 'rangs' },
  },
  {
    numero: 15,
    id: 'r15',
    nom: 'La grande bataille',
    description: 'Toutes les formes en face, et 450 or pour composer votre armée.',
    ordre: 'marche',
    roi: false,
    dureeMax: 180,
    budget: 450,
    roiPermis: true,
    blocs: [
      { forme: 'cercle', x: 16, y: 0, profondeur: 6, largeur: 20 },
      { forme: 'carre', x: 22, y: 0, profondeur: 2, largeur: 14 },
      { forme: 'triangle', x: 27, y: 0, profondeur: 3, largeur: 14 },
      { forme: 'losange', x: 22, y: -28, profondeur: 2, largeur: 4 },
      { forme: 'losange', x: 22, y: 28, profondeur: 2, largeur: 4 },
      { forme: 'pentagone', x: 38, y: 0, profondeur: 1, largeur: 1 },
    ],
    solution: { ordre: 'marche', armee: { triangle: 80, losange: 40 }, disposition: 'rangs' },
  },
];
