// Formations enregistrées dans le navigateur (localStorage, disponible en HTTP simple).
// Les données sont versionnées et validées à la lecture : un contenu abîmé est ignoré, jamais fatal.
import { PREP } from '../data/prep.ts';
import { KIND_COUNT } from '../data/units.ts';
import type { Pattern } from './formation.ts';

/** Sous-ensemble de l'API Storage (remplaçable dans les tests). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SavedFormation {
  readonly nom: string;
  /** Date d'enregistrement (ms depuis 1970). */
  readonly date: number;
  readonly motif: Pattern;
}

interface FileV1 {
  readonly version: 1;
  readonly formations: readonly SavedFormation[];
}

function validPattern(p: unknown): p is Pattern {
  if (typeof p !== 'object' || p === null) return false;
  const o = p as Record<string, unknown>;
  if (!Array.isArray(o.cells) || o.cells.length % 3 !== 0) return false;
  if (typeof o.width !== 'number' || typeof o.height !== 'number' || typeof o.king !== 'number') return false;
  for (let i = 0; i < o.cells.length; i++) {
    const v: unknown = o.cells[i];
    if (typeof v !== 'number' || !Number.isInteger(v)) return false;
    if (i % 3 === 0 && (v < 0 || v >= KIND_COUNT)) return false;
  }
  return true;
}

/** Lit un motif (formation enregistrée ou brouillon) ; null si absent ou invalide. */
export function parsePattern(text: string | null): Pattern | null {
  if (!text) return null;
  try {
    const p: unknown = JSON.parse(text);
    return validPattern(p) ? p : null;
  } catch {
    return null;
  }
}

export class FormationStore {
  private readonly kv: KeyValueStore | null;
  private readonly key: string;

  constructor(kv: KeyValueStore | null, key: string = PREP.cleFormations) {
    this.kv = kv;
    this.key = key;
  }

  list(): SavedFormation[] {
    if (!this.kv) return [];
    let raw: string | null = null;
    try {
      raw = this.kv.getItem(this.key);
    } catch {
      return [];
    }
    if (!raw) return [];
    try {
      const data = JSON.parse(raw) as Partial<FileV1>;
      if (data.version !== 1 || !Array.isArray(data.formations)) return [];
      return data.formations.filter(
        (f): f is SavedFormation =>
          typeof f === 'object' && f !== null && typeof f.nom === 'string' && typeof f.date === 'number' && validPattern(f.motif),
      );
    } catch {
      return [];
    }
  }

  private write(list: readonly SavedFormation[]): boolean {
    if (!this.kv) return false;
    const file: FileV1 = { version: 1, formations: list };
    try {
      this.kv.setItem(this.key, JSON.stringify(file));
      return true;
    } catch {
      return false; // stockage plein ou interdit (navigation privée)
    }
  }

  /** Enregistre (ou remplace, à nom égal) une formation. Renvoie faux si le stockage a échoué. */
  save(nom: string, motif: Pattern, date: number): boolean {
    const name = nom.trim().slice(0, 40) || 'Formation';
    const list = this.list().filter((f) => f.nom !== name);
    list.unshift({ nom: name, date, motif });
    return this.write(list.slice(0, PREP.formationsMax));
  }

  remove(nom: string): boolean {
    return this.write(this.list().filter((f) => f.nom !== nom));
  }
}

/** Accès sûr au localStorage (absent ou interdit -> null). */
export function browserStore(): KeyValueStore | null {
  try {
    const s = globalThis.localStorage;
    const probe = '__rip2__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
