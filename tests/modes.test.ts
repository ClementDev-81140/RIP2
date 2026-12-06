// Modes Tactique, Rassemblement et Commandement (cahier §8) : solutions vérifiées, budgets, ordres en
// temps réel, pouvoirs et déterminisme du journal de commandes.
import { describe, expect, it } from 'vitest';
import { ORDER_MARCHE, ORDER_TENIR } from '../src/data/combat.ts';
import { CIBLE_ARMEE, CIBLE_FORME, COMMANDEMENT } from '../src/data/commandement.ts';
import { DEFIS } from '../src/data/rassemblement.ts';
import { TACTIQUE } from '../src/data/tactique.ts';
import { UNITS, kindIndex } from '../src/data/units.ts';
import { GRAINE_RASSEMBLEMENT, GRAINE_TACTIQUE, playSolution } from '../src/modes/battle.ts';
import { naiveResults, solutionCost, solutionIssues, solutionShapes } from '../src/modes/check.ts';
import type { Command } from '../src/sim/command.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { type BattleSetup, armyFromPlacements } from '../src/sim/setup.ts';
import { PHASE_EN_COURS } from '../src/sim/world.ts';
import { MODES_STOCKAGE } from '../src/data/modes.ts';
import { PREP } from '../src/data/prep.ts';
import { loadProgress, recordWin, solved, writeProgress } from '../src/modes/progress.ts';
import { budgetLeft, buyUnits, maxBuy, shapeAllowed, spent } from '../src/modes/rassemblement.ts';
import { SAVE_KEY } from '../src/progress/save.ts';
import { stateHash } from './helpers.ts';

const k = kindIndex;

describe('Tactique : 15 puzzles', () => {
  it('15 puzzles, numéros 1 à 15, identifiants uniques, sans Roi ni or', () => {
    expect(TACTIQUE).toHaveLength(15);
    expect(TACTIQUE.map((p) => p.numero)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(new Set(TACTIQUE.map((p) => p.id)).size).toBe(15);
    for (const p of TACTIQUE) {
      expect(p.roi).toBe(false);
      expect(p.nom.length).toBeGreaterThan(0);
      expect(p.description.length).toBeGreaterThan(0);
      expect(p.indice.length).toBeGreaterThan(0);
      expect(Object.values(p.armee).every((n) => Number.isInteger(n) && n! > 0)).toBe(true);
    }
  });

  for (const p of TACTIQUE) {
    it(`${p.id} « ${p.nom} » : la solution gagne avec l’armée imposée (rien de plus)`, () => {
      expect(solutionIssues(p, p.solution, p.armee)).toEqual([]);
      const r = playSolution(p, p.solution, GRAINE_TACTIQUE + p.numero);
      expect(r.winner).toBe('joueur');
    });
  }

  for (const p of TACTIQUE) {
    it(`${p.id} : aucune disposition automatique ne gagne (MARCHE ni TENIR)`, { timeout: 60_000 }, () => {
      const wins = naiveResults(p).filter((n) => n.result.winner === 'joueur').map((n) => n.label);
      expect(wins).toEqual([]);
    });
  }
});

describe('Rassemblement : 15 défis à budget fixe', () => {
  it('15 défis, numéros 1 à 15, identifiants uniques, budgets positifs', () => {
    expect(DEFIS).toHaveLength(15);
    expect(DEFIS.map((d) => d.numero)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(new Set(DEFIS.map((d) => d.id)).size).toBe(15);
    for (const d of DEFIS) expect(d.budget).toBeGreaterThan(0);
  });

  for (const d of DEFIS) {
    it(`${d.id} « ${d.nom} » : une armée dans le budget (${d.budget} or) et les formes permises gagne`, () => {
      expect(solutionCost(d.solution)).toBeLessThanOrEqual(d.budget);
      if (d.formes) for (const s of solutionShapes(d.solution)) expect(d.formes).toContain(s);
      expect(solutionIssues(d, d.solution)).toEqual([]);
      const r = playSolution(d, d.solution, GRAINE_RASSEMBLEMENT + d.numero);
      expect(r.winner).toBe('joueur');
    });
  }
});

describe('Sauvegarde de campagne : jamais touchée par les modes Tactique et Rassemblement', () => {
  it('ni src/modes/, ni les données des modes, ni l’écran des modes n’importent la sauvegarde', () => {
    const sources = {
      ...import.meta.glob('../src/modes/*.ts', { query: '?raw', import: 'default', eager: true }),
      ...import.meta.glob(['../src/data/tactique.ts', '../src/data/rassemblement.ts', '../src/data/scenario.ts', '../src/data/modes.ts', '../src/ui/modes.ts'], {
        query: '?raw',
        import: 'default',
        eager: true,
      }),
    } as Record<string, string>;
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(9);
    for (const [f, text] of Object.entries(sources)) expect(text, f).not.toMatch(/progress\/save|writeSave|SAVE_KEY|campaign\.save|recordBattle/);
  });

  it('le progrès des modes s’écrit sous sa propre clé, sans toucher la sauvegarde de campagne', () => {
    const map = new Map<string, string>([[SAVE_KEY, '{"campagne":"intacte"}']]);
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    let p = loadProgress(store);
    p = recordWin(p, 't03', 21.5);
    p = recordWin(p, 't03', 18);
    p = recordWin(p, 'r07', 40);
    writeProgress(store, p);
    expect(map.get(SAVE_KEY)).toBe('{"campagne":"intacte"}');
    expect([...map.keys()].sort()).toEqual([MODES_STOCKAGE.cleProgres, SAVE_KEY].sort());
    const back = loadProgress(store);
    expect(back.fiches.t03).toEqual({ victoires: 2, meilleurTemps: 18 });
    expect(solved(back, 'r07')).toBe(true);
    expect(solved(back, 't01')).toBe(false);
  });

  it('les clés des brouillons des modes sont distinctes de la sauvegarde et des brouillons de campagne', () => {
    const keys = [MODES_STOCKAGE.cleProgres, MODES_STOCKAGE.cleBrouillonTactique, MODES_STOCKAGE.cleBrouillonRassemblement, MODES_STOCKAGE.cleBrouillonCommandement];
    for (const key of keys) {
      expect(key.startsWith(SAVE_KEY)).toBe(false);
      expect(key).not.toBe(PREP.cleBrouillonCampagne);
      expect(key).not.toBe(PREP.cleBrouillon);
    }
  });
});

describe('Rassemblement : achats dans le budget', () => {
  const d = DEFIS.find((x) => x.formes)!;
  const cells = 10_000;
  it('le budget limite les achats, les formes interdites sont refusées', () => {
    const empty = new Array<number>(UNITS.length).fill(0);
    const allowed = UNITS.findIndex((u) => d.formes!.includes(u.id));
    const forbidden = UNITS.findIndex((u) => !d.formes!.includes(u.id));
    expect(shapeAllowed(d, forbidden)).toBe(false);
    expect(buyUnits(d, empty, forbidden, 1, cells).ok).toBe(false);
    const max = maxBuy(d, empty, allowed, cells);
    expect(max).toBe(Math.floor(d.budget / UNITS[allowed]!.or));
    const r = buyUnits(d, empty, allowed, max, cells);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(spent(r.owned)).toBeLessThanOrEqual(d.budget);
      expect(budgetLeft(d, r.owned)).toBeLessThan(UNITS[allowed]!.or);
      expect(buyUnits(d, r.owned, allowed, 1, cells).ok).toBe(false);
    }
  });
  it('la place de la zone limite aussi les achats', () => {
    const empty = new Array<number>(UNITS.length).fill(0);
    const k = UNITS.findIndex((u) => d.formes!.includes(u.id));
    expect(maxBuy(d, empty, k, 3)).toBeLessThanOrEqual(3);
  });
});

// --- Commandement -----------------------------------------------------------------------------------

const FIELD = { minX: -50, minY: -38, maxX: 50, maxY: 38 };

/** Ligne de `n` unités `kind` centrée en (x, y), verticale. */
function line(kind: string, n: number, x: number, y: number, gap = 1.6): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(k(kind as never), x, y + (i - (n - 1) / 2) * gap);
  return out;
}

function battle(magenta: number[], cyan: number[], opts: { commandement?: boolean; magentaOrder?: number; cyanOrder?: number; seed?: number } = {}): BattleSetup {
  return {
    seed: opts.seed ?? 11,
    maxTime: 0,
    field: FIELD,
    ...(opts.commandement === false ? {} : { commandement: true }),
    armies: [armyFromPlacements(magenta, opts.magentaOrder ?? ORDER_MARCHE, -1), armyFromPlacements(cyan, opts.cyanOrder ?? ORDER_TENIR, -1)],
  };
}

function run(e: SimEngine, ticks: number): void {
  for (let t = 0; t < ticks && e.world.phase === PHASE_EN_COURS; t++) {
    e.step();
    e.events.clear();
  }
}

/** Indices des unités d'une équipe. */
function teamUnits(e: SimEngine, team: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < e.world.count; i++) if (e.world.team[i] === team && e.world.hp[i]! > 0) out.push(i);
  return out;
}

describe('Commandement : ressource Bataille', () => {
  it('départ à 40, +2,5 par seconde, plafond 100 ; absente hors du mode', () => {
    const e = SimEngine.fromSetup(battle(line('carre', 4, -30, 0), line('carre', 4, 40, 0)));
    expect(e.bataille).toBe(COMMANDEMENT.bataille.depart);
    run(e, 30);
    expect(e.bataille).toBeCloseTo(COMMANDEMENT.bataille.depart + COMMANDEMENT.bataille.parSeconde, 6);
    run(e, 30 * 60);
    expect(e.bataille).toBe(COMMANDEMENT.bataille.max);

    const off = SimEngine.fromSetup(battle(line('carre', 4, -30, 0), line('carre', 4, 40, 0), { commandement: false }));
    off.command({ type: 'ordre', cible: CIBLE_ARMEE, ordre: 'tenir' });
    run(off, 30);
    expect(off.bataille).toBe(0);
    expect(off.commandLog).toHaveLength(0);
  });

  it('un pouvoir trop cher est refusé (rien ne change) ; payé une fois la Bataille suffisante', () => {
    const e = SimEngine.fromSetup(battle(line('carre', 4, -30, 0), line('carre', 4, 40, 0)));
    e.command({ type: 'pouvoir', pouvoir: 'pluie', x: 40, y: 0 }); // 45 > 40
    run(e, 1);
    expect(e.commandLog).toHaveLength(0);
    expect(e.projectiles.count).toBe(0);
    run(e, 60); // +5
    const before = e.bataille;
    e.command({ type: 'pouvoir', pouvoir: 'pluie', x: 40, y: 0 });
    run(e, 1);
    expect(e.commandLog).toHaveLength(1);
    expect(e.bataille).toBeCloseTo(before - COMMANDEMENT.pouvoirs.pluie.cout + COMMANDEMENT.bataille.parSeconde / 30, 6);
  });
});

describe('Commandement : ordres en temps réel', () => {
  it('TENIR arrête l’armée en marche là où elle est ; CHARGER la relance', () => {
    const e = SimEngine.fromSetup(battle(line('cercle', 6, -40, 0), line('carre', 6, 40, 0)));
    const cy = teamUnits(e, 0);
    run(e, 60);
    e.command({ type: 'ordre', cible: CIBLE_ARMEE, ordre: 'tenir' });
    run(e, 1);
    const x1 = cy.map((i) => e.world.posX[i]!);
    run(e, 90);
    for (const [a, i] of cy.entries()) {
      expect(e.world.uOrder[i]).toBe(ORDER_TENIR);
      expect(Math.abs(e.world.posX[i]! - x1[a]!)).toBeLessThan(1);
    }
    e.command({ type: 'ordre', cible: CIBLE_ARMEE, ordre: 'charger' });
    run(e, 60);
    for (const [a, i] of cy.entries()) expect(e.world.posX[i]! - x1[a]!).toBeGreaterThan(2);
  });

  it('un ordre visant une forme ne touche que cette forme', () => {
    const e = SimEngine.fromSetup(battle([...line('cercle', 4, -40, -10), ...line('carre', 4, -40, 10)], line('carre', 4, 40, 0)));
    e.command({ type: 'ordre', cible: CIBLE_FORME + k('carre'), ordre: 'tenir' });
    run(e, 60);
    for (const i of teamUnits(e, 0)) expect(e.world.uOrder[i]).toBe(e.world.kind[i] === k('carre') ? ORDER_TENIR : ORDER_MARCHE);
  });

  it('ALLER ICI : la cible marche jusqu’au point puis s’y arrête', () => {
    const e = SimEngine.fromSetup(battle(line('cercle', 5, -40, 0), line('carre', 4, 45, 30)));
    e.command({ type: 'aller', cible: CIBLE_ARMEE, x: -20, y: -20 });
    run(e, 30 * 15);
    const cy = teamUnits(e, 0);
    const cx = cy.reduce((s, i) => s + e.world.posX[i]!, 0) / cy.length;
    const cyy = cy.reduce((s, i) => s + e.world.posY[i]!, 0) / cy.length;
    expect(Math.hypot(cx + 20, cyy + 20)).toBeLessThan(3);
    // Chaque unité, arrivée à moins de COMMANDEMENT.arrivee de sa place, la rejoint puis ne bouge plus.
    run(e, 60);
    const x = cy.map((i) => e.world.posX[i]!);
    run(e, 60);
    for (const [a, i] of cy.entries()) expect(Math.abs(e.world.posX[i]! - x[a]!)).toBeLessThan(0.5);
  });
});

describe('Commandement : pouvoirs', () => {
  it('Ralliement : les unités de la zone avancent plus vite', () => {
    const dist = (rally: boolean): number => {
      const e = SimEngine.fromSetup(battle(line('cercle', 3, -40, 0), line('carre', 3, 45, 0)));
      if (rally) e.command({ type: 'pouvoir', pouvoir: 'ralliement', x: -40, y: 0 });
      const i = teamUnits(e, 0)[1]!;
      const x0 = e.world.posX[i]!;
      run(e, 60);
      return e.world.posX[i]! - x0;
    };
    expect(dist(true) / dist(false)).toBeGreaterThan(1.4);
  });

  it('Pluie de flèches : des flèches tombent sur la zone et blessent l’ennemi qui s’y trouve', () => {
    const e = SimEngine.fromSetup(battle(line('carre', 2, -45, 0), line('cercle', 8, 30, 0, 1)));
    run(e, 60);
    const hp0 = teamUnits(e, 1).reduce((s, i) => s + e.world.hp[i]!, 0);
    e.command({ type: 'pouvoir', pouvoir: 'pluie', x: 30, y: 0 });
    run(e, 1);
    expect(e.projectiles.count).toBe(COMMANDEMENT.pouvoirs.pluie.fleches);
    run(e, 90);
    const hp1 = teamUnits(e, 1).reduce((s, i) => s + e.world.hp[i]!, 0);
    expect(hp1).toBeLessThan(hp0 - 20);
  });

  it('Rempart : les unités de la zone perdent environ moitié moins de PV', () => {
    const lost = (shield: boolean): number => {
      const e = SimEngine.fromSetup(battle(line('carre', 4, -2, 0), line('cercle', 8, 2, 0, 0.9), { magentaOrder: ORDER_TENIR, cyanOrder: ORDER_MARCHE }));
      if (shield) e.command({ type: 'pouvoir', pouvoir: 'rempart', x: -2, y: 0 });
      const cy = teamUnits(e, 0);
      const hp0 = cy.reduce((s, i) => s + e.world.hp[i]!, 0);
      run(e, 90);
      return hp0 - cy.reduce((s, i) => s + Math.max(0, e.world.hp[i]!), 0);
    };
    const a = lost(false);
    const b = lost(true);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeLessThan(a * 0.75);
  });
});

describe('Commandement : déterminisme', () => {
  it('rejouer le journal des commandes (avec leurs ticks) redonne la même bataille, au bit près', () => {
    const setup = battle([...line('cercle', 10, -38, -8), ...line('triangle', 6, -44, 0), ...line('losange', 4, -38, 12)], [...line('cercle', 12, 30, 0), ...line('carre', 6, 36, 0)], { seed: 99 });
    const script: [number, Command][] = [
      [30, { type: 'ordre', cible: CIBLE_ARMEE, ordre: 'tenir' }],
      [75, { type: 'aller', cible: CIBLE_FORME + k('losange'), x: 10, y: 30 }],
      [90, { type: 'pouvoir', pouvoir: 'ralliement', x: -38, y: -8 }],
      [120, { type: 'ordre', cible: CIBLE_FORME + k('cercle'), ordre: 'charger' }],
      [200, { type: 'pouvoir', pouvoir: 'pluie', x: 30, y: 0 }],
      [260, { type: 'pouvoir', pouvoir: 'rempart', x: 0, y: 0 }],
      [300, { type: 'ordre', cible: CIBLE_ARMEE, ordre: 'charger' }],
    ];
    // Partie « en direct » : les commandes arrivent pendant la bataille.
    const live = SimEngine.fromSetup(setup);
    const hashes: number[] = [];
    for (let t = 0; t < 900 && live.world.phase === PHASE_EN_COURS; t++) {
      for (const [at, c] of script) if (at === live.world.tick) live.command(c);
      live.step();
      live.events.clear();
      hashes.push(stateHash(live));
    }
    expect(live.commandLog.length).toBeGreaterThanOrEqual(5);
    // Rejeu : tout le journal est donné d'avance, avec les ticks notés.
    const replay = SimEngine.fromSetup(setup);
    for (const r of live.commandLog) replay.command(r.command, r.tick);
    for (let t = 0; t < hashes.length; t++) {
      replay.step();
      replay.events.clear();
      expect(stateHash(replay)).toBe(hashes[t]);
    }
    expect(replay.commandLog).toEqual(live.commandLog);
  });
});

it('valeurs du Commandement cohérentes avec les unités (sanity)', () => {
  expect(UNITS[k('triangle')]!.id).toBe('triangle');
  expect(COMMANDEMENT.pouvoirs.rempart.degatsSubis).toBeLessThan(1);
  expect(COMMANDEMENT.pouvoirs.ralliement.vitesse).toBeGreaterThan(1);
});
