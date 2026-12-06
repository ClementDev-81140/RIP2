// Progression (cahier §6, §9, §10) : or et notes, recrutement, niveaux, sauvegarde versionnée,
// formation possédée, formations automatiques, première bataille avec l'armée de départ.
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, ECONOMIE, levelById } from '../src/data/campaign.ts';
import { PREP } from '../src/data/prep.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../src/data/units.ts';
import { enemyFormation } from '../src/prep/battle.ts';
import { Formation } from '../src/prep/formation.ts';
import { AUTO_VARIANTS, autoFormation, scaleCounts } from '../src/progress/autoformation.ts';
import { campaignSetup, outcomeFromResult } from '../src/progress/battle.ts';
import {
  type BattleOutcome,
  applyBattle,
  armyGold,
  battleReward,
  buySkill,
  levelGoldShares,
  maxRecruit,
  notesOf,
  perksOfSave,
  recruit,
  skillState,
} from '../src/progress/economy.ts';
import { perksOf } from '../src/progress/perks.ts';
import {
  EMPTY_RECORD,
  SAVE_KEY,
  SAVE_VERSION,
  type KeyValueStore,
  type SaveState,
  exportSave,
  isMastered,
  isUnlocked,
  levelRecord,
  loadSave,
  newSave,
  parseSave,
  stars,
  writeSave,
} from '../src/progress/save.ts';
import { runBattle } from '../src/sim/battle.ts';

const k = kindIndex;

function outcome(over: Partial<BattleOutcome> = {}): BattleOutcome {
  return { victoire: true, temps: 40, valeurDepart: 100, valeurFin: 70, valeurEnnemie: 200, pertesEnnemies: [100, 0, 0, 0, 0, 0, 0, 0], ...over };
}

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

describe('Campagne : niveaux 1 à 10 (cahier §9)', () => {
  it('niveaux 1 à 10 numérotés, identifiants uniques, le 10e est une ville', () => {
    const ten = CAMPAIGN.slice(0, 10);
    ten.forEach((l, i) => expect(l.numero).toBe(i + 1));
    expect(new Set(ten.map((l) => l.id)).size).toBe(10);
    expect(CAMPAIGN[9]!.terrain?.length).toBeGreaterThan(0);
    for (const l of ten.slice(0, 9)) expect(l.terrain).toBeUndefined();
    expect(levelById('n05')?.numero).toBe(5);
  });

  it('valeurs ennemies proches des repères du cahier (5 / 56 / 508 / 1725 or) ; primes réduites (30 / 80 / 100 / 250)', () => {
    const v = (n: number): number => enemyFormation(CAMPAIGN[n - 1]!).value();
    const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b) / b).toBeLessThanOrEqual(tol);
    expect(v(1)).toBe(5);
    near(v(2), 56, 0.05);
    near(v(5), 508, 0.05);
    near(v(10), 1725, 0.05);
    expect([1, 2, 5, 10].map((n) => CAMPAIGN[n - 1]!.prime)).toEqual([30, 80, 100, 250]);
    for (let i = 1; i < 10; i++) expect(v(i + 1)).toBeGreaterThan(v(i));
  });

  it('les armées ennemies tiennent dans leur zone et n’utilisent que des formes existantes', () => {
    for (const l of CAMPAIGN) {
      const f = enemyFormation(l);
      let n = 0;
      for (const b of l.blocs) n += b.largeur * b.profondeur;
      expect(f.count, l.id).toBe(n);
    }
  });

  it('le niveau 1 se gagne avec les 5 Cercles de départ (MARCHE, groupés)', () => {
    const lvl = CAMPAIGN[0]!;
    const s = newSave();
    const player = autoFormation(s.armee, 'rangs', false);
    expect(player.count).toBe(5);
    const r = runBattle(campaignSetup(player, enemyFormation(lvl), lvl, 'marche', perksOfSave(s)));
    expect(r.winner).toBe('joueur');
    const o = outcomeFromResult(r);
    const { save, reward } = applyBattle(s, lvl, o);
    expect(reward.premiereVictoire).toBe(true);
    expect(save.or).toBeGreaterThanOrEqual(lvl.prime);
    expect(isUnlocked(save, CAMPAIGN[1]!.id)).toBe(true);
  });
});

describe('Or et notes (cahier §6)', () => {
  const lvl = CAMPAIGN[2]!;
  const none = perksOf([]);

  it('départ : 0 or et 5 Cercles gratuits, seulement les Cercles débloqués', () => {
    const s = newSave();
    expect(s.or).toBe(0);
    expect(s.armee[k('cercle')]).toBe(5);
    expect(s.armee.reduce((a, b) => a + b, 0)).toBe(5);
    expect(s.version).toBe(SAVE_VERSION);
    expect(perksOfSave(s).debloque.map(Boolean)).toEqual(UNITS.map((u) => u.id === 'cercle'));
  });

  it('niveau jamais gagné : 35 % de la valeur tuée, en victoire comme en défaite', () => {
    const lost = battleReward(EMPTY_RECORD, lvl, outcome({ victoire: false }), none);
    expect(lost.part).toBe(ECONOMIE.partPremiere);
    expect(lost.total).toBe(35); // 100 Cercles tués = 100 or, sans prime ni note
    expect(lost.prime).toBe(0);
  });

  it('première victoire : prime du niveau en plus', () => {
    const r = battleReward(EMPTY_RECORD, lvl, outcome({ valeurFin: 10 }), none);
    expect(r.premiereVictoire).toBe(true);
    expect(r.total).toBe(35 + lvl.prime);
  });

  it('niveau rejoué : 10 % seulement, sans prime', () => {
    const won = { ...EMPTY_RECORD, victoires: 1 };
    const r = battleReward(won, lvl, outcome({ valeurFin: 10 }), none);
    expect(r.part).toBe(ECONOMIE.partRejoue);
    expect(r.total).toBe(10);
  });

  it('DÉCISIVE (≥ 50 % de son armée en vie) : +25 % ; HÉROÏQUE (armée ≤ plafond du niveau) ; MAÎTRISÉ : +25 % de plus', () => {
    const cap = lvl.plafondHeroique;
    expect(notesOf(outcome({ valeurFin: 50 }), cap).decisive).toBe(true);
    expect(notesOf(outcome({ valeurFin: 49 }), cap).decisive).toBe(false);
    expect(notesOf(outcome({ valeurDepart: cap, valeurFin: 0 }), cap).heroique).toBe(true);
    expect(notesOf(outcome({ valeurDepart: cap + 1, valeurFin: 0 }), cap).heroique).toBe(false);
    // Le plafond ne dépend plus de la valeur ennemie.
    expect(notesOf(outcome({ valeurDepart: cap, valeurFin: 0, valeurEnnemie: 1 }), cap).heroique).toBe(true);
    expect(notesOf(outcome({ victoire: false, valeurFin: 100 }), cap)).toEqual({ decisive: false, heroique: false, maitrise: false });
    const dec = battleReward(EMPTY_RECORD, lvl, outcome({ valeurDepart: cap + 100, valeurFin: cap }), none);
    expect(dec.multNotes).toBe(1.25);
    expect(dec.total).toBe(Math.round((35 + lvl.prime) * 1.25));
    const both = battleReward(EMPTY_RECORD, lvl, outcome({ valeurDepart: cap, valeurFin: cap }), none);
    expect(both.notes.maitrise).toBe(true);
    expect(both.multNotes).toBe(1.5);
    expect(both.niveauMaitrise).toBe(true);
  });

  it('part d’or par niveau : 35 % / 10 % aux niveaux 1 à 10, puis baisse progressive jusqu’au niveau 50', () => {
    const primes1a10 = [30, 80, 100, 80, 100, 120, 140, 170, 200, 250];
    for (const l of CAMPAIGN.slice(0, 10)) {
      expect(l.partOr, l.id).toBeUndefined();
      expect(levelGoldShares(l)).toEqual({ premiere: ECONOMIE.partPremiere, rejoue: ECONOMIE.partRejoue });
      expect(l.prime, l.id).toBe(primes1a10[l.numero - 1]);
    }
    let prev: number = ECONOMIE.partPremiere;
    for (const l of CAMPAIGN.slice(10)) {
      const p = l.partOr!;
      expect(p, l.id).toBeGreaterThan(0);
      expect(p, `${l.id} : la part ne remonte pas`).toBeLessThanOrEqual(prev);
      prev = p;
    }
    expect(levelById('n11')!.partOr!).toBeLessThan(ECONOMIE.partPremiere);
    expect(levelById('n50')!.partOr!).toBeLessThan(0.01);
    // Le niveau 30 paie sa propre part, et la part rejouée garde le rapport 10 / 35.
    const n30 = levelById('n30')!;
    const kills = new Array<number>(KIND_COUNT).fill(0);
    kills[k('cercle')] = 10_000; // 10 000 or tués
    const first = battleReward(EMPTY_RECORD, n30, outcome({ victoire: false, pertesEnnemies: kills }), none);
    expect(first.part).toBe(n30.partOr);
    expect(first.total).toBe(Math.round(10_000 * n30.partOr!));
    const again = battleReward({ ...EMPTY_RECORD, victoires: 1 }, n30, outcome({ valeurFin: 10, pertesEnnemies: kills }), none);
    expect(again.part).toBeCloseTo((n30.partOr! * ECONOMIE.partRejoue) / ECONOMIE.partPremiere, 10);
  });

  it('applyBattle : fiche du niveau (victoires, étoiles, meilleur temps), aucune perte de troupes', () => {
    let s: SaveState = { ...newSave(), armee: [50, 0, 0, 0, 0, 0, 0, 0] };
    const l = CAMPAIGN[0]!;
    ({ save: s } = applyBattle(s, l, outcome({ victoire: false })));
    expect(levelRecord(s, l.id).defaites).toBe(1);
    expect(stars(levelRecord(s, l.id))).toBe(0);
    ({ save: s } = applyBattle(s, l, outcome({ valeurDepart: 300, valeurFin: 200, temps: 50 })));
    ({ save: s } = applyBattle(s, l, outcome({ valeurDepart: l.plafondHeroique, valeurFin: 0, temps: 30 })));
    const r = levelRecord(s, l.id);
    expect(r.victoires).toBe(2);
    expect(r.decisive && r.heroique).toBe(true);
    expect(stars(r)).toBe(3);
    expect(isMastered(r)).toBe(true);
    expect(r.meilleurTemps).toBe(30);
    expect(s.armee[0]).toBe(50);
  });

  it('niveaux verrouillés tant que le précédent n’est pas gagné', () => {
    const s = newSave();
    expect(isUnlocked(s, 'n01')).toBe(true);
    expect(isUnlocked(s, 'n02')).toBe(false);
    expect(isUnlocked(s, 'inconnu')).toBe(false);
  });
});

describe('Recrutement et achats', () => {
  it('recruter coûte l’or de l’unité et respecte la capacité', () => {
    const s = { ...newSave(), or: 1000 };
    const r = recruit(s, k('cercle'), 10);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.or).toBe(990);
    expect(r.save.armee[k('cercle')]).toBe(15);
    expect(maxRecruit(r.save, k('cercle'))).toBe(UNITS[k('cercle')]!.capaciteDepart - 15);
    expect(recruit(r.save, k('cercle'), 1000).ok).toBe(false);
    expect(recruit({ ...s, or: 0 }, k('cercle'), 1).ok).toBe(false);
    expect(recruit(s, k('cercle'), 0).ok).toBe(false);
    expect(recruit(s, k('cercle'), 1.5).ok).toBe(false);
  });

  it('acheter une amélioration : prérequis, or suffisant, une seule fois', () => {
    const s = { ...newSave(), or: 5 };
    expect(skillState(s, 'squares')).toBe('achetable');
    expect(skillState(s, 'scap1')).toBe('verrouille');
    expect(buySkill(s, 'scap1').ok).toBe(false);
    const r = buySkill(s, 'squares');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.or).toBe(0);
    expect(skillState(r.save, 'squares')).toBe('acquis');
    expect(buySkill(r.save, 'squares').ok).toBe(false);
    expect(skillState(r.save, 'scap1')).toBe('trop-cher');
    expect(buySkill(s, 'inconnu').ok).toBe(false);
  });

  it('valeur d’une armée en or', () => {
    expect(armyGold([10, 2, 0, 0, 1, 0, 0, 0])).toBe(10 + 6 + 300);
  });
});

describe('Sauvegarde versionnée (cahier §10)', () => {
  it('export puis import : état identique', () => {
    let s: SaveState = { ...newSave(), or: 1234, armee: [80, 20, 0, 0, 0, 0, 0, 0], competences: ['circles', 'squares', 'scap1'] };
    ({ save: s } = applyBattle(s, CAMPAIGN[0]!, outcome()));
    const text = exportSave(s);
    expect(JSON.parse(text).jeu).toBe('RIP2');
    const r = parseSave(text);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.save).toEqual(s);
  });

  it('refuse un fichier illisible, étranger, sans version ou plus récent', () => {
    expect(parseSave('pas du json').ok).toBe(false);
    expect(parseSave('[]').ok).toBe(false);
    expect(parseSave(JSON.stringify({ jeu: 'autre', version: 1 })).ok).toBe(false);
    expect(parseSave(JSON.stringify({ or: 5 })).ok).toBe(false);
    const future = parseSave(JSON.stringify({ version: SAVE_VERSION + 1 }));
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.erreur).toMatch(/plus récente/);
    expect(parseSave(null).ok).toBe(false);
  });

  it('corrige les valeurs invalides : or négatif, compétences sans prérequis, armée hors capacité', () => {
    const r = parseSave(
      JSON.stringify({
        version: 1,
        or: -50,
        armee: [9999, 10, -3, 'x'],
        competences: ['scap1', 'inconnue', 'squares', 'squares'],
        niveaux: { n01: { victoires: 2, defaites: -1, decisive: true, heroique: 'oui', meilleurTemps: -4 }, zz: {} },
        niveauCourant: 'n99',
      }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.save.or).toBe(0);
    expect(r.save.competences).toEqual(['circles', 'squares', 'scap1']);
    expect(r.save.armee[k('cercle')]).toBe(UNITS[k('cercle')]!.capaciteDepart);
    expect(r.save.armee[k('carre')]).toBe(10);
    expect(r.save.armee[k('triangle')]).toBe(0); // forme non débloquée
    expect(r.save.armee.length).toBe(KIND_COUNT);
    expect(r.save.niveaux['n01']).toEqual({ victoires: 2, defaites: 0, decisive: true, heroique: false, meilleurTemps: null });
    expect(r.save.niveaux['zz']).toBeUndefined();
    expect(r.save.niveauCourant).toBe('n01');
  });

  it('sauvegarde automatique : écrite puis relue sous une clé versionnée', () => {
    const store = new MemoryStore();
    expect(loadSave(store)).toEqual(newSave());
    const s = { ...newSave(), or: 77 };
    expect(writeSave(store, s)).toBe(true);
    expect(SAVE_KEY).toContain(`v${SAVE_VERSION}`);
    expect(store.data.has(SAVE_KEY)).toBe(true);
    expect(loadSave(store).or).toBe(77);
    store.setItem(SAVE_KEY, '{cassé');
    expect(loadSave(store)).toEqual(newSave());
    expect(loadSave(null)).toEqual(newSave());
    expect(writeSave(null, s)).toBe(false);
  });
});

describe('Armée possédée et formations automatiques', () => {
  it('setOwned retire les unités en trop (les plus récentes d’abord)', () => {
    const f = new Formation(PREP.zoneJoueur, [10, 5, 0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 10; i++) f.place(k('cercle'), i, 0);
    for (let i = 0; i < 5; i++) f.place(k('carre'), i * 3, 5);
    const first = [f.col[0], f.row[0]];
    expect(f.setOwned([4, 5, 0, 0, 0, 0, 0, 0])).toBe(6);
    expect(f.placed[k('cercle')]).toBe(4);
    expect(f.placed[k('carre')]).toBe(5);
    expect([f.col[0], f.row[0]]).toEqual(first);
    expect(f.remaining(k('cercle'))).toBe(0);
    expect(f.setOwned([20, 5, 0, 0, 0, 0, 0, 0])).toBe(0);
    expect(f.remaining(k('cercle'))).toBe(16);
  });

  it('autoFormation pose toute l’armée dans la zone, pour chaque variante, avec Roi central si demandé', () => {
    const counts = [100, 50, 50, 20, 2, 4, 4, 1];
    for (const v of AUTO_VARIANTS) {
      const f = autoFormation(counts, v, true);
      expect(Array.from(f.placed), v).toEqual(counts);
      expect(f.king, v).toBeGreaterThanOrEqual(0);
      const p = f.toPlacements().placements;
      for (let i = 0; i < p.length; i += 3) {
        expect(p[i + 1]!).toBeGreaterThanOrEqual(PREP.zoneJoueur.minX);
        expect(p[i + 1]!).toBeLessThanOrEqual(PREP.zoneJoueur.maxX);
      }
    }
    expect(autoFormation(counts, 'rangs', false).king).toBe(-1);
    expect(scaleCounts([10, 1, 0], 0.5).slice(0, 3)).toEqual([5, 0, 0]);
  });

  it('bataille de campagne : murs du niveau 10 à l’ennemi, Roi seulement avec « Le Roi »', () => {
    const lvl = CAMPAIGN[9]!;
    const player = autoFormation([50, 0, 0, 0, 0, 0, 0, 0], 'rangs', true);
    const s = campaignSetup(player, enemyFormation(lvl), lvl, 'tenir', perksOf([]));
    expect(s.walls?.owner).toBe(1);
    expect(s.armies[0].kingIndex).toBe(-1);
    expect(s.armies[0].order).toBe(1);
    const s2 = campaignSetup(player, enemyFormation(lvl), lvl, 'marche', perksOf(['circles', 'ccap1', 'c_general']));
    expect(s2.armies[0].kingIndex).toBeGreaterThanOrEqual(0);
    expect(campaignSetup(player, enemyFormation(lvl), lvl, 'marche', perksOf([])).seed).toBe(s2.seed);
  });
});
