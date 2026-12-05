// Modificateurs d'une armée (issus de l'arbre de compétences) tels que la simulation les applique.
// Objet simple, transmissible au worker. Les paramètres fixes (durées, rayons) sont dans
// src/data/skills.ts (EFFETS) ; ici, seulement ce qui varie d'une armée à l'autre.
import { KIND_COUNT } from '../data/units.ts';

/** Valeurs par forme : multiplicateurs (1 = neutre) ou intensités (0 = sans effet). */
export const MOD_MULT_KEYS = ['pv', 'degats', 'cadence', 'portee', 'zone'] as const;
export const MOD_EFFECT_KEYS = [
  /** Projectiles bloqués (pavois). */
  'pavois',
  /** Part des dégâts de mêlée renvoyée (épines). */
  'epines',
  /** Réduction des dégâts subis par voisin de même forme (mur de boucliers). */
  'mur',
  /** Ralentissement infligé aux lourds et élites touchés (agrippement). */
  'agrippement',
  /** Ralentissement infligé par les flèches (barbelées). */
  'barbelees',
  /** Part des dégâts reçue par une 2e cible (flèches perçantes). */
  'percantes',
  /** Brûlure (dégâts par seconde) infligée par les flèches. */
  'brulure',
  /** Multiplicateur de cadence après un coup de charge (baptême du sang). */
  'bapteme',
  /** Coups de la première charge renforcée (lance). */
  'lance',
  /** Réduction des dégâts subis par les alliés proches de cette forme (bastion). */
  'bastion',
  /** Ralentissement de la cadence des ennemis proches de cette forme (effroi). */
  'effroi',
] as const;

export type ModMultKey = (typeof MOD_MULT_KEYS)[number];
export type ModEffectKey = (typeof MOD_EFFECT_KEYS)[number];
export type ModKey = ModMultKey | ModEffectKey;

export interface TeamMods {
  /** Valeur par forme (index = type d'unité). */
  readonly forme: Readonly<Record<ModKey, readonly number[]>>;
  /** Cadence en plus par type d'unité présent au départ (armes combinées). */
  readonly armesCombinees: number;
  /** Multiplicateur du rayon de l'aura du Roi. */
  readonly auraRoi: number;
  /** Multiplicateur des dégâts subis par le Roi. */
  readonly armureRoi: number;
  /** Chance qu'un Cercle tombé se divise. */
  readonly mitose: number;
  /** Chance qu'un Cercle tombé explose. */
  readonly barils: number;
}

export function neutralMods(): TeamMods {
  const forme = {} as Record<ModKey, number[]>;
  for (const k of MOD_MULT_KEYS) forme[k] = new Array<number>(KIND_COUNT).fill(1);
  for (const k of MOD_EFFECT_KEYS) forme[k] = new Array<number>(KIND_COUNT).fill(0);
  return { forme, armesCombinees: 0, auraRoi: 1, armureRoi: 1, mitose: 0, barils: 0 };
}

/** Copie modifiable (construction des modificateurs). */
export function mutableMods(): {
  forme: Record<ModKey, number[]>;
  armesCombinees: number;
  auraRoi: number;
  armureRoi: number;
  mitose: number;
  barils: number;
} {
  const m = neutralMods();
  const forme = {} as Record<ModKey, number[]>;
  for (const k of [...MOD_MULT_KEYS, ...MOD_EFFECT_KEYS]) forme[k] = [...m.forme[k]];
  return { ...m, forme };
}
