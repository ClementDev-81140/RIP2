// Progrès des modes Tactique et Rassemblement : puzzles et défis réussis, meilleur temps.
// Stocké sous MODES_STOCKAGE.cleProgres, jamais dans la sauvegarde de campagne : ce module ne lit ni
// n'écrit aucune autre clé.
import { MODES_STOCKAGE } from '../data/modes.ts';

/** Stockage clé-valeur (localStorage dans le navigateur, objet en mémoire dans les tests). */
export interface ModesStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ModeRecord {
  /** Victoires. */
  readonly victoires: number;
  /** Meilleur temps de victoire (s), null si aucune. */
  readonly meilleurTemps: number | null;
}

export interface ModesProgress {
  readonly version: 1;
  /** Par identifiant de puzzle (t01…) ou de défi (r01…). */
  readonly fiches: Readonly<Record<string, ModeRecord>>;
}

export function emptyProgress(): ModesProgress {
  return { version: 1, fiches: {} };
}

/** Lit le progrès (vide si absent ou illisible). */
export function loadProgress(store: ModesStore | null): ModesProgress {
  if (!store) return emptyProgress();
  try {
    const raw = store.getItem(MODES_STOCKAGE.cleProgres);
    if (!raw) return emptyProgress();
    const o = JSON.parse(raw) as { version?: unknown; fiches?: unknown };
    if (o.version !== 1 || typeof o.fiches !== 'object' || o.fiches === null) return emptyProgress();
    const fiches: Record<string, ModeRecord> = {};
    for (const [id, v] of Object.entries(o.fiches as Record<string, unknown>)) {
      const r = v as { victoires?: unknown; meilleurTemps?: unknown };
      const n = typeof r.victoires === 'number' && Number.isFinite(r.victoires) ? Math.max(0, Math.floor(r.victoires)) : 0;
      const t = typeof r.meilleurTemps === 'number' && Number.isFinite(r.meilleurTemps) ? r.meilleurTemps : null;
      fiches[id] = { victoires: n, meilleurTemps: t };
    }
    return { version: 1, fiches };
  } catch {
    return emptyProgress();
  }
}

/** Enregistre une bataille gagnée (une défaite ne change rien) et renvoie le nouveau progrès. */
export function recordWin(p: ModesProgress, id: string, time: number): ModesProgress {
  const old = p.fiches[id];
  const best = old?.meilleurTemps ?? null;
  return {
    version: 1,
    fiches: { ...p.fiches, [id]: { victoires: (old?.victoires ?? 0) + 1, meilleurTemps: best === null ? time : Math.min(best, time) } },
  };
}

export function writeProgress(store: ModesStore | null, p: ModesProgress): void {
  try {
    store?.setItem(MODES_STOCKAGE.cleProgres, JSON.stringify(p));
  } catch {
    // Stockage plein ou interdit : le progrès des modes n'est simplement pas conservé.
  }
}

export function solved(p: ModesProgress, id: string): boolean {
  return (p.fiches[id]?.victoires ?? 0) > 0;
}
