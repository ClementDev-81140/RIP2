// Format des échanges entre le thread principal et le worker de simulation.
// Les instantanés sont des ArrayBuffer transférés (zéro copie) et recyclés en aller-retour :
// aucun SharedArrayBuffer, compatible avec un service en HTTP simple.
//
// Disposition d'un instantané (Float32Array) :
//   [en-tête HEADER_FLOATS] [unités : capacité × 6] [projectiles : capacité × 6] [événements : capacité × 6]

import { KIND_COUNT } from '../data/units.ts';
import type { BattleSetup } from './setup.ts';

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
export const H_PROJ_COUNT = 13;
export const H_EVENT_COUNT = 14;
/** PHASE_* de world.ts. */
export const H_PHASE = 15;
/** Nombre d'unités de chaque forme : H_KIND_COUNTS + k. Les instances sont rangées par forme. */
export const H_KIND_COUNTS = 16;
/** Début (en flottants) de la zone des projectiles et des événements. */
export const H_PROJ_OFFSET = 24;
export const H_EVENT_OFFSET = 25;
/** Temps de bataille (s). */
export const H_BATTLE_TIME = 26;
/** Valeur en or des survivants, puis valeur de départ, par équipe. */
export const H_VALUE0 = 27;
export const H_VALUE1 = 28;
export const H_START_VALUE0 = 29;
export const H_START_VALUE1 = 30;
/** Morts depuis le début. */
export const H_DEATHS = 31;

/** Unités : prevX, prevY, x, y, orientation (rad), drapeaux (équipe + 2 × Roi). */
export const INSTANCE_FLOATS = 6;
export const INSTANCE_BYTES = INSTANCE_FLOATS * 4;
/** Projectiles : prevX, prevY, x, y, hauteur, code (équipe + 2 × type). */
export const PROJ_FLOATS = 6;
export const PROJ_BYTES = PROJ_FLOATS * 4;

/** Capacités dérivées du nombre d'unités. */
export function projectileCapacity(units: number): number {
  return Math.max(256, Math.ceil(units * 0.6));
}
export const EVENT_CAPACITY = 4096;

export function snapshotFloats(units: number): number {
  return HEADER_FLOATS + units * INSTANCE_FLOATS + projectileCapacity(units) * PROJ_FLOATS + EVENT_CAPACITY * 6;
}

if (H_KIND_COUNTS + KIND_COUNT > H_PROJ_OFFSET) throw new Error('En-tête trop petit');

/** Messages thread principal -> worker (hors ArrayBuffer rendus, envoyés seuls). */
export type ToWorker =
  | { readonly type: 'init'; readonly setup: BattleSetup }
  | { readonly type: 'pause'; readonly paused: boolean }
  /** Vitesse de jeu (x1, x2, x4) : plus de ticks par seconde réelle, résultat identique. */
  | { readonly type: 'speed'; readonly speed: number };

/** Nombre d'instantanés en circulation entre les deux threads. */
export const SNAPSHOT_POOL = 3;
