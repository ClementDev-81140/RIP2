// Formations enregistrées dans le navigateur (localStorage, disponible en HTTP simple).
// Les données sont versionnées et validées à la lecture : un contenu abîmé est ignoré, jamais fatal.
import { PREP } from '../data/prep.ts';
import { KIND_COUNT } from '../data/units.ts';
import { ORDRES_GROUPE } from '../data/combat.ts';
import type { Pattern, PatternGroup } from './formation.ts';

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

/** Ordres par groupe d'un motif, ou null s'ils sont absents ou abîmés (le motif reste lisible sans eux). */
function cleanGroups(o: Record<string, unknown>, units: number): { groupes: PatternGroup[]; groupeCases: number[] } | null {
  const g = o.groupes;
  const gc = o.groupeCases;
  if (!Array.isArray(g) || !Array.isArray(gc) || gc.length !== units || g.length > ORDRES_GROUPE.groupesMax) return null;
  const groupes: PatternGroup[] = [];
  for (const d of g as unknown[]) {
    if (typeof d !== 'object' || d === null) return null;
    const r = d as Record<string, unknown>;
    if ((r.ordre !== 'marche' && r.ordre !== 'tenir') || typeof r.attente !== 'number' || !Number.isFinite(r.attente)) return null;
    if (!Array.isArray(r.trajet) || r.trajet.length % 2 !== 0 || r.trajet.length > 2 * ORDRES_GROUPE.pointsMax) return null;
    if (!r.trajet.every((v: unknown) => typeof v === 'number' && Number.isFinite(v))) return null;
    // Flèche (depuis les retours de préparation) : facultative ; abîmée, elle est ignorée.
    const fl = r.fleche;
    const okArrow = Array.isArray(fl) && fl.length === 4 && fl.every((v: unknown) => typeof v === 'number' && Number.isFinite(v));
    groupes.push(
      okArrow
        ? { ordre: r.ordre, attente: r.attente, trajet: r.trajet as number[], fleche: fl as number[] }
        : { ordre: r.ordre, attente: r.attente, trajet: r.trajet as number[] },
    );
  }
  for (const v of gc as unknown[]) if (typeof v !== 'number' || !Number.isInteger(v) || v < -1 || v >= groupes.length) return null;
  return { groupes, groupeCases: gc as number[] };
}

/**
 * Lit un motif (formation enregistrée ou brouillon) ; null si absent ou invalide.
 * Les motifs d'avant les ordres par groupe (sans `groupes`) restent lisibles.
 */
export function parsePattern(text: string | null): Pattern | null {
  if (!text) return null;
  try {
    const p: unknown = JSON.parse(text);
    return validPattern(p) ? withGroups(p) : null;
  } catch {
    return null;
  }
}

/** Motif validé : garde ses ordres par groupe s'ils sont valides, sinon les retire. */
function withGroups(p: Pattern): Pattern {
  const base: Pattern = { cells: p.cells, width: p.width, height: p.height, king: p.king };
  const g = cleanGroups(p as unknown as Record<string, unknown>, p.cells.length / 3);
  return g ? { ...base, ...g } : base;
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
      return data.formations
        .filter(
          (f): f is SavedFormation =>
            typeof f === 'object' && f !== null && typeof f.nom === 'string' && typeof f.date === 'number' && validPattern(f.motif),
        )
        .map((f) => ({ ...f, motif: withGroups(f.motif) }));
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
