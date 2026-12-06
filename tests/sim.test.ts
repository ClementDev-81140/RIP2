import { describe, expect, it } from 'vitest';
import { FIELD, SIM } from '../src/data/battle.ts';
import { COMBAT } from '../src/data/combat.ts';
import { TEAM_ENEMY, TEAM_PLAYER } from '../src/data/colors.ts';
import { KIND_COUNT, MAX_UNIT_RADIUS, UNITS } from '../src/data/units.ts';
import { FixedClock } from '../src/sim/clock.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { SpatialGrid } from '../src/sim/grid.ts';
import {
  H_COUNT,
  H_GENERATION,
  H_KIND_COUNTS,
  H_TEAM0,
  H_TEAM1,
  H_TICK,
  HEADER_FLOATS,
  INSTANCE_FLOATS,
  snapshotFloats,
} from '../src/sim/protocol.ts';
import { Rng } from '../src/sim/rng.ts';
import { demoComposition, demoSetup } from '../src/sim/setup.ts';
import { TeamGrid } from '../src/sim/teamgrid.ts';
import { World } from '../src/sim/world.ts';
import { customEngine } from './helpers.ts';


/** Égalité au bit près de deux tableaux flottants. */
function sameBits(a: Float32Array, b: Float32Array): boolean {
  const ua = new Uint32Array(a.buffer, a.byteOffset, a.length);
  const ub = new Uint32Array(b.buffer, b.byteOffset, b.length);
  if (ua.length !== ub.length) return false;
  for (let i = 0; i < ua.length; i++) if (ua[i] !== ub[i]) return false;
  return true;
}

function run(units: number, seed: number, ticks: number, gap: number = FIELD.ecartInitial): SimEngine {
  const e = SimEngine.fromSetup(demoSetup(units, seed, gap));
  for (let t = 0; t < ticks; t++) e.step();
  return e;
}

function teamMeanX(w: World, team: number): number {
  let s = 0;
  let n = 0;
  for (let i = 0; i < w.count; i++) {
    if (w.team[i] === team) {
      s += w.posX[i]!;
      n++;
    }
  }
  return s / n;
}

describe('Rng', () => {
  it('est déterministe et reste dans [0, 1)', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 10000; i++) {
      const x = a.next();
      expect(x).toBe(b.next());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('dépend de la graine', () => {
    expect(new Rng(1).nextU32()).not.toBe(new Rng(2).nextU32());
  });
});

describe('FixedClock', () => {
  it('produit 30 ticks par seconde quel que soit le découpage', () => {
    const c = new FixedClock(30, 100);
    let steps = 0;
    for (let i = 0; i < 60; i++) steps += c.advance(1000 / 60);
    expect(steps).toBe(30);
    const c2 = new FixedClock(30, 100);
    let s2 = 0;
    for (let i = 0; i < 7; i++) s2 += c2.advance(1000 / 7);
    expect(s2).toBe(30);
  });

  it('plafonne le rattrapage et compte les ticks abandonnés', () => {
    const c = new FixedClock(30, 4);
    expect(c.advance(1000)).toBe(4);
    expect(c.droppedSteps).toBe(26);
  });
});

describe('SpatialGrid', () => {
  it('trouve exactement les mêmes voisins qu’une recherche exhaustive', () => {
    const n = 3000;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const rng = new Rng(7);
    for (let i = 0; i < n; i++) {
      xs[i] = rng.range(-50, 50);
      ys[i] = rng.range(-30, 30);
    }
    const g = new SpatialGrid(n);
    g.configure(-50, -30, 50, 30, 2.2);
    g.build(xs, ys, n);
    const out = new Int32Array(n);
    for (let q = 0; q < 200; q++) {
      const x = rng.range(-50, 50);
      const y = rng.range(-30, 30);
      const r = rng.range(0.5, 6);
      const found = Array.from(out.subarray(0, g.queryRadius(xs, ys, x, y, r, out))).sort((a, b) => a - b);
      const brute: number[] = [];
      for (let i = 0; i < n; i++) {
        const dx = xs[i]! - x;
        const dy = ys[i]! - y;
        if (dx * dx + dy * dy < r * r) brute.push(i);
      }
      expect(found).toEqual(brute);
    }
  });

  it('range chaque case par index croissant (tri stable)', () => {
    const n = 500;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const rng = new Rng(3);
    for (let i = 0; i < n; i++) {
      xs[i] = rng.range(0, 10);
      ys[i] = rng.range(0, 10);
    }
    const g = new SpatialGrid(n);
    g.configure(0, 0, 10, 10, 2);
    g.build(xs, ys, n);
    const cells = g.cols * g.rows;
    expect(g.cellStart[cells]).toBe(n);
    for (let c = 0; c < cells; c++) {
      for (let k = g.cellStart[c]! + 1; k < g.cellStart[c + 1]!; k++) {
        expect(g.cellItems[k]!).toBeGreaterThan(g.cellItems[k - 1]!);
      }
    }
  });
});

describe('Bataille de démonstration', () => {
  it('compose les armées avec les 8 formes et le bon total', () => {
    const c = demoComposition(5000);
    expect(c.reduce((a, b) => a + b, 0)).toBe(5000);
    for (let k = 0; k < KIND_COUNT; k++) expect(c[k]!).toBeGreaterThan(0);
  });

  it('place magenta à gauche, cyan à droite, sans unité hors du champ', () => {
    const e = run(4000, SIM.defaultSeed, 0);
    const w = e.world;
    expect(w.count).toBe(4000);
    for (let i = 0; i < w.count; i++) {
      if (w.team[i] === TEAM_PLAYER) expect(w.posX[i]!).toBeLessThan(0);
      else expect(w.posX[i]!).toBeGreaterThan(0);
      expect(w.posX[i]!).toBeGreaterThan(w.minX);
      expect(w.posX[i]!).toBeLessThan(w.maxX);
      expect(w.posY[i]!).toBeGreaterThan(w.minY);
      expect(w.posY[i]!).toBeLessThan(w.maxY);
    }
  });

  it('les deux armées avancent l’une vers l’autre', () => {
    const e = SimEngine.fromSetup(demoSetup(2000, 5));
    const a0 = teamMeanX(e.world, TEAM_PLAYER);
    const b0 = teamMeanX(e.world, TEAM_ENEMY);
    for (let t = 0; t < 60; t++) e.step();
    expect(teamMeanX(e.world, TEAM_PLAYER)).toBeGreaterThan(a0 + 1);
    expect(teamMeanX(e.world, TEAM_ENEMY)).toBeLessThan(b0 - 1);
  });

  it('la cavalerie (vitesse 5) est plus rapide que l’infanterie (vitesse 3)', () => {
    // Deux unités magenta marchent vers un Cercle cyan lointain (pas encore à portée).
    const e = customEngine(
      [
        ['cercle', TEAM_PLAYER, -100, -20],
        ['losange', TEAM_PLAYER, -100, 20],
        ['cercle', TEAM_ENEMY, 100, 0],
      ],
      200,
    );
    const w = e.world;
    for (let t = 0; t < 90; t++) e.step();
    const vCercle = w.posX[0]! - -100;
    const vLosange = w.posX[1]! - -100;
    expect(vCercle).toBeGreaterThan(1);
    expect(vLosange / vCercle).toBeGreaterThan(1.4);
    expect(vLosange / vCercle).toBeLessThan(1.8);
  });
});

describe('Séparation', () => {
  it('écarte deux unités superposées jusqu’au contact', () => {
    // Deux alliés superposés (un ennemi lointain leur donne une direction) : ils s'écartent.
    const e = customEngine([
      ['cercle', TEAM_PLAYER, 0, 0],
      ['cercle', TEAM_PLAYER, 0.05, 0],
      ['cercle', TEAM_ENEMY, 50, 0],
    ]);
    const w = e.world;
    for (let t = 0; t < 30; t++) e.step();
    const d = Math.hypot(w.posX[0]! - w.posX[1]!, w.posY[0]! - w.posY[1]!);
    expect(d).toBeGreaterThan(2 * UNITS[0]!.rayon * 0.85);
  });

  it('réduit fortement les chevauchements dans une foule', () => {
    const e = run(3000, 11, 450); // 15 s : les fronts sont en contact
    const w = e.world;
    const out = new Int32Array(64);
    let deep = 0;
    for (let i = 0; i < w.count; i++) {
      const n = e.grid.queryRadius(w.posX, w.posY, w.posX[i]!, w.posY[i]!, 2 * MAX_UNIT_RADIUS, out);
      for (let k = 0; k < n; k++) {
        const j = out[k]!;
        if (j <= i) continue;
        const d = Math.hypot(w.posX[i]! - w.posX[j]!, w.posY[i]! - w.posY[j]!);
        if (d < 0.5 * (w.radius[i]! + w.radius[j]!)) deep++;
      }
    }
    // Moins de 1 % de paires interpénétrées à plus de moitié.
    expect(deep).toBeLessThan(w.count * 0.01);
  });

  it('une armée en contact ne traverse pas l’autre', () => {
    const e = run(2000, 9, 300, FIELD.ecartBanc);
    const w = e.world;
    expect(teamMeanX(w, TEAM_PLAYER)).toBeLessThan(teamMeanX(w, TEAM_ENEMY));
  });
});

describe('Déterminisme', () => {
  it('même graine = positions identiques au bit près', () => {
    const a = run(3000, 1234, 200).world;
    const b = run(3000, 1234, 200).world;
    expect(sameBits(a.posX, b.posX)).toBe(true);
    expect(sameBits(a.posY, b.posY)).toBe(true);
  });

  it('graine différente = bataille différente', () => {
    const a = run(1000, 1, 10).world;
    const b = run(1000, 2, 10).world;
    expect(sameBits(a.posX, b.posX)).toBe(false);
  });
});

describe('TeamGrid', () => {
  it('trouve le même ennemi vivant le plus proche qu’une recherche exhaustive', () => {
    const n = 4000;
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const hp = new Float32Array(n);
    const team = new Uint8Array(n);
    const rng = new Rng(21);
    for (let i = 0; i < n; i++) {
      xs[i] = rng.range(-60, 60);
      ys[i] = rng.range(-40, 40);
      team[i] = i % 2;
      hp[i] = rng.next() < 0.1 ? 0 : 10; // 10 % de morts, ignorés
    }
    const g = new TeamGrid(n);
    g.configure(-60, -40, 60, 40, COMBAT.caseCiblage, COMBAT.facteurGrossier);
    g.build(xs, ys, team, n);
    for (let q = 0; q < 300; q++) {
      const x = rng.range(-60, 60);
      const y = rng.range(-40, 40);
      const t = q % 2;
      const r = rng.range(2, 20);
      const got = g.nearest(t, x, y, r, xs, ys, hp);
      let best = -1;
      let bestD = r * r;
      for (let i = 0; i < n; i++) {
        if (team[i] !== t || hp[i]! <= 0) continue;
        const d = (xs[i]! - x) ** 2 + (ys[i]! - y) ** 2;
        if (d < bestD || (d === bestD && best >= 0 && i < best)) {
          bestD = d;
          best = i;
        }
      }
      expect(got).toBe(best);
    }
  });
});

describe('Instantané', () => {
  it('regroupe les instances par forme avec un en-tête cohérent', () => {
    const units = 1500;
    const e = run(units, 77, 5);
    const out = new Float32Array(snapshotFloats(units));
    e.pack(out, 1.5, 5, 0, 3);
    expect(out[H_COUNT]).toBe(units);
    expect(out[H_TICK]).toBe(5);
    expect(out[H_GENERATION]).toBe(3);
    expect(out[H_TEAM0]! + out[H_TEAM1]!).toBe(units);
    let sum = 0;
    const counts = new Int32Array(KIND_COUNT);
    for (let i = 0; i < units; i++) counts[e.world.kind[i]!]!++;
    for (let k = 0; k < KIND_COUNT; k++) {
      expect(out[H_KIND_COUNTS + k]).toBe(counts[k]);
      sum += counts[k]!;
    }
    expect(sum).toBe(units);
    // Chaque instance porte une équipe valide et une position du champ.
    for (let s = 0; s < units; s++) {
      const o = HEADER_FLOATS + s * INSTANCE_FLOATS;
      expect([0, 1]).toContain(out[o + 5]); // pas de Roi dans la démonstration
      expect(Number.isFinite(out[o + 4]!)).toBe(true);
      expect(out[o + 2]!).toBeGreaterThanOrEqual(e.world.minX);
      expect(out[o + 2]!).toBeLessThanOrEqual(e.world.maxX);
    }
  });
});
