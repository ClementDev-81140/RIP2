// Économie de la campagne : achats de compétences, recrutement, gains et notes des batailles.
// Fonctions pures sur SaveState (aucun accès au DOM ni au stockage).
import { CAMPAIGN, type CampaignLevel, ECONOMIE, levelLayout } from '../data/campaign.ts';
import { PREP, type Zone } from '../data/prep.ts';
import { skillById } from '../data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../data/units.ts';
import { footprint } from '../prep/formation.ts';
import { type Perks, perksOf } from './perks.ts';
import { EMPTY_RECORD, type LevelRecord, type SaveState, isMastered, isUnlocked, levelRecord } from './save.ts';

export function perksOfSave(s: SaveState): Perks {
  return perksOf(s.competences);
}

export function hasSkill(s: SaveState, id: string): boolean {
  return s.competences.includes(id);
}

export type SkillState = 'acquis' | 'achetable' | 'trop-cher' | 'verrouille';

export function skillState(s: SaveState, id: string): SkillState {
  const sk = skillById(id);
  if (!sk) return 'verrouille';
  if (hasSkill(s, id)) return 'acquis';
  if (sk.prerequis !== null && !hasSkill(s, sk.prerequis)) return 'verrouille';
  return s.or >= sk.cout ? 'achetable' : 'trop-cher';
}

export type Purchase = { readonly ok: true; readonly save: SaveState } | { readonly ok: false; readonly raison: string };

export function buySkill(s: SaveState, id: string): Purchase {
  const sk = skillById(id);
  if (!sk) return { ok: false, raison: 'Compétence inconnue.' };
  const st = skillState(s, id);
  if (st === 'acquis') return { ok: false, raison: `${sk.nom} est déjà acquise.` };
  if (st === 'verrouille') return { ok: false, raison: `Il faut d'abord ${skillById(sk.prerequis ?? '')?.nom ?? 'le nœud précédent'}.` };
  if (st === 'trop-cher') return { ok: false, raison: `Il manque ${sk.cout - s.or} or.` };
  return { ok: true, save: { ...s, or: s.or - sk.cout, competences: [...s.competences, id] } };
}

// ---------------------------------------------------------------- place sur le champ

/** Cases d'une zone de déploiement (grille de préparation, `PREP.case`). */
export function zoneCells(z: Zone): number {
  const c = PREP.case;
  return Math.floor((z.maxX - z.minX) / c + 1e-6) * Math.floor((z.maxY - z.minY) / c + 1e-6);
}

/** Cases occupées par une armée (unités par forme × emprise : 1, 4 ou 9 cases). */
export function armyCells(counts: ArrayLike<number>): number {
  let n = 0;
  for (let k = 0; k < KIND_COUNT; k++) n += (counts[k] ?? 0) * footprint(k) ** 2;
  return n;
}

/**
 * Place disponible : surface de la plus grande zone de déploiement parmi les niveaux débloqués
 * (lue dans les niveaux : les grandes batailles l'agrandissent). Toute l'armée possédée doit y tenir.
 */
export function placesDisponibles(s: SaveState): number {
  let best = zoneCells(PREP.zoneJoueur);
  for (const l of CAMPAIGN) if (isUnlocked(s, l.id)) best = Math.max(best, zoneCells(levelLayout(l).zoneJoueur));
  return best;
}

/** Nombre maximal d'unités de cette forme que l'on peut encore recruter (capacité, or et place). */
export function maxRecruit(s: SaveState, kind: number): number {
  const p = perksOfSave(s);
  if (!p.debloque[kind]) return 0;
  const room = Math.max(0, p.capacite[kind]! - (s.armee[kind] ?? 0));
  const place = Math.floor(Math.max(0, placesDisponibles(s) - armyCells(s.armee)) / footprint(kind) ** 2);
  return Math.max(0, Math.min(room, place, Math.floor(s.or / UNITS[kind]!.or)));
}

/** Ce qui limite le recrutement d'une forme débloquée (null : rien, on peut en recruter une). */
export function recruitLimit(s: SaveState, kind: number): 'capacite' | 'place' | 'or' | null {
  const p = perksOfSave(s);
  if ((s.armee[kind] ?? 0) >= p.capacite[kind]!) return 'capacite';
  if (armyCells(s.armee) + footprint(kind) ** 2 > placesDisponibles(s)) return 'place';
  if (s.or < UNITS[kind]!.or) return 'or';
  return null;
}

export const RAISON_PLACE = 'Plus de place sur le champ';

/** Ordre de retrait de l'excédent : le moins d'or par case d'abord (on garde la valeur). */
const RETRAIT: readonly number[] = ['cercle', 'carre', 'triangle', 'losange', 'hexagone', 'pentagone', 'cerfVolant', 'chevron'].map((id) =>
  kindIndex(id as Parameters<typeof kindIndex>[0]),
);

/**
 * Sauvegarde au-dessus de la limite de place (ancienne version) : retire l'excédent (le moins
 * d'or par case d'abord) et le rembourse au prix d'achat. `retires` = unités retirées par forme.
 */
export function enforcePlaceLimit(s: SaveState): { save: SaveState; retires: number[]; rembourse: number } {
  const retires = new Array<number>(KIND_COUNT).fill(0);
  let over = armyCells(s.armee) - placesDisponibles(s);
  if (over <= 0) return { save: s, retires, rembourse: 0 };
  const armee = [...s.armee];
  let rembourse = 0;
  for (const k of RETRAIT) {
    if (over <= 0) break;
    const fp2 = footprint(k) ** 2;
    const n = Math.min(armee[k] ?? 0, Math.ceil(over / fp2));
    if (n <= 0) continue;
    armee[k] = (armee[k] ?? 0) - n;
    retires[k] = n;
    rembourse += n * UNITS[k]!.or;
    over -= n * fp2;
  }
  return { save: { ...s, armee, or: s.or + rembourse }, retires, rembourse };
}

export function recruit(s: SaveState, kind: number, n: number): Purchase {
  const u = UNITS[kind];
  if (!u || !Number.isInteger(n) || n <= 0) return { ok: false, raison: 'Recrutement invalide.' };
  const p = perksOfSave(s);
  if (!p.debloque[kind]) return { ok: false, raison: `${u.nom} : à débloquer dans les Améliorations.` };
  if ((s.armee[kind] ?? 0) + n > p.capacite[kind]!) return { ok: false, raison: `Capacité atteinte (${p.capacite[kind]} ${u.nom}).` };
  if (armyCells(s.armee) + n * footprint(kind) ** 2 > placesDisponibles(s)) return { ok: false, raison: `${RAISON_PLACE}.` };
  const cost = n * u.or;
  if (cost > s.or) return { ok: false, raison: `Il manque ${cost - s.or} or.` };
  const armee = [...s.armee];
  armee[kind] = (armee[kind] ?? 0) + n;
  return { ok: true, save: { ...s, or: s.or - cost, armee } };
}

/** Valeur en or d'une armée (unités par forme). */
export function armyGold(counts: readonly number[]): number {
  let v = 0;
  for (let k = 0; k < KIND_COUNT; k++) v += (counts[k] ?? 0) * UNITS[k]!.or;
  return v;
}

/** Ce que la simulation rapporte d'une bataille de campagne. */
export interface BattleOutcome {
  readonly victoire: boolean;
  readonly temps: number;
  /** Valeur en or de l'armée du joueur au départ (réserve déployée comprise) et des survivants. */
  readonly valeurDepart: number;
  readonly valeurFin: number;
  /** Valeur en or de l'armée ennemie au départ. */
  readonly valeurEnnemie: number;
  /** Ennemis tués (unités d'origine) par forme. */
  readonly pertesEnnemies: readonly number[];
}

export interface BattleNotes {
  readonly decisive: boolean;
  readonly heroique: boolean;
  /** Les deux dans la même bataille. */
  readonly maitrise: boolean;
}

/**
 * Notes d'une victoire. DÉCISIVE : au moins `seuilDecisive` de la valeur de son armée en vie.
 * HÉROÏQUE : armée placée valant au plus `plafond` or (plafond HÉROÏQUE du niveau).
 */
export function notesOf(o: BattleOutcome, plafond: number): BattleNotes {
  if (!o.victoire) return { decisive: false, heroique: false, maitrise: false };
  const decisive = o.valeurDepart > 0 && o.valeurFin >= ECONOMIE.seuilDecisive * o.valeurDepart;
  const heroique = o.valeurDepart > 0 && o.valeurDepart <= plafond;
  return { decisive, heroique, maitrise: decisive && heroique };
}

export interface Reward {
  readonly notes: BattleNotes;
  /** Première fois que ce niveau est gagné. */
  readonly premiereVictoire: boolean;
  /** Valeur des ennemis tués, et part reçue. */
  readonly valeurTuee: number;
  readonly part: number;
  readonly base: number;
  readonly prime: number;
  /** Multiplicateur des notes (1 ; 1,5 ; 2). */
  readonly multNotes: number;
  /** Multiplicateur des compétences d'or (Trésor, Maîtrise). */
  readonly multCompetences: number;
  /** Primes des unités lourdes et d'élite tuées. */
  readonly primes: number;
  readonly total: number;
  /** Niveau MAÎTRISÉ (3 étoiles) après cette bataille. */
  readonly niveauMaitrise: boolean;
}

/**
 * Parts d'or d'un niveau (cahier §6) : `premiere` tant qu'il n'a jamais été gagné, `rejoue` ensuite.
 * Niveau sans `partOr` : les parts d'`ECONOMIE` ; sinon la part rejouée garde le même rapport.
 */
export function levelGoldShares(level: CampaignLevel): { readonly premiere: number; readonly rejoue: number } {
  const premiere = level.partOr;
  if (premiere === undefined) return { premiere: ECONOMIE.partPremiere, rejoue: ECONOMIE.partRejoue };
  return { premiere, rejoue: (ECONOMIE.partRejoue * premiere) / ECONOMIE.partPremiere };
}

/**
 * Or gagné (cahier §6) :
 * (part × valeur tuée + prime de 1re victoire) × notes × compétences + primes des lourds.
 * Part : `levelGoldShares(level).premiere` tant que le niveau n'a jamais été gagné (victoire ou défaite),
 * `.rejoue` ensuite.
 */
export function battleReward(record: LevelRecord, level: CampaignLevel, o: BattleOutcome, perks: Perks): Reward {
  const notes = notesOf(o, level.plafondHeroique);
  const wonBefore = record.victoires > 0;
  const premiereVictoire = o.victoire && !wonBefore;
  let valeurTuee = 0;
  let lourds = 0;
  for (let k = 0; k < KIND_COUNT; k++) {
    const n = o.pertesEnnemies[k] ?? 0;
    valeurTuee += n * UNITS[k]!.or;
    if (UNITS[k]!.categorie !== 'base') lourds += n;
  }
  const shares = levelGoldShares(level);
  const part = wonBefore ? shares.rejoue : shares.premiere;
  const base = valeurTuee * part;
  const prime = premiereVictoire ? level.prime : 0;
  const multNotes = 1 + (notes.decisive ? ECONOMIE.bonusDecisive : 0) + (notes.maitrise ? ECONOMIE.bonusMaitrise : 0);
  const after = recordAfter(record, o, notes);
  const niveauMaitrise = isMastered(after);
  const multCompetences = 1 + perks.or + (niveauMaitrise ? perks.orMaitrise : 0);
  const primes = perks.primes * lourds;
  const total = Math.round((base + prime) * multNotes * multCompetences + primes);
  return { notes, premiereVictoire, valeurTuee, part, base, prime, multNotes, multCompetences, primes, total, niveauMaitrise };
}

function recordAfter(r: LevelRecord, o: BattleOutcome, n: BattleNotes): LevelRecord {
  return {
    victoires: r.victoires + (o.victoire ? 1 : 0),
    defaites: r.defaites + (o.victoire ? 0 : 1),
    decisive: r.decisive || n.decisive,
    heroique: r.heroique || n.heroique,
    meilleurTemps: o.victoire ? Math.min(r.meilleurTemps ?? Infinity, o.temps) : r.meilleurTemps,
  };
}

/** Applique une bataille à la sauvegarde : or gagné et fiche du niveau. Aucune perte de troupes. */
export function applyBattle(s: SaveState, level: CampaignLevel, o: BattleOutcome): { save: SaveState; reward: Reward } {
  const record = levelRecord(s, level.id);
  const reward = battleReward(record, level, o, perksOfSave(s));
  const niveaux = { ...s.niveaux, [level.id]: recordAfter(record ?? EMPTY_RECORD, o, reward.notes) };
  return { save: { ...s, or: s.or + reward.total, niveaux, niveauCourant: level.id }, reward };
}

/**
 * Réserve (compétence Réserves) : unités possédées mais non placées, au plus `fraction` de
 * l'armée possédée (en nombre d'unités), prises forme par forme dans l'ordre de la palette.
 */
export function reserveCounts(owned: ArrayLike<number>, placed: ArrayLike<number>, fraction: number): number[] {
  const out = new Array<number>(KIND_COUNT).fill(0);
  if (fraction <= 0) return out;
  let total = 0;
  for (let k = 0; k < KIND_COUNT; k++) total += owned[k] ?? 0;
  let room = Math.floor(total * fraction);
  for (let k = 0; k < KIND_COUNT && room > 0; k++) {
    const free = Math.max(0, (owned[k] ?? 0) - (placed[k] ?? 0));
    const n = Math.min(free, room);
    out[k] = n;
    room -= n;
  }
  return out;
}
