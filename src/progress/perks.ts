// Traduction des compétences achetées en effets : modificateurs de simulation, capacités,
// déblocages, Roi, bonus d'or et réserves. Chaque effet de src/data/skills.ts est interprété ici.
import { ROOT_SKILL, SKILLS, type SkillEffect } from '../data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../data/units.ts';
import { type TeamMods, mutableMods } from '../sim/mods.ts';

export interface Perks {
  readonly mods: TeamMods;
  /** Capacité maximale par forme. */
  readonly capacite: readonly number[];
  /** Forme recrutable. */
  readonly debloque: readonly boolean[];
  /** Le Roi peut être couronné. */
  readonly roi: boolean;
  /** Bonus d'or des batailles (fraction). */
  readonly or: number;
  /** Bonus d'or sur les niveaux MAÎTRISÉS (fraction). */
  readonly orMaitrise: number;
  /** Or par unité lourde ou d'élite ennemie tuée. */
  readonly primes: number;
  /** Part de l'armée qui peut rester en réserve (0 = pas de réserve). */
  readonly reserves: number;
}

/** Effets d'un ensemble de compétences possédées (la racine est toujours acquise). */
export function perksOf(skills: Iterable<string>): Perks {
  const owned = new Set(skills);
  owned.add(ROOT_SKILL);
  const m = mutableMods();
  const capacite = UNITS.map((u) => u.capaciteDepart);
  const debloque = new Array<boolean>(KIND_COUNT).fill(false);
  debloque[kindIndex('cercle')] = true;
  const p = { roi: false, or: 0, orMaitrise: 0, primes: 0, reserves: 0 };
  // Ordre de SKILLS : déterministe, et les nœuds « II » écrasent les « I » (pavois).
  for (const s of SKILLS) {
    if (!owned.has(s.id)) continue;
    for (const e of s.effets) apply(e);
  }
  return { mods: m, capacite, debloque, ...p };

  function apply(e: SkillEffect): void {
    switch (e.type) {
      case 'aucun':
        return;
      case 'debloque':
        debloque[kindIndex(e.forme)] = true;
        return;
      case 'capacite':
        capacite[kindIndex(e.forme)]! += e.plus;
        return;
      case 'roi':
        p.roi = true;
        return;
      case 'stat':
        // Les bonus d'une même statistique se multiplient (Tir rapide I et II : x1,10 x1,15).
        m.forme[e.stat][kindIndex(e.forme)]! *= 1 + e.bonus;
        return;
      case 'or':
        p.or += e.bonus;
        return;
      case 'orMaitrise':
        p.orMaitrise += e.bonus;
        return;
      case 'primes':
        p.primes += e.or;
        return;
      case 'armesCombinees':
        m.armesCombinees += e.parType;
        return;
      case 'reserves':
        p.reserves = Math.max(p.reserves, e.fraction);
        return;
      case 'auraRoi':
        m.auraRoi *= e.mult;
        return;
      case 'armureRoi':
        m.armureRoi *= e.subit;
        return;
      case 'agrippement':
        m.forme.agrippement[kindIndex(e.forme)] = e.ralentit;
        return;
      case 'mitose':
        m.mitose = e.chance;
        return;
      case 'barils':
        m.barils = e.chance;
        return;
      case 'murBoucliers':
        m.forme.mur[kindIndex(e.forme)] = e.parVoisin;
        return;
      case 'epines':
        m.forme.epines[kindIndex(e.forme)] = e.renvoi;
        return;
      case 'pavois': {
        const k = kindIndex(e.forme);
        m.forme.pavois[k] = Math.max(m.forme.pavois[k]!, e.charges);
        return;
      }
      case 'bastion':
        m.forme.bastion[kindIndex(e.forme)] = e.reduction;
        return;
      case 'barbelees':
        m.forme.barbelees[kindIndex(e.forme)] = e.ralentit;
        return;
      case 'percantes':
        m.forme.percantes[kindIndex(e.forme)] = e.fraction;
        return;
      case 'brulure':
        m.forme.brulure[kindIndex(e.forme)] = e.dps;
        return;
      case 'bapteme':
        m.forme.bapteme[kindIndex(e.forme)] = e.cadence;
        return;
      case 'lance':
        m.forme.lance[kindIndex(e.forme)] = e.coups;
        return;
      case 'effroi':
        m.forme.effroi[kindIndex(e.forme)] = e.ralentit;
        return;
    }
  }
}
