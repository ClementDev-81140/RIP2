// Sons de RIP2 (étape 8) : tous synthétisés au vol par WebAudio (oscillateurs et bruit), aucun
// fichier son. Chaque son est décrit ici ; src/ui/audio.ts ne fait que les jouer. [Choix]

/** Note simple : forme d'onde, fréquence de départ et d'arrivée (Hz), départ et durée (s), volume. */
export interface ToneDef {
  readonly onde: OscillatorType;
  readonly f0: number;
  readonly f1: number;
  readonly debut: number;
  readonly duree: number;
  readonly gain: number;
}

/** Bruit filtré : filtre passe-bande, fréquence de départ et d'arrivée, résonance, durée, volume. */
export interface NoiseDef {
  readonly f0: number;
  readonly f1: number;
  readonly q: number;
  readonly debut: number;
  readonly duree: number;
  readonly gain: number;
}

export interface SoundDef {
  readonly notes?: readonly ToneDef[];
  readonly bruits?: readonly NoiseDef[];
  /** Bus : bataille ou interface (volumes séparés). */
  readonly bus: 'bataille' | 'interface';
  /** Intervalle minimal entre deux lectures (ms, temps réel). */
  readonly intervalleMs: number;
  /** Variation aléatoire de hauteur (fraction, ± ; 0 = aucune). */
  readonly variation: number;
}

const note = (onde: OscillatorType, f0: number, f1: number, debut: number, duree: number, gain: number): ToneDef => ({ onde, f0, f1, debut, duree, gain });
const bruit = (f0: number, f1: number, q: number, debut: number, duree: number, gain: number): NoiseDef => ({ f0, f1, q, debut, duree, gain });

export const SONS = {
  // ---------------------------------------------------------------- bataille
  /** Chocs de la mêlée : un claquement bref par paquet de morts. */
  choc: { bus: 'bataille', intervalleMs: 55, variation: 0.25, bruits: [bruit(2200, 900, 1.2, 0, 0.07, 0.5)], notes: [note('triangle', 320, 140, 0, 0.06, 0.18)] },
  /** Volée de flèches : souffle descendant. */
  volee: { bus: 'bataille', intervalleMs: 140, variation: 0.15, bruits: [bruit(3800, 1400, 2.5, 0, 0.22, 0.32)] },
  /** Explosion (barils, artillerie) : coup sourd et souffle. */
  explosion: { bus: 'bataille', intervalleMs: 120, variation: 0.12, notes: [note('sine', 110, 38, 0, 0.45, 0.9)], bruits: [bruit(900, 120, 0.8, 0, 0.5, 0.55)] },
  /** Chute d'un Roi : cloche grave. */
  roi: {
    bus: 'bataille',
    intervalleMs: 400,
    variation: 0,
    notes: [note('sine', 196, 196, 0, 1.6, 0.6), note('sine', 293.7, 293.7, 0, 1.2, 0.25), note('triangle', 98, 96, 0, 1.8, 0.35)],
  },
  /** Pouvoir du Commandement : montée lumineuse. */
  pouvoir: { bus: 'bataille', intervalleMs: 200, variation: 0, notes: [note('triangle', 330, 660, 0, 0.35, 0.4), note('sine', 495, 990, 0.05, 0.4, 0.25)], bruits: [bruit(1500, 5000, 1.5, 0, 0.35, 0.12)] },
  /** Lancement du combat : cor bref. */
  combat: {
    bus: 'bataille',
    intervalleMs: 500,
    variation: 0,
    notes: [note('sawtooth', 146.8, 146.8, 0, 0.32, 0.22), note('sawtooth', 220, 220, 0.12, 0.5, 0.2), note('sine', 293.7, 293.7, 0.12, 0.55, 0.25)],
  },
  victoire: {
    bus: 'interface',
    intervalleMs: 800,
    variation: 0,
    notes: [note('triangle', 392, 392, 0, 0.18, 0.4), note('triangle', 493.9, 493.9, 0.14, 0.18, 0.4), note('triangle', 587.3, 587.3, 0.28, 0.5, 0.45), note('sine', 784, 784, 0.28, 0.6, 0.2)],
  },
  defaite: {
    bus: 'interface',
    intervalleMs: 800,
    variation: 0,
    notes: [note('triangle', 392, 392, 0, 0.25, 0.4), note('triangle', 349.2, 349.2, 0.2, 0.25, 0.4), note('triangle', 293.7, 280, 0.4, 0.7, 0.45)],
  },
  egalite: { bus: 'interface', intervalleMs: 800, variation: 0, notes: [note('triangle', 392, 392, 0, 0.25, 0.35), note('triangle', 392, 392, 0.25, 0.4, 0.3)] },
  // ---------------------------------------------------------------- interface
  clic: { bus: 'interface', intervalleMs: 30, variation: 0.03, notes: [note('square', 1250, 900, 0, 0.035, 0.08)] },
  achat: { bus: 'interface', intervalleMs: 60, variation: 0.02, notes: [note('square', 1318.5, 1318.5, 0, 0.05, 0.1), note('square', 1975.5, 1975.5, 0.05, 0.09, 0.1)] },
  succes: {
    bus: 'interface',
    intervalleMs: 300,
    variation: 0,
    notes: [note('sine', 659.3, 659.3, 0, 0.2, 0.35), note('sine', 880, 880, 0.1, 0.25, 0.35), note('sine', 1318.5, 1318.5, 0.2, 0.6, 0.3), note('triangle', 1760, 1760, 0.2, 0.5, 0.08)],
  },
} as const satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof SONS;

/** Mixage des sons de bataille, lus d'après chaque instantané de la simulation. [Choix] */
export const MIXAGE = {
  /** Voix simultanées au plus (au-delà, les nouveaux sons sont ignorés). */
  voixMax: 24,
  /** Volume d'un choc selon le nombre de morts du paquet : gain = min(1, chocBase + chocParMort × log2(1 + morts)). */
  chocBase: 0.25,
  chocParMort: 0.12,
  /** Nouveaux projectiles (hausse du nombre en vol) pour déclencher une volée. */
  voleeSeuil: 6,
  /** Volume général : courbe (volume / 100) ^ courbe, pour un réglage plus naturel à l'oreille. */
  courbe: 2,
  /** Gain maximal du bus principal (marge contre la saturation). */
  gainMax: 0.8,
} as const;
