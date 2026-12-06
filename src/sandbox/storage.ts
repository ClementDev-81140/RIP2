// Bac à sable : niveaux enregistrés (par nom) et brouillon du niveau en cours d'édition.
// Clés BACASABLE_STOCKAGE.cleNiveaux et .cleBrouillon seulement. Chaque niveau est relu et validé
// comme un fichier importé (un niveau abîmé est signalé, jamais chargé à moitié).
import { BACASABLE, BACASABLE_STOCKAGE } from '../data/bacasable.ts';
import { type SandboxLevel, parseSandbox, toFileObject } from './level.ts';
import type { SandboxStore } from './unlock.ts';

export interface SavedLevelInfo {
  readonly nom: string;
  /** Date d'enregistrement (ms depuis 1970). */
  readonly date: number;
  /** Niveau relu, ou null s'il est abîmé (`erreur` dit pourquoi). */
  readonly niveau: SandboxLevel | null;
  readonly erreur: string;
}

interface StoredEntry {
  readonly nom: string;
  readonly date: number;
  readonly niveau: unknown;
}

export class SandboxLevels {
  private readonly store: SandboxStore | null;

  constructor(store: SandboxStore | null) {
    this.store = store;
  }

  private read(): StoredEntry[] {
    try {
      const raw = this.store?.getItem(BACASABLE_STOCKAGE.cleNiveaux);
      if (!raw) return [];
      const o = JSON.parse(raw) as { version?: unknown; niveaux?: unknown };
      if (o.version !== 1 || !Array.isArray(o.niveaux)) return [];
      return o.niveaux.filter(
        (e): e is StoredEntry => typeof e === 'object' && e !== null && typeof (e as StoredEntry).nom === 'string' && typeof (e as StoredEntry).date === 'number',
      );
    } catch {
      return [];
    }
  }

  private write(list: readonly StoredEntry[]): boolean {
    try {
      this.store?.setItem(BACASABLE_STOCKAGE.cleNiveaux, JSON.stringify({ version: 1, niveaux: list }));
      return this.store !== null;
    } catch {
      return false;
    }
  }

  /** Niveaux enregistrés, du plus récent au plus ancien. */
  list(): SavedLevelInfo[] {
    return this.read()
      .map((e) => {
        try {
          return { nom: e.nom, date: e.date, niveau: parseSandbox(e.niveau), erreur: '' };
        } catch (err) {
          return { nom: e.nom, date: e.date, niveau: null, erreur: err instanceof Error ? err.message : String(err) };
        }
      })
      .sort((a, b) => b.date - a.date);
  }

  /** Enregistre (ou remplace) le niveau sous son nom. */
  save(l: SandboxLevel, now = Date.now()): { ok: true; remplace: boolean } | { ok: false; raison: string } {
    const nom = l.nom.trim();
    if (!nom) return { ok: false, raison: 'Donnez un nom au niveau' };
    const list = this.read();
    const remplace = list.some((e) => e.nom === nom);
    if (!remplace && list.length >= BACASABLE.niveauxMax) return { ok: false, raison: `${BACASABLE.niveauxMax} niveaux au plus : supprimez-en un d’abord` };
    const next = [...list.filter((e) => e.nom !== nom), { nom, date: now, niveau: toFileObject({ ...l, nom }) }];
    if (!this.write(next)) return { ok: false, raison: 'Stockage du navigateur plein ou indisponible : exportez le niveau dans un fichier' };
    return { ok: true, remplace };
  }

  remove(nom: string): void {
    this.write(this.read().filter((e) => e.nom !== nom));
  }

  /** Niveau en cours d'édition (null si absent ou abîmé). */
  loadDraft(): SandboxLevel | null {
    try {
      const raw = this.store?.getItem(BACASABLE_STOCKAGE.cleBrouillon);
      return raw ? parseSandbox(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  saveDraft(l: SandboxLevel): void {
    try {
      this.store?.setItem(BACASABLE_STOCKAGE.cleBrouillon, JSON.stringify(toFileObject(l)));
    } catch {
      // Stockage plein : le brouillon n'est simplement pas conservé.
    }
  }
}
