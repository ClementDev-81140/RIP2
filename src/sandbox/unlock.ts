// Bac à sable : déblocage des unités par rencontre (cahier §8). Une forme est débloquée dans l'éditeur
// dès qu'on l'a vue dans une bataille d'un autre mode (dans l'une ou l'autre armée, vagues et réserve
// comprises). Stocké sous BACASABLE_STOCKAGE.cleRencontres : ce module ne lit ni n'écrit aucune autre clé.
import { BACASABLE, BACASABLE_STOCKAGE } from '../data/bacasable.ts';
import { KIND_COUNT, UNITS, type ShapeId } from '../data/units.ts';
import type { BattleSetup } from '../sim/setup.ts';

/** Stockage clé-valeur (localStorage dans le navigateur, objet en mémoire dans les tests). */
export interface SandboxStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Formes débloquées (index = type) : formes de départ + formes rencontrées. */
export function loadEncounters(store: SandboxStore | null): boolean[] {
  const out = new Array<boolean>(KIND_COUNT).fill(false);
  for (const id of BACASABLE.formesDepart) out[UNITS.findIndex((u) => u.id === id)] = true;
  if (!store) return out;
  try {
    const raw = store.getItem(BACASABLE_STOCKAGE.cleRencontres);
    if (!raw) return out;
    const o = JSON.parse(raw) as { version?: unknown; formes?: unknown };
    if (o.version !== 1 || !Array.isArray(o.formes)) return out;
    for (const id of o.formes) {
      const k = UNITS.findIndex((u) => u.id === id);
      if (k >= 0) out[k] = true;
    }
  } catch {
    // Illisible : formes de départ seulement.
  }
  return out;
}

/** Formes présentes dans une bataille (armées de départ, réserves, vagues). */
export function setupShapes(s: BattleSetup): boolean[] {
  const out = new Array<boolean>(KIND_COUNT).fill(false);
  for (const a of s.armies) {
    for (let k = 0; k < KIND_COUNT; k++) if ((a.counts[k] ?? 0) > 0 || (a.reserve?.[k] ?? 0) > 0) out[k] = true;
  }
  for (const w of s.waves ?? []) for (let i = 0; i < w.placements.length; i += 3) out[w.placements[i]! | 0] = true;
  return out;
}

/**
 * Note les formes rencontrées (au lancement d'une bataille hors Bac à sable, ou armée de campagne
 * possédée). Renvoie les formes nouvellement débloquées (identifiants).
 */
export function recordEncounters(store: SandboxStore | null, seen: readonly boolean[]): ShapeId[] {
  const known = loadEncounters(store);
  const fresh: ShapeId[] = [];
  for (let k = 0; k < KIND_COUNT; k++) {
    if (seen[k] && !known[k]) {
      known[k] = true;
      fresh.push(UNITS[k]!.id);
    }
  }
  if (fresh.length === 0) return fresh;
  try {
    store?.setItem(BACASABLE_STOCKAGE.cleRencontres, JSON.stringify({ version: 1, formes: UNITS.filter((_, k) => known[k]).map((u) => u.id) }));
  } catch {
    // Stockage plein ou interdit : les rencontres ne sont simplement pas conservées.
  }
  return fresh;
}
