// Outils partagés par les tests de simulation.
import { COMBAT } from '../src/data/combat.ts';
import { MAX_UNIT_RADIUS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { SimEngine } from '../src/sim/engine.ts';

/** Moteur vide où l'on place des unités à la main : [forme, équipe, x, y]. */
export function customEngine(units: readonly (readonly [ShapeId, number, number, number])[], half = 60): SimEngine {
  const e = new SimEngine(Math.max(2, units.length));
  const w = e.world;
  w.clear();
  w.setBounds(-half, -half, half, half);
  for (const [id, team, x, y] of units) w.add(kindIndex(id), team, x, y);
  e.grid.configure(w.minX, w.minY, w.maxX, w.maxY, 2 * MAX_UNIT_RADIUS);
  e.teamGrid.configure(w.minX, w.minY, w.maxX, w.maxY, COMBAT.caseCiblage, COMBAT.facteurGrossier);
  return e;
}

/** Empreinte (FNV-1a 32 bits) de l'état complet d'une bataille, au bit près. */
export function stateHash(e: SimEngine): number {
  const w = e.world;
  let h = 0x811c9dc5;
  const mix = (v: number): void => {
    h ^= v;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  const f = new Float32Array(1);
  const u = new Uint32Array(f.buffer);
  const addF = (v: number): void => {
    f[0] = v;
    mix(u[0]!);
  };
  mix(w.count);
  mix(w.tick);
  mix(w.phase);
  for (let i = 0; i < w.count; i++) {
    addF(w.posX[i]!);
    addF(w.posY[i]!);
    addF(w.velX[i]!);
    addF(w.velY[i]!);
    addF(w.hp[i]!);
    addF(w.cooldown[i]!);
    mix(w.target[i]! + 1);
    mix(w.kind[i]! | (w.team[i]! << 8) | (w.king[i]! << 16));
  }
  const p = e.projectiles;
  mix(p.count);
  for (let q = 0; q < p.count; q++) {
    addF(p.x[q]!);
    addF(p.y[q]!);
    addF(p.damage[q]!);
  }
  return h >>> 0;
}
