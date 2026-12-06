// Succès locaux (étape 8) : règles pures et stockage sous leur propre clé. Ce module ne lit ni
// n'écrit la sauvegarde de campagne : main.ts lui passe les faits d'une bataille déjà jouée.
import { SKILLS } from '../data/skills.ts';
import { type AchievementId, SUCCES, SUCCES_SEUILS, SUCCES_STOCKAGE } from '../data/succes.ts';
import type { GameMode } from '../data/modes.ts';

export interface AchievementStoreBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Faits d'une bataille terminée (tous modes). */
export interface BattleFacts {
  readonly jeu: GameMode;
  readonly victoire: boolean;
  /** Ennemis vaincus pendant la bataille. */
  readonly ennemisVaincus: number;
  /** Unités du joueur au départ et pertes (unités). */
  readonly departJoueur: number;
  readonly pertes: number;
  /** Unités engagées (deux armées, vagues et renforts compris). */
  readonly unites: number;
  /** Roi du joueur en vie à la fin (null : pas de Roi). */
  readonly roiVivant: boolean | null;
  /** Campagne : niveau joué et notes obtenues. */
  readonly niveau?: number;
  readonly decisive?: boolean;
  readonly heroique?: boolean;
  readonly maitrise?: boolean;
  /** Objectif « tenir jusqu'au bout ». */
  readonly survivre?: boolean;
  /** Commandement : ordres et pouvoirs donnés. */
  readonly commandes?: number;
}

/** État global connu après la bataille (progression des modes, campagne). */
export interface ProgressFacts {
  readonly etoiles?: number;
  readonly ameliorations?: number;
  readonly tactiqueResolus?: number;
  readonly rassemblementResolus?: number;
}

export interface AchievementState {
  /** Succès obtenus : identifiant → date (ISO). */
  readonly obtenus: Readonly<Partial<Record<AchievementId, string>>>;
  /** Compteurs cumulés. */
  readonly ennemis: number;
  readonly batailles: number;
}

const EMPTY: AchievementState = { obtenus: {}, ennemis: 0, batailles: 0 };
const IDS = new Set<string>(SUCCES.map((s) => s.id));

export function parseAchievements(raw: unknown): AchievementState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return EMPTY;
  const o = raw as Record<string, unknown>;
  if (o.version !== 1) return EMPTY;
  const obtenus: Partial<Record<AchievementId, string>> = {};
  if (typeof o.obtenus === 'object' && o.obtenus !== null && !Array.isArray(o.obtenus)) {
    for (const [k, v] of Object.entries(o.obtenus as Record<string, unknown>)) if (IDS.has(k) && typeof v === 'string') obtenus[k as AchievementId] = v;
  }
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { obtenus, ennemis: n(o.ennemis), batailles: n(o.batailles) };
}

/** Succès que méritent ces faits (qu'ils soient déjà obtenus ou non). */
export function earned(b: BattleFacts | null, p: ProgressFacts, cumul: { ennemis: number }): AchievementId[] {
  const out: AchievementId[] = [];
  const S = SUCCES_SEUILS;
  if (b) {
    const win = b.victoire;
    if (b.jeu === 'campagne' && win && b.niveau !== undefined) {
      out.push('premiere-victoire');
      if (b.decisive) out.push('decisive');
      if (b.heroique) out.push('heroique');
      if (b.maitrise) out.push('maitrise');
      if ((b.niveau ?? 0) >= 10) out.push('niveau-10');
      if ((b.niveau ?? 0) >= 25) out.push('niveau-25');
      if ((b.niveau ?? 0) >= 50) out.push('niveau-50');
    }
    if (win && b.roiVivant === true) out.push('roi-vivant');
    if (win && b.pertes === 0 && b.departJoueur > 0 && b.ennemisVaincus >= S.sansPerteEnnemisMin) out.push('sans-perte');
    if (win && b.survivre) out.push('tenir');
    if (win && b.unites >= S.grandeBatailleUnites) out.push('grande-bataille');
    if (win && b.jeu === 'commandement' && (b.commandes ?? 0) >= S.commandementOrdresMin) out.push('commandement');
  }
  if (cumul.ennemis >= 1000) out.push('ennemis-1000');
  if (cumul.ennemis >= 100_000) out.push('ennemis-100000');
  if ((p.etoiles ?? 0) >= 50) out.push('etoiles-50');
  if ((p.ameliorations ?? 0) >= SKILLS.length) out.push('arbre-complet');
  if ((p.tactiqueResolus ?? 0) >= 1) out.push('tactique-1');
  if ((p.tactiqueResolus ?? 0) >= 15) out.push('tactique-15');
  if ((p.rassemblementResolus ?? 0) >= 1) out.push('rassemblement-1');
  if ((p.rassemblementResolus ?? 0) >= 15) out.push('rassemblement-15');
  return out;
}

/** Progression d'un succès chiffré (valeur actuelle), pour l'écran des succès. */
export function progressOf(id: AchievementId, st: AchievementState, p: ProgressFacts): number | null {
  switch (id) {
    case 'ennemis-1000':
    case 'ennemis-100000':
      return st.ennemis;
    case 'etoiles-50':
      return p.etoiles ?? 0;
    case 'tactique-15':
      return p.tactiqueResolus ?? 0;
    case 'rassemblement-15':
      return p.rassemblementResolus ?? 0;
    default:
      return null;
  }
}

/** Succès enregistrés dans le navigateur (clé SUCCES_STOCKAGE.cle uniquement). */
export class Achievements {
  state: AchievementState;
  private readonly store: AchievementStoreBackend | null;

  constructor(store: AchievementStoreBackend | null) {
    this.store = store;
    this.state = EMPTY;
    try {
      const raw = store?.getItem(SUCCES_STOCKAGE.cle);
      if (raw) this.state = parseAchievements(JSON.parse(raw));
    } catch {
      this.state = EMPTY;
    }
  }

  has(id: AchievementId): boolean {
    return this.state.obtenus[id] !== undefined;
  }

  get count(): number {
    return Object.keys(this.state.obtenus).length;
  }

  /** Bataille terminée (null : simple mise à jour de la progression). Renvoie les succès nouveaux. */
  record(b: BattleFacts | null, p: ProgressFacts, now: Date = new Date()): AchievementId[] {
    const ennemis = this.state.ennemis + (b ? Math.max(0, Math.floor(b.ennemisVaincus)) : 0);
    const batailles = this.state.batailles + (b ? 1 : 0);
    return this.unlock(earned(b, p, { ennemis }), { ennemis, batailles }, now);
  }

  /** Succès d'événement (ex. niveau enregistré dans le Bac à sable). */
  grant(id: AchievementId, now: Date = new Date()): boolean {
    return this.unlock([id], {}, now).length > 0;
  }

  private unlock(ids: readonly AchievementId[], counters: Partial<Pick<AchievementState, 'ennemis' | 'batailles'>>, now: Date): AchievementId[] {
    const fresh = ids.filter((id, i) => !this.has(id) && ids.indexOf(id) === i);
    const changed = fresh.length > 0 || counters.ennemis !== undefined || counters.batailles !== undefined;
    if (!changed) return fresh;
    const obtenus = { ...this.state.obtenus };
    for (const id of fresh) obtenus[id] = now.toISOString();
    this.state = { ...this.state, ...counters, obtenus };
    try {
      this.store?.setItem(SUCCES_STOCKAGE.cle, JSON.stringify({ version: 1, ...this.state }));
    } catch {
      // Stockage indisponible : les succès valent pour cette visite.
    }
    return fresh;
  }
}
