// Format des échanges entre le thread principal et le worker de simulation.
// Les instantanés sont des ArrayBuffer transférés (zéro copie) et recyclés en aller-retour :
// aucun SharedArrayBuffer, compatible avec un service en HTTP simple.

import { KIND_COUNT } from '../data/units.ts';

/** Nombre de flottants réservés à l'en-tête d'un instantané. */
export const HEADER_FLOATS = 32;
export const H_TICK = 0;
export const H_COUNT = 1;
/** Durée moyenne d'un tick (ms) depuis le dernier instantané. */
export const H_SIM_MS = 2;
export const H_TEAM0 = 3;
export const H_TEAM1 = 4;
export const H_MIN_X = 5;
export const H_MIN_Y = 6;
export const H_MAX_X = 7;
export const H_MAX_Y = 8;
/** Ticks abandonnés au total (simulation en retard sur le temps réel). */
export const H_DROPPED = 9;
/** Numéro de génération : change à chaque réinitialisation. */
export const H_GENERATION = 10;
/** Ticks exécutés depuis l'instantané précédent. */
export const H_STEPS = 11;
/** Temps écoulé côté worker depuis l'initialisation (s) : mesure du rythme réel des ticks. */
export const H_SIM_TIME = 12;
/** Nombre d'unités de chaque forme : H_KIND_COUNTS + k. Les instances sont rangées par forme. */
export const H_KIND_COUNTS = 16;

/** Flottants par unité : prevX, prevY, x, y, orientation (rad), équipe. */
export const INSTANCE_FLOATS = 6;
export const INSTANCE_BYTES = INSTANCE_FLOATS * 4;

export function snapshotFloats(capacity: number): number {
  return HEADER_FLOATS + capacity * INSTANCE_FLOATS;
}

if (H_KIND_COUNTS + KIND_COUNT > HEADER_FLOATS) throw new Error('En-tête trop petit');

/** Messages thread principal -> worker (hors ArrayBuffer rendus, envoyés seuls). */
export type ToWorker =
  | { readonly type: 'init'; readonly units: number; readonly seed: number }
  | { readonly type: 'pause'; readonly paused: boolean };

/** Nombre d'instantanés en circulation entre les deux threads. */
export const SNAPSHOT_POOL = 3;
