// Arbre des améliorations : structure (62 nœuds), puis un test par nœud qui vérifie que son effet
// existe vraiment (économie, recrutement, Roi, ou simulation : on joue la même bataille avec et
// sans le nœud, ses prérequis acquis dans les deux cas).
import { describe, expect, it } from 'vitest';
import type { DuelArmy } from '../src/data/battle.ts';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { ORDER_MARCHE, ORDER_TENIR } from '../src/data/combat.ts';
import { EFFETS, ROOT_SKILL, SKILLS, type SkillDef, skillById, skillChildren } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { campaignSetup } from '../src/progress/battle.ts';
import { autoFormation } from '../src/progress/autoformation.ts';
import { type BattleOutcome, battleReward, maxRecruit, recruit, reserveCounts } from '../src/progress/economy.ts';
import { type Perks, perksOf } from '../src/progress/perks.ts';
import { EMPTY_RECORD, newSave, type SaveState } from '../src/progress/save.ts';
import { enemyFormation } from '../src/prep/battle.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { neutralMods } from '../src/sim/mods.ts';
import { type BattleSetup, armyFromPlacements, duelSetup } from '../src/sim/setup.ts';

const k = (id: ShapeId): number => kindIndex(id);

/** Le nœud et tous ses ancêtres jusqu'à la racine. */
function path(id: string): string[] {
  const out: string[] = [];
  let s = skillById(id);
  while (s) {
    out.push(s.id);
    s = s.prerequis ? skillById(s.prerequis) : undefined;
  }
  return out;
}

/** Effets avec et sans le nœud (ses prérequis acquis dans les deux cas). */
function withWithout(id: string): [Perks, Perks] {
  const p = path(id);
  return [perksOf(p), perksOf(p.filter((x) => x !== id))];
}

const A = (units: Partial<Record<ShapeId, number>>, roi = false, ordre: 'marche' | 'tenir' = 'marche'): DuelArmy => ({ units, ordre, roi });

interface Measure {
  /** Part des PV de départ restants, joueur (magenta) puis ennemi. */
  own: number;
  enemy: number;
  /** Ticks × unités ennemies ralenties, en feu ; ticks × Losanges en frénésie ; unités nées (mitose). */
  slowed: number;
  burning: number;
  frenzy: number;
  spawned: number;
  engine: SimEngine;
}

function run(setup: BattleSetup, seconds: number): Measure {
  const e = SimEngine.fromSetup(setup);
  const w = e.world;
  const hp0 = [0, 0];
  for (let i = 0; i < w.count; i++) hp0[w.team[i]!]! += w.hp[i]!;
  const m = { slowed: 0, burning: 0, frenzy: 0, spawned: 0 };
  for (let t = 0; t < seconds * 30 && w.phase === 0; t++) {
    e.step();
    for (let i = 0; i < w.count; i++) {
      if (w.team[i] === 1 && w.slowT[i]! > 0) m.slowed++;
      if (w.team[i] === 1 && w.burnT[i]! > 0) m.burning++;
      if (w.team[i] === 0 && w.frenzyT[i]! > 0) m.frenzy++;
    }
  }
  const hp = [0, 0];
  for (let i = 0; i < w.count; i++) {
    hp[w.team[i]!]! += w.hp[i]!;
    if (w.spawned[i]) m.spawned++;
  }
  return { own: hp[0]! / hp0[0]!, enemy: hp[1]! / hp0[1]!, ...m, engine: e };
}

/** Même duel, avec puis sans le nœud pour l'armée magenta. */
function duel(id: string, a: DuelArmy, b: DuelArmy, seconds: number, seed = 7): [Measure, Measure] {
  const [on, off] = withWithout(id);
  const base = duelSetup(a, b, seed);
  return [run({ ...base, mods: [on.mods, null] }, seconds), run({ ...base, mods: [off.mods, null] }, seconds)];
}

/** Bataille sur placements précis : triplets (forme, x, y) par armée. */
function placed(id: string, magenta: number[], cyan: number[], orders: [number, number], seconds: number, magentaKing = -1): [Measure, Measure] {
  const [on, off] = withWithout(id);
  const base: BattleSetup = {
    seed: 3,
    maxTime: 0,
    field: { minX: -70, minY: -40, maxX: 70, maxY: 40 },
    armies: [armyFromPlacements(magenta, orders[0], magentaKing), armyFromPlacements(cyan, orders[1], -1)],
  };
  return [run({ ...base, mods: [on.mods, null] }, seconds), run({ ...base, mods: [off.mods, null] }, seconds)];
}

function outcome(over: Partial<BattleOutcome> = {}): BattleOutcome {
  return {
    victoire: true,
    temps: 30,
    valeurDepart: 100,
    valeurFin: 80,
    valeurEnnemie: 200,
    pertesEnnemies: [50, 0, 0, 0, 0, 2, 0, 0],
    ...over,
  };
}

/** Sauvegarde avec ces améliorations et toute la campagne gagnée (la plus grande zone : la place ne limite pas). */
function saveWith(skills: string[], or = 1_000_000): SaveState {
  const niveaux = Object.fromEntries(CAMPAIGN.map((l) => [l.id, { ...EMPTY_RECORD, victoires: 1 }]));
  return { ...newSave(), or, competences: skills, niveaux };
}

// ---------------------------------------------------------------------------------------------

describe('Arbre des améliorations : structure', () => {
  it('compte 62 nœuds, racine comprise, répartis comme le cahier §7', () => {
    expect(SKILLS.length).toBe(62);
    const count = (b: SkillDef['branche']): number => SKILLS.filter((s) => s.branche === b).length;
    expect(count('racine')).toBe(1);
    expect(count('economie')).toBe(5);
    expect(count('cercle')).toBe(11);
    expect(count('carre')).toBe(16);
    expect(count('triangle')).toBe(16);
    expect(count('losange')).toBe(13);
    expect(SKILLS.find((s) => s.prerequis === null)?.id).toBe(ROOT_SKILL);
  });

  it('forme un arbre : identifiants uniques, prérequis connus, tout nœud relié à la racine', () => {
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    for (const s of SKILLS) {
      if (s.prerequis !== null) expect(skillById(s.prerequis), s.id).toBeDefined();
      expect(path(s.id).at(-1), s.id).toBe(ROOT_SKILL);
      expect(s.cout, s.id).toBeGreaterThanOrEqual(0);
      expect(s.nom.length, s.id).toBeGreaterThan(0);
      expect(s.effet.length, s.id).toBeGreaterThan(0);
    }
    expect(skillChildren(ROOT_SKILL).length).toBeGreaterThanOrEqual(5);
  });

  it('chaque nœud (hors racine) change réellement les effets calculés', () => {
    for (const s of SKILLS) {
      if (s.id === ROOT_SKILL) continue;
      const [on, off] = withWithout(s.id);
      expect(JSON.stringify(on), s.id).not.toBe(JSON.stringify(off));
    }
  });

  it('sans aucune compétence, tous les facteurs sont exactement neutres', () => {
    const p = perksOf([]);
    expect(p.mods).toEqual(neutralMods());
    expect(p.roi).toBe(false);
    expect(p.or + p.orMaitrise + p.primes + p.reserves).toBe(0);
    expect(p.capacite).toEqual(UNITS.map((u) => u.capaciteDepart));
    expect(p.debloque.filter(Boolean).length).toBe(1);
  });
});

// ---------------------------------------------------------------------------------------------

describe('Améliorations : déblocages et effectifs', () => {
  const unlocks = SKILLS.filter((s) => s.effets.some((e) => e.type === 'debloque'));
  it('7 nœuds débloquent les 7 formes recrutables', () => expect(unlocks.length).toBe(7));
  for (const s of unlocks) {
    it(`${s.id} : débloque le recrutement de sa forme`, () => {
      const e = s.effets.find((x) => x.type === 'debloque')!;
      const kind = k((e as { forme: ShapeId }).forme);
      const before = saveWith(path(s.id).filter((x) => x !== s.id));
      expect(recruit(before, kind, 1).ok).toBe(false);
      expect(maxRecruit(before, kind)).toBe(0);
      const after = saveWith(path(s.id));
      const r = recruit(after, kind, 1);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.save.armee[kind]).toBe(1);
    });
  }

  const caps = SKILLS.filter((s) => s.effets.some((e) => e.type === 'capacite'));
  it('18 nœuds augmentent les effectifs', () => expect(caps.length).toBe(18));
  for (const s of caps) {
    it(`${s.id} : capacité augmentée, recrutement possible jusqu'à la nouvelle limite`, () => {
      const e = s.effets.find((x) => x.type === 'capacite') as { forme: ShapeId; plus: number };
      const kind = k(e.forme);
      const [on, off] = withWithout(s.id);
      expect(on.capacite[kind]).toBe(off.capacite[kind]! + e.plus);
      const sv = saveWith(path(s.id));
      expect(maxRecruit(sv, kind)).toBe(on.capacite[kind]! - (sv.armee[kind] ?? 0));
      expect(recruit(sv, kind, on.capacite[kind]! - (sv.armee[kind] ?? 0)).ok).toBe(true);
      const before = saveWith(path(s.id).filter((x) => x !== s.id));
      expect(recruit(before, kind, on.capacite[kind]! - (before.armee[kind] ?? 0)).ok).toBe(false);
    });
  }
});

// ---------------------------------------------------------------------------------------------

describe('Améliorations : économie', () => {
  const level = CAMPAIGN[4]!;
  it('e_chest (Trésor de guerre) : +10 % d’or par bataille', () => {
    const [on, off] = withWithout('e_chest');
    const a = battleReward(EMPTY_RECORD, level, outcome(), on);
    const b = battleReward(EMPTY_RECORD, level, outcome(), off);
    expect(a.multCompetences).toBeCloseTo(1 + EFFETS.tresor, 9);
    expect(a.total).toBe(Math.round((b.base + b.prime) * b.multNotes * (1 + EFFETS.tresor) + b.primes));
    expect(a.total).toBeGreaterThan(b.total);
  });

  it('e_mastery (Maîtrise) : or en plus, seulement sur un niveau MAÎTRISÉ', () => {
    const [on, off] = withWithout('e_mastery');
    const mastered = { ...EMPTY_RECORD, victoires: 1, decisive: true, heroique: true };
    const a = battleReward(mastered, level, outcome(), on);
    const b = battleReward(mastered, level, outcome(), off);
    expect(a.niveauMaitrise).toBe(true);
    expect(a.multCompetences - b.multCompetences).toBeCloseTo(EFFETS.maitrise, 9);
    const fresh = battleReward(EMPTY_RECORD, level, outcome({ valeurFin: 10 }), on);
    const fresh0 = battleReward(EMPTY_RECORD, level, outcome({ valeurFin: 10 }), off);
    expect(fresh.multCompetences).toBeCloseTo(fresh0.multCompetences, 9);
  });

  it('e_bounties (Primes) : or fixe par unité lourde ou d’élite tuée', () => {
    const [on, off] = withWithout('e_bounties');
    const a = battleReward(EMPTY_RECORD, level, outcome(), on);
    const b = battleReward(EMPTY_RECORD, level, outcome(), off);
    expect(a.primes).toBe(EFFETS.primes * 2); // 2 Hexagones tués, les 50 Cercles ne comptent pas
    expect(b.primes).toBe(0);
  });

  it('a_arms (Armes combinées) : cadence + 5 % par type présent, et plus de dégâts infligés', () => {
    const army = A({ cercle: 40, carre: 20, triangle: 20 });
    const [on, off] = duel('a_arms', army, army, 15);
    const w = on.engine.world;
    const w0 = off.engine.world;
    expect(w.tInterval[k('cercle')]).toBeCloseTo(w0.tInterval[k('cercle')]! / (1 + 3 * EFFETS.armesCombinees), 5);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('a_reserves (Réserves) : une part de l’armée reste en réserve, déployable dans les premières secondes', () => {
    const [on, off] = withWithout('a_reserves');
    expect(off.reserves).toBe(0);
    expect(on.reserves).toBe(EFFETS.reserves.fraction);
    const owned = [100, 40, 0, 0, 0, 0, 0, 0];
    expect(reserveCounts(owned, [60, 40, 0, 0, 0, 0, 0, 0], on.reserves)).toEqual([35, 0, 0, 0, 0, 0, 0, 0]);
    expect(reserveCounts(owned, [60, 40, 0, 0, 0, 0, 0, 0], off.reserves)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    // Simulation : la réserve est posée au clic, une seule fois, et plus après la fenêtre.
    const lvl = CAMPAIGN[1]!;
    const player = autoFormation([20, 0, 0, 0, 0, 0, 0, 0], 'rangs', false);
    const setup = campaignSetup(player, enemyFormation(lvl), lvl, 'marche', on, [10, 0, 0, 0, 0, 0, 0, 0]);
    const e = SimEngine.fromSetup(setup);
    const n0 = e.world.count;
    expect(e.reserveLeft(0)).toBe(10);
    expect(e.deployReserve(0, -20, 0)).toBe(10);
    expect(e.world.count).toBe(n0 + 10);
    expect(e.deployReserve(0, -20, 0)).toBe(0);
    const late = SimEngine.fromSetup(setup);
    for (let t = 0; t < (EFFETS.reserves.duree + 1) * 30 && late.world.phase === 0; t++) late.step();
    expect(late.deployReserve(0, -20, 0)).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------

describe('Améliorations : Cercle et Roi', () => {
  it('c_general (Le Roi) : le Roi ne peut être couronné qu’après l’achat', () => {
    const [on, off] = withWithout('c_general');
    expect(on.roi).toBe(true);
    expect(off.roi).toBe(false);
    const lvl = CAMPAIGN[0]!;
    const player = autoFormation([20, 0, 0, 0, 0, 0, 0, 0], 'rangs', true);
    expect(player.king).toBeGreaterThanOrEqual(0);
    const withKing = SimEngine.fromSetup(campaignSetup(player, enemyFormation(lvl), lvl, 'marche', on));
    const noKing = SimEngine.fromSetup(campaignSetup(player, enemyFormation(lvl), lvl, 'marche', off));
    expect(withKing.world.kingIndex[0]).toBeGreaterThanOrEqual(0);
    expect(noKing.world.kingIndex[0]).toBe(-1);
  });

  it('c_voice (Voix de commandement) : l’aura du Roi porte deux fois plus loin', () => {
    const d = 1.5 * 8; // entre le rayon de base (8) et le rayon doublé
    const magenta = [k('cercle'), -20, 0, k('cercle'), -20, d];
    const cyan = [k('cercle'), -6, d]; // assez proche pour être ciblé : l'aura n'agit qu'au combat
    const [on, off] = placed('c_voice', magenta, cyan, [ORDER_MARCHE, ORDER_TENIR], 1.5, 0);
    expect(on.engine.world.auraMult[0]).toBe(2);
    // Le Cercle à 12 du Roi avance plus vite avec la voix (bonus de vitesse au combat).
    const xOn = on.engine.world.posX[1]!;
    const xOff = off.engine.world.posX[1]!;
    expect(xOn).toBeGreaterThan(xOff + 0.1);
  });

  it('c_kingsarmor (Armure royale) : le Roi subit 90 % de dégâts en moins', () => {
    const magenta = [k('cercle'), 0, 0];
    const cyan = [k('cercle'), 1.2, 0, k('cercle'), 0, 1.2, k('cercle'), -1.2, 0];
    const [on, off] = placed('c_kingsarmor', magenta, cyan, [ORDER_TENIR, ORDER_TENIR], 3, 0);
    expect(on.engine.world.kingArmor[0]).toBeCloseTo(EFFETS.armureRoi, 6);
    expect(on.own).toBeGreaterThan(off.own);
    expect(1 - on.own).toBeLessThan((1 - off.own) * 0.2);
  });

  it('c_blades (Lames vives I) : Cercles +10 % d’attaque', () => {
    const [on, off] = duel('c_blades', A({ cercle: 60 }), A({ cercle: 60 }), 20);
    expect(on.engine.world.tDamage[k('cercle')]).toBeCloseTo(UNITS[k('cercle')]!.degats * (1 + EFFETS.lames), 5);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('c_blades2 (Lames vives II) : Cercles +50 % de cadence', () => {
    const [on, off] = duel('c_blades2', A({ cercle: 60 }), A({ cercle: 60 }), 10);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('c_latch (Agrippement) : les lourds touchés par un Cercle sont ralentis', () => {
    const [on, off] = duel('c_latch', A({ cercle: 80 }), A({ hexagone: 2 }), 20);
    expect(off.slowed).toBe(0);
    expect(on.slowed).toBeGreaterThan(0);
  });

  it('c_mitosis (Mitose) : des Cercles tombés se divisent', () => {
    const [on, off] = duel('c_mitosis', A({ cercle: 80 }), A({ cercle: 80 }), 15);
    expect(off.spawned).toBe(0);
    expect(on.spawned).toBeGreaterThan(0);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('c_kegs (Barils de poudre) : des Cercles tombés explosent et blessent l’ennemi', () => {
    const [on, off] = duel('c_kegs', A({ cercle: 80 }), A({ cercle: 80 }), 15);
    expect(on.enemy).toBeLessThan(off.enemy);
  });
});

// ---------------------------------------------------------------------------------------------

describe('Améliorations : Carré et Hexagone', () => {
  it('s_pikes (Longues piques) : Carrés +25 % de portée', () => {
    const [on, off] = duel('s_pikes', A({ carre: 30 }), A({ losange: 20 }), 10);
    expect(on.engine.world.tRange[k('carre')]).toBeCloseTo(UNITS[k('carre')]!.portee * (1 + EFFETS.piques), 5);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('s_wall (Mur de boucliers) : des Carrés serrés subissent moins de dégâts', () => {
    const [on, off] = duel('s_wall', A({ carre: 30 }), A({ cercle: 90 }), 12);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('s_thorns (Épines) : les attaquants de mêlée prennent des dégâts en retour', () => {
    const [on, off] = duel('s_thorns', A({ carre: 30 }), A({ cercle: 90 }), 12);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('s_pavise (Pavois I) : chaque Carré bloque un projectile', () => {
    const [on, off] = duel('s_pavise', A({ carre: 30 }), A({ triangle: 40 }), 10);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('s_pavise2 (Pavois II) : deux projectiles bloqués', () => {
    const [on, off] = duel('s_pavise2', A({ carre: 30 }), A({ triangle: 40 }), 10);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('s_mail (Cotte de mailles) : Carrés +25 % de PV', () => {
    const [on, off] = duel('s_mail', A({ carre: 30 }), A({ cercle: 90 }), 12);
    expect(on.engine.world.tHp[k('carre')]).toBeCloseTo(UNITS[k('carre')]!.pv * (1 + EFFETS.mailles), 4);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('h_plate (Plaques de fer) : Hexagones +30 % de PV', () => {
    const [on, off] = duel('h_plate', A({ hexagone: 2 }), A({ cercle: 100 }), 20);
    expect(on.engine.world.tHp[k('hexagone')]).toBeCloseTo(UNITS[k('hexagone')]!.pv * (1 + EFFETS.plaques), 3);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('h_wide (Choc large) : Hexagones +25 % de rayon de choc', () => {
    const [on, off] = duel('h_wide', A({ hexagone: 2 }), A({ cercle: 100 }), 12);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('h_bastion (Bastion) : les alliés proches d’un Hexagone subissent moins de dégâts', () => {
    const [on, off] = duel('h_bastion', A({ hexagone: 2, cercle: 40 }), A({ cercle: 100 }), 12);
    expect(on.own).toBeGreaterThan(off.own);
  });
});

// ---------------------------------------------------------------------------------------------

describe('Améliorations : Triangle, Pentagone, Chevron', () => {
  it('t_rapid (Tir rapide I) : Triangles +10 % de cadence', () => {
    const [on, off] = duel('t_rapid', A({ triangle: 40 }), A({ cercle: 60 }), 10);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('t_rapid2 (Tir rapide II) : Triangles +15 % de cadence', () => {
    const [on, off] = duel('t_rapid2', A({ triangle: 40 }), A({ cercle: 60 }), 10);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('t_barbed (Flèches barbelées) : les cibles touchées sont ralenties', () => {
    const [on, off] = duel('t_barbed', A({ triangle: 40 }), A({ cercle: 60 }), 8);
    expect(off.slowed).toBe(0);
    expect(on.slowed).toBeGreaterThan(0);
  });

  it('t_longbows (Arcs longs) : Triangles +15 % de portée', () => {
    const [on, off] = duel('t_longbows', A({ triangle: 40 }), A({ triangle: 40 }), 8);
    expect(on.engine.world.tRange[k('triangle')]).toBeCloseTo(UNITS[k('triangle')]!.portee * (1 + EFFETS.arcsLongs), 4);
    expect(on.enemy).toBeLessThan(off.enemy);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('t_pierce (Flèches perçantes) : une 2e cible est touchée', () => {
    const [on, off] = duel('t_pierce', A({ triangle: 40 }), A({ cercle: 60 }), 10);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('t_fire (Flèches enflammées) : les cibles brûlent', () => {
    const [on, off] = duel('t_fire', A({ triangle: 40 }), A({ cercle: 60 }), 8);
    expect(off.burning).toBe(0);
    expect(on.burning).toBeGreaterThan(0);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('p_longguns (Longs canons) : un Pentagone tire de plus loin', () => {
    const p = UNITS[k('pentagone')]!;
    const c = UNITS[k('cercle')]!;
    const d = p.rayon + c.rayon + p.portee * (1 + EFFETS.longsCanons / 2);
    const [on, off] = placed('p_longguns', [k('pentagone'), -25, 0], [k('cercle'), -25 + d, 0], [ORDER_TENIR, ORDER_TENIR], 8);
    expect(off.enemy).toBe(1);
    expect(on.enemy).toBeLessThan(1);
  });

  it('p_splash (Grande explosion) : Pentagones +15 % de zone', () => {
    const [on, off] = duel('p_splash', A({ pentagone: 1 }), A({ cercle: 100 }), 12);
    expect(on.engine.world.tZone[k('pentagone')]).toBeCloseTo(UNITS[k('pentagone')]!.rayonZone * (1 + EFFETS.grandeExplosion), 4);
    expect(on.enemy).toBeLessThan(off.enemy);
  });
});

// ---------------------------------------------------------------------------------------------

describe('Améliorations : Losange et Cerf-volant', () => {
  it('d_sabres (Sabres affûtés I) : Losanges +10 % d’attaque', () => {
    const [on, off] = duel('d_sabres', A({ losange: 20 }), A({ carre: 20 }), 12);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('d_sabres2 (Sabres affûtés II) : Losanges +50 % de cadence', () => {
    const [on, off] = duel('d_sabres2', A({ losange: 20 }), A({ cercle: 60 }), 12);
    expect(on.own).toBeGreaterThan(off.own);
  });

  it('d_blooded (Baptême du sang) : frénésie après un coup de charge', () => {
    const [on, off] = duel('d_blooded', A({ losange: 20 }), A({ triangle: 40 }), 10);
    expect(off.frenzy).toBe(0);
    expect(on.frenzy).toBeGreaterThan(0);
  });

  it('d_lance (Lance) : première charge plus longue et plus forte', () => {
    const [on, off] = duel('d_lance', A({ losange: 20 }), A({ carre: 20 }), 12);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('k_mounts (Montures fraîches) : Cerfs-volants +70 % de cadence', () => {
    const [on, off] = duel('k_mounts', A({ cerfVolant: 2 }), A({ cercle: 60 }), 12);
    expect(on.enemy).toBeLessThan(off.enemy);
  });

  it('k_dread (Effroi) : les ennemis proches d’un Cerf-volant attaquent moins vite', () => {
    const [on, off] = duel('k_dread', A({ cerfVolant: 2, carre: 20 }), A({ cercle: 60 }), 12);
    expect(on.own).toBeGreaterThan(off.own);
  });
});

describe('Améliorations : chaque nœud est couvert par un test', () => {
  it('les 61 nœuds hors racine ont un test d’effet nommé dans ce fichier', () => {
    // Déblocages et effectifs sont testés en boucle ; les autres ont un test dédié ci-dessus.
    const generic = new Set(SKILLS.filter((s) => s.effets.some((e) => e.type === 'debloque' || e.type === 'capacite')).map((s) => s.id));
    const dedicated = [
      'e_chest', 'e_mastery', 'e_bounties', 'a_arms', 'a_reserves', 'c_general', 'c_voice', 'c_kingsarmor', 'c_blades',
      'c_blades2', 'c_latch', 'c_mitosis', 'c_kegs', 's_pikes', 's_wall', 's_thorns', 's_pavise', 's_pavise2', 's_mail',
      'h_plate', 'h_wide', 'h_bastion', 't_rapid', 't_rapid2', 't_barbed', 't_longbows', 't_pierce', 't_fire',
      'p_longguns', 'p_splash', 'd_sabres', 'd_sabres2', 'd_blooded', 'd_lance', 'k_mounts', 'k_dread',
    ];
    for (const s of SKILLS) {
      if (s.id === ROOT_SKILL) continue;
      expect(generic.has(s.id) || dedicated.includes(s.id), s.id).toBe(true);
    }
    expect(generic.size + dedicated.length).toBe(61);
    expect(KIND_COUNT).toBe(8);
  });
});
