// Murs et portes (villes) : collisions, contournement, porte du propriétaire, siège.
import { describe, expect, it } from 'vitest';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { ORDER_MARCHE, ORDER_TENIR } from '../src/data/combat.ts';
import { TERRAIN, type WallRect } from '../src/data/terrain.ts';
import { UNITS, kindIndex } from '../src/data/units.ts';
import { enemyFormation } from '../src/prep/battle.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { H_WALL_COUNT, H_WALL_OFFSET, snapshotFloats } from '../src/sim/protocol.ts';
import { type BattleSetup, armyFromPlacements } from '../src/sim/setup.ts';
import { WALL_MUR, WALL_PORTE, wallCells } from '../src/sim/walls.ts';

const k = kindIndex;
const FIELD = { minX: -40, minY: -30, maxX: 40, maxY: 30 };

function setup(magenta: number[], cyan: number[], orders: [number, number], rects: readonly WallRect[], owner = 1): BattleSetup {
  return {
    seed: 11,
    maxTime: 0,
    field: FIELD,
    walls: { rects, owner },
    armies: [armyFromPlacements(magenta, orders[0], -1), armyFromPlacements(cyan, orders[1], -1)],
  };
}

/** Joue `seconds` et vérifie à chaque tick qu'aucune unité n'est dans un bloc debout qui lui barre la route. */
function play(e: SimEngine, seconds: number, onTick?: () => void): { insideSolid: number } {
  const w = e.world;
  const walls = e.walls;
  let insideSolid = 0;
  for (let t = 0; t < seconds * 30 && w.phase === 0; t++) {
    e.step();
    for (let i = 0; i < w.count; i++) {
      const c = walls.cellAt(w.posX[i]!, w.posY[i]!);
      if (walls.solidFor(w.team[i]!, c)) insideSolid++;
    }
    onTick?.();
  }
  return { insideSolid };
}

function hpOf(e: SimEngine, type: number): { hp: number; max: number } {
  const wl = e.walls;
  let hp = 0;
  let max = 0;
  for (const c of wl.list) {
    if (wl.type[c] !== type) continue;
    hp += wl.hp[c]!;
    max += wl.maxHp[c]!;
  }
  return { hp, max };
}

describe('Murs : données et plan', () => {
  it('découpe les rectangles en blocs, la porte posée sur le mur l’emporte', () => {
    const cells = wallCells(
      [
        { type: 'mur', x0: 0, y0: -10, x1: 2, y1: 10 },
        { type: 'porte', x0: 0, y0: -2, x1: 2, y1: 2 },
      ],
      FIELD.minX,
      FIELD.minY,
      FIELD.maxX,
      FIELD.maxY,
    );
    expect(cells.length).toBe(10);
    expect(cells.filter((c) => c.type === WALL_PORTE).length).toBe(2);
    expect(cells.every((c) => c.x === 1)).toBe(true);
  });

  it('niveau 10 : deux enceintes à porte, aucune unité ennemie posée dans un mur', () => {
    const lvl = CAMPAIGN[9]!;
    const murs = lvl.terrain!;
    expect(murs.filter((r) => r.type === 'porte').length).toBe(2);
    expect(murs.some((r) => r.y1 <= 0) && murs.some((r) => r.y0 >= 0)).toBe(true);
    const p = enemyFormation(lvl).toPlacements().placements;
    for (let i = 0; i < p.length; i += 3) {
      const r = UNITS[p[i]!]!.rayon;
      const x = p[i + 1]!;
      const y = p[i + 2]!;
      for (const w of murs) expect(x + r <= w.x0 || x - r >= w.x1 || y + r <= w.y0 || y - r >= w.y1).toBe(true);
    }
  });

  it('le niveau 10 est une ville : rempart et porte ; les PV des blocs partent dans l’instantané', () => {
    const lvl = CAMPAIGN[9]!;
    expect(lvl.terrain?.some((r) => r.type === 'porte')).toBe(true);
    const e = SimEngine.fromSetup(setup([k('cercle'), -30, 0], [k('cercle'), 30, 0], [ORDER_TENIR, ORDER_TENIR], lvl.terrain!));
    const n = e.walls.list.length;
    expect(n).toBeGreaterThan(20);
    const out = new Float32Array(snapshotFloats(e.world.capacity, n));
    e.pack(out, 1, 0, 0, 0);
    expect(out[H_WALL_COUNT]).toBe(n);
    const off = out[H_WALL_OFFSET]! | 0;
    for (let b = 0; b < n; b++) expect(out[off + b]).toBe(1);
  });
});

describe('Murs : navigation et collisions', () => {
  it('une unité contourne un mur par la brèche au lieu de le traverser', () => {
    // Mur de y = -30 à 10 : la seule brèche est en haut (y > 10). Pas de porte.
    const rects: WallRect[] = [{ type: 'mur', x0: 0, y0: -30, x1: 2, y1: 10 }];
    const e = SimEngine.fromSetup(setup([k('losange'), -12, -20], [k('cercle'), 12, -20], [ORDER_MARCHE, ORDER_TENIR], rects));
    let maxY = -Infinity;
    const { insideSolid } = play(e, 40, () => {
      if (e.world.count > 0 && e.world.team[0] === 0) maxY = Math.max(maxY, e.world.posY[0]!);
    });
    expect(insideSolid).toBe(0);
    expect(maxY).toBeGreaterThan(10); // passée par la brèche
    expect(e.world.alive[1]).toBe(0); // et la cible atteinte
    const m = hpOf(e, WALL_MUR);
    expect(m.hp).toBe(m.max); // sans abîmer le mur
  });

  it('les unités du propriétaire passent par leur porte, sans l’abîmer', () => {
    const rects: WallRect[] = [
      { type: 'mur', x0: 0, y0: -30, x1: 2, y1: 30 },
      { type: 'porte', x0: 0, y0: -4, x1: 2, y1: 4 },
    ];
    const e = SimEngine.fromSetup(setup([k('cercle'), -20, 0], [k('losange'), 12, 0], [ORDER_TENIR, ORDER_MARCHE], rects, 1));
    let minX = Infinity;
    play(e, 30, () => {
      for (let i = 0; i < e.world.count; i++) if (e.world.team[i] === 1) minX = Math.min(minX, e.world.posX[i]!);
    });
    expect(minX).toBeLessThan(0); // sortie par la porte
    const g = hpOf(e, WALL_PORTE);
    expect(g.hp).toBe(g.max);
  });

  it('les assaillants s’en prennent à la porte (moins de PV) plutôt qu’au rempart', () => {
    const rects: WallRect[] = [
      { type: 'mur', x0: 0, y0: -30, x1: 2, y1: 30 },
      { type: 'porte', x0: 0, y0: -4, x1: 2, y1: 4 },
    ];
    const magenta: number[] = [];
    for (let i = 0; i < 30; i++) magenta.push(k('cercle'), -10 - (i % 5), -6 + Math.floor(i / 5) * 2);
    const e = SimEngine.fromSetup(setup(magenta, [k('cercle'), 20, 0], [ORDER_MARCHE, ORDER_TENIR], rects));
    const { insideSolid } = play(e, 30);
    const g = hpOf(e, WALL_PORTE);
    const m = hpOf(e, WALL_MUR);
    expect(insideSolid).toBe(0);
    expect(g.hp).toBeLessThan(g.max);
    expect((g.max - g.hp) / g.max).toBeGreaterThan((m.max - m.hp) / m.max);
  });

  it('siège : un Pentagone bombarde le rempart à distance', () => {
    const rects: WallRect[] = [{ type: 'mur', x0: 0, y0: -30, x1: 2, y1: 30 }];
    const e = SimEngine.fromSetup(setup([k('pentagone'), -30, 0], [k('cercle'), 20, 0], [ORDER_MARCHE, ORDER_TENIR], rects));
    let closest = Infinity;
    play(e, 20, () => {
      closest = Math.min(closest, Math.abs(e.world.posX[0]! - 1));
    });
    const m = hpOf(e, WALL_MUR);
    expect(m.hp).toBeLessThan(m.max);
    expect(closest).toBeGreaterThan(TERRAIN.case * 3); // il ne vient pas au contact
  });

  it('un bloc détruit libère le passage (plus solide, PV à zéro)', () => {
    const rects: WallRect[] = [{ type: 'porte', x0: 0, y0: -2, x1: 2, y1: 2 }];
    const e = SimEngine.fromSetup(setup([k('cercle'), -20, 0], [k('cercle'), 20, 0], [ORDER_TENIR, ORDER_TENIR], rects));
    const c = e.walls.list[0]!;
    expect(e.walls.solidFor(0, c)).toBe(true);
    expect(e.walls.solidFor(1, c)).toBe(false); // porte ouverte pour son propriétaire
    e.walls.damage(c, 1e9, e.events);
    expect(e.walls.hp[c]).toBe(0);
    expect(e.walls.solidFor(0, c)).toBe(false);
  });
});
