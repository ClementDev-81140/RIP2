// Ordres par groupe : attente, trajet, combat en route, murs, déterminisme.
import { describe, expect, it } from 'vitest';
import { ORDER_MARCHE, ORDER_TENIR } from '../src/data/combat.ts';
import type { WallRect } from '../src/data/terrain.ts';
import { kindIndex } from '../src/data/units.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { type BattleSetup, type GroupOrder, armyFromPlacements } from '../src/sim/setup.ts';
import { NO_PATH } from '../src/sim/world.ts';

const k = kindIndex;
const FIELD = { minX: -50, minY: -38, maxX: 50, maxY: 38 };

/** Bataille : unités magenta (triplets) avec leurs groupes, unités cyan en TENIR. */
function setup(
  magenta: number[],
  groups: GroupOrder[],
  unitGroups: number[],
  cyan: number[],
  rects?: readonly WallRect[],
  seed = 7,
): BattleSetup {
  return {
    seed,
    maxTime: 0,
    field: FIELD,
    ...(rects ? { walls: { rects, owner: 1 } } : {}),
    armies: [{ ...armyFromPlacements(magenta, ORDER_MARCHE, -1), groups, unitGroups }, armyFromPlacements(cyan, ORDER_TENIR, -1)],
  };
}

/** Index de la première unité magenta (ordre stable : les magenta sont placées d'abord). */
const MAGENTA = 0;

describe('Ordres par groupe : attente', () => {
  it('ATTENDRE 2 s puis MARCHER : immobile jusqu’au tick 60, en marche au tick suivant (à un tick près)', () => {
    const e = SimEngine.fromSetup(setup([k('cercle'), -20, 0], [{ order: ORDER_MARCHE, wait: 2, path: [] }], [0], [k('cercle'), 40, 30]));
    const w = e.world;
    expect(w.waitUntil[MAGENTA]).toBe(60);
    const x0 = w.posX[MAGENTA]!;
    let firstMove = -1;
    for (let t = 0; t < 120; t++) {
      const tick = w.tick;
      e.step();
      if (firstMove < 0 && Math.abs(w.posX[MAGENTA]! - x0) > 1e-4) firstMove = tick;
    }
    expect(Math.abs(firstMove - 60)).toBeLessThanOrEqual(1);
  });

  it('pendant l’attente, une unité frappe ce qui est à portée sans quitter sa place', () => {
    // Ennemi collé à l'unité qui attend 10 s.
    const e = SimEngine.fromSetup(setup([k('cercle'), -10, 0], [{ order: ORDER_MARCHE, wait: 10, path: [] }], [0], [k('cercle'), -9.1, 0]));
    const w = e.world;
    const enemyHp0 = w.hp[1]!;
    let maxDrift = 0;
    for (let t = 0; t < 90 && w.count === 2; t++) {
      e.step();
      maxDrift = Math.max(maxDrift, Math.abs(w.posX[MAGENTA]! + 10), Math.abs(w.posY[MAGENTA]!));
    }
    expect(w.count < 2 || w.hp[1]! < enemyHp0).toBe(true);
    expect(maxDrift).toBeLessThan(0.5);
  });

  it('TENIR pendant tout le combat : le groupe ne marche jamais', () => {
    const e = SimEngine.fromSetup(
      setup([k('cercle'), -20, 0, k('cercle'), -20, 5], [{ order: ORDER_TENIR, wait: 0, path: [] }], [0, -1], [k('cercle'), 40, 30]),
    );
    const w = e.world;
    for (let t = 0; t < 150; t++) e.step();
    expect(Math.abs(w.posX[0]! + 20)).toBeLessThan(0.3); // groupe TENIR
    expect(w.posX[1]!).toBeGreaterThan(-15); // le reste de l'armée marche
  });
});

describe('Ordres par groupe : trajet', () => {
  it('le groupe suit ses points de passage dans l’ordre, puis attaque normalement au bout', () => {
    const path = [-20, 25, 10, 25];
    const e = SimEngine.fromSetup(
      setup([k('cercle'), -20, -20, k('cercle'), -18, -20], [{ order: ORDER_MARCHE, wait: 0, path }], [0, 0], [k('cercle'), 40, -30]),
    );
    const w = e.world;
    expect(w.pathId[0]).not.toBe(NO_PATH);
    let near1 = Infinity;
    let near2 = Infinity;
    let near2Before1 = false;
    for (let t = 0; t < 30 * 90 && w.phase === 0; t++) {
      e.step();
      // Centre du groupe : les deux unités se suivent ; on suit la première.
      const x = w.posX[0]!;
      const y = w.posY[0]!;
      const d1 = Math.hypot(x - -21, y - 25); // décalage de l'unité : -1 par rapport au centre
      const d2 = Math.hypot(x - 9, y - 25);
      near1 = Math.min(near1, d1);
      if (d2 < 2.5 && near1 > 2.5) near2Before1 = true;
      near2 = Math.min(near2, d2);
    }
    expect(near1).toBeLessThan(2.5);
    expect(near2).toBeLessThan(2.5);
    expect(near2Before1).toBe(false);
    expect(w.phase).toBe(1); // puis l'ennemi est attaqué et battu
  });

  it('combat en route : le groupe frappe l’ennemi qui entre à portée, puis reprend sa route', () => {
    const path = [20, 0, 20, 30];
    const e = SimEngine.fromSetup(
      setup(
        [k('carre'), -20, 0, k('carre'), -20, 1, k('carre'), -20, -1],
        [{ order: ORDER_MARCHE, wait: 0, path }],
        [0, 0, 0],
        // Un Cercle sur la route, un autre loin (la bataille continue après le premier).
        [k('cercle'), 0, 2, k('cercle'), 45, 34],
      ),
    );
    const w = e.world;
    const roadEnemy = (): boolean => {
      for (let i = 0; i < w.count; i++) if (w.team[i] === 1 && Math.abs(w.posX[i]! - 0) < 3 && Math.abs(w.posY[i]! - 2) < 3) return true;
      return false;
    };
    let killedAt = -1;
    let reached = Infinity;
    for (let t = 0; t < 30 * 60 && w.phase === 0; t++) {
      e.step();
      if (killedAt < 0 && !roadEnemy()) killedAt = t;
      if (killedAt >= 0) {
        for (let i = 0; i < w.count; i++) if (w.team[i] === 0) reached = Math.min(reached, Math.hypot(w.posX[i]! - 20, w.posY[i]! - 30));
      }
    }
    expect(killedAt).toBeGreaterThan(0); // l'ennemi sur la route est tombé
    expect(reached).toBeLessThan(4); // et le groupe a rejoint la fin de son trajet ensuite
  });

  it('attente + trajet : immobile pendant l’attente, puis suit le trajet', () => {
    const e = SimEngine.fromSetup(setup([k('cercle'), -20, 0], [{ order: ORDER_MARCHE, wait: 1, path: [-20, 20] }], [0], [k('cercle'), 40, -30]));
    const w = e.world;
    for (let t = 0; t < 29; t++) e.step();
    expect(Math.abs(w.posY[MAGENTA]!)).toBeLessThan(1e-4);
    let near = Infinity;
    for (let t = 0; t < 30 * 15; t++) {
      e.step();
      near = Math.min(near, Math.hypot(w.posX[MAGENTA]! + 20, w.posY[MAGENTA]! - 20));
    }
    expect(near).toBeLessThan(2.5);
  });

  it('un trajet derrière un mur passe par la brèche, sans traverser le mur', () => {
    // Mur x 0-2, y -30 à 10 : seule brèche en haut. Point de passage derrière le mur.
    const rects: WallRect[] = [{ type: 'mur', x0: 0, y0: -30, x1: 2, y1: 10 }];
    const e = SimEngine.fromSetup(setup([k('losange'), -12, -20], [{ order: ORDER_MARCHE, wait: 0, path: [12, -20] }], [0], [k('cercle'), 45, 34], rects));
    const w = e.world;
    let maxY = -Infinity;
    let near = Infinity;
    let inside = 0;
    for (let t = 0; t < 30 * 30 && w.phase === 0; t++) {
      e.step();
      const x = w.posX[MAGENTA]!;
      const y = w.posY[MAGENTA]!;
      if (e.walls.solidFor(0, e.walls.cellAt(x, y))) inside++;
      maxY = Math.max(maxY, y);
      near = Math.min(near, Math.hypot(x - 12, y + 20));
    }
    expect(inside).toBe(0);
    expect(maxY).toBeGreaterThan(10); // passé par la brèche
    expect(near).toBeLessThan(2.5); // et arrivé au point de passage
  });
});

describe('Ordres par groupe : déterminisme', () => {
  it('même armée, mêmes ordres, même graine = même résultat', () => {
    const magenta: number[] = [];
    const ug: number[] = [];
    for (let i = 0; i < 60; i++) {
      magenta.push(k(i % 3 === 0 ? 'triangle' : 'cercle'), -30 + (i % 10) * 1.2, -15 + Math.floor(i / 10) * 1.2);
      ug.push(i < 20 ? 0 : i < 40 ? 1 : -1);
    }
    const cyan: number[] = [];
    for (let i = 0; i < 50; i++) cyan.push(k('cercle'), 25 + (i % 10) * 1.2, -5 + Math.floor(i / 10) * 1.2);
    const groups: GroupOrder[] = [
      { order: ORDER_MARCHE, wait: 3, path: [-10, 25, 20, 20] },
      { order: ORDER_MARCHE, wait: 0, path: [0, -30] },
    ];
    const run = (): number[] => {
      const e = SimEngine.fromSetup(setup(magenta, groups, ug, cyan));
      for (let t = 0; t < 30 * 40 && e.world.phase === 0; t++) e.step();
      const w = e.world;
      return [w.tick, w.count, w.phase, ...Array.from(w.posX.subarray(0, w.count)), ...Array.from(w.posY.subarray(0, w.count))];
    };
    expect(run()).toEqual(run());
  });

  it('sans groupe, rien ne change : chaque unité garde l’ordre de son armée', () => {
    const e = SimEngine.fromSetup(setup([k('cercle'), -20, 0, k('cercle'), -20, 2], [], [], [k('cercle'), 20, 0]));
    const w = e.world;
    for (let i = 0; i < w.count; i++) {
      expect(w.uOrder[i]).toBe(w.team[i] === 0 ? ORDER_MARCHE : ORDER_TENIR);
      expect(w.waitUntil[i]).toBe(0);
      expect(w.pathId[i]).toBe(NO_PATH);
    }
  });
});
