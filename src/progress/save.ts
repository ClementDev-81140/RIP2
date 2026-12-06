// Sauvegarde de la campagne : état pur (or, armée, compétences, niveaux), versionné,
// avec validation à l'import. Stockage : localStorage (clé versionnée) et fichier exporté.
import { CAMPAIGN, ECONOMIE } from '../data/campaign.ts';
import { ROOT_SKILL, SKILLS, skillById } from '../data/skills.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { perksOf } from './perks.ts';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'rip2.sauvegarde.v1';
/** Marqueur du fichier exporté. */
export const SAVE_GAME = 'RIP2';

export interface LevelRecord {
  /** Victoires et défaites sur ce niveau. */
  readonly victoires: number;
  readonly defaites: number;
  /** Notes obtenues au moins une fois (étoiles). */
  readonly decisive: boolean;
  readonly heroique: boolean;
  /** Meilleur temps de victoire (s), null sans victoire. */
  readonly meilleurTemps: number | null;
}

export interface SaveState {
  readonly version: number;
  readonly or: number;
  /** Unités possédées par forme (index = type). */
  readonly armee: readonly number[];
  /** Compétences achetées (racine comprise), dans l'ordre d'achat. */
  readonly competences: readonly string[];
  readonly niveaux: Readonly<Record<string, LevelRecord>>;
  /** Dernier niveau choisi. */
  readonly niveauCourant: string;
}

export const EMPTY_RECORD: LevelRecord = { victoires: 0, defaites: 0, decisive: false, heroique: false, meilleurTemps: null };

export function newSave(): SaveState {
  return {
    version: SAVE_VERSION,
    or: ECONOMIE.orDepart,
    armee: UNITS.map((u) => ECONOMIE.armeeDepart[u.id] ?? 0),
    competences: [ROOT_SKILL],
    niveaux: {},
    niveauCourant: CAMPAIGN[0]!.id,
  };
}

export function levelRecord(s: SaveState, id: string): LevelRecord {
  return s.niveaux[id] ?? EMPTY_RECORD;
}

/** Étoiles d'un niveau : victoire, DÉCISIVE, HÉROÏQUE (3 = MAÎTRISÉ). */
export function stars(r: LevelRecord): number {
  return (r.victoires > 0 ? 1 : 0) + (r.decisive ? 1 : 0) + (r.heroique ? 1 : 0);
}

export function isMastered(r: LevelRecord): boolean {
  return r.victoires > 0 && r.decisive && r.heroique;
}

/** Le niveau est jouable : le premier, ou le précédent a été gagné. */
export function isUnlocked(s: SaveState, id: string): boolean {
  const i = CAMPAIGN.findIndex((l) => l.id === id);
  if (i < 0) return false;
  if (i === 0) return true;
  return levelRecord(s, CAMPAIGN[i - 1]!.id).victoires > 0;
}

/** Texte du fichier exporté. */
export function exportSave(s: SaveState): string {
  return JSON.stringify({ jeu: SAVE_GAME, ...s }, null, 2);
}

export type ImportResult = { readonly ok: true; readonly save: SaveState } | { readonly ok: false; readonly erreur: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nat = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/**
 * Lit une sauvegarde (localStorage ou fichier importé). Les valeurs invalides sont corrigées
 * (nombres négatifs, compétences inconnues ou sans leur prérequis, niveaux inconnus).
 * Une version plus récente que celle du jeu est refusée plutôt que mal lue.
 */
export function parseSave(text: string | null): ImportResult {
  if (!text) return { ok: false, erreur: 'Fichier vide.' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde RIP2 (JSON illisible).' };
  }
  if (!isObj(raw)) return { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde RIP2.' };
  if (raw['jeu'] !== undefined && raw['jeu'] !== SAVE_GAME) return { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde RIP2.' };
  const version = raw['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, erreur: 'Sauvegarde sans numéro de version.' };
  }
  if (version > SAVE_VERSION) {
    return { ok: false, erreur: `Sauvegarde de version ${version}, plus récente que ce jeu (version ${SAVE_VERSION}).` };
  }
  // Version 1 : format actuel. (Les migrations des versions futures viendront ici.)
  const armeeRaw = Array.isArray(raw['armee']) ? raw['armee'] : [];
  const armee: number[] = [];
  for (let k = 0; k < KIND_COUNT; k++) armee.push(nat(armeeRaw[k]));
  // Compétences : connues, sans doublon, et seulement si le prérequis est acquis (ordre de l'arbre).
  const wanted = new Set(Array.isArray(raw['competences']) ? raw['competences'].filter((x): x is string => typeof x === 'string') : []);
  wanted.add(ROOT_SKILL);
  const competences: string[] = [];
  let added = true;
  const have = new Set<string>();
  while (added) {
    added = false;
    for (const sk of SKILLS) {
      if (have.has(sk.id) || !wanted.has(sk.id)) continue;
      if (sk.prerequis === null || have.has(sk.prerequis)) {
        have.add(sk.id);
        competences.push(sk.id);
        added = true;
      }
    }
  }
  // Armée : bornée par la capacité, et rien pour une forme non débloquée.
  const perks = perksOf(competences);
  for (let k = 0; k < KIND_COUNT; k++) armee[k] = perks.debloque[k] ? Math.min(armee[k]!, perks.capacite[k]!) : 0;
  const niveaux: Record<string, LevelRecord> = {};
  const nv = isObj(raw['niveaux']) ? raw['niveaux'] : {};
  for (const l of CAMPAIGN) {
    const r = nv[l.id];
    if (!isObj(r)) continue;
    const t = r['meilleurTemps'];
    niveaux[l.id] = {
      victoires: nat(r['victoires']),
      defaites: nat(r['defaites']),
      decisive: r['decisive'] === true,
      heroique: r['heroique'] === true,
      meilleurTemps: typeof t === 'number' && Number.isFinite(t) && t > 0 ? t : null,
    };
  }
  const cur = raw['niveauCourant'];
  return {
    ok: true,
    save: {
      version: SAVE_VERSION,
      or: nat(raw['or']),
      armee,
      competences,
      niveaux,
      niveauCourant: typeof cur === 'string' && CAMPAIGN.some((l) => l.id === cur) ? cur : CAMPAIGN[0]!.id,
    },
  };
}

/** Accès au stockage du navigateur (absent dans Node ou en navigation restreinte). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadSave(store: KeyValueStore | null): SaveState {
  if (!store) return newSave();
  try {
    const r = parseSave(store.getItem(SAVE_KEY));
    return r.ok ? r.save : newSave();
  } catch {
    return newSave();
  }
}

export function writeSave(store: KeyValueStore | null, s: SaveState): boolean {
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/** Le nœud est-il connu ? (garde-fou des appels de l'interface) */
export function knownSkill(id: string): boolean {
  return skillById(id) !== undefined;
}
