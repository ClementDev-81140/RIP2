import { describe, expect, it } from 'vitest';
import { DEMO_COMPOSITION, DEMO_RANKS } from '../src/data/battle.ts';
import { TEAM_COLORS, hexToRgb01 } from '../src/data/colors.ts';
import { UNITS } from '../src/data/units.ts';
import { Camera } from '../src/render/camera.ts';
import { VERTEX_FLOATS, buildShapeMesh } from '../src/render/shapes.ts';

describe('Données', () => {
  it('impose cyan pour le joueur et magenta pour l’ennemi', () => {
    expect(TEAM_COLORS[0]).toBe('#00E5FF');
    expect(TEAM_COLORS[1]).toBe('#FF2BD6');
    expect(hexToRgb01('#00E5FF')).toEqual([0, 229 / 255, 1]);
  });

  it('définit les 8 formes, une composition complète et un ordre de rangs complet', () => {
    expect(UNITS.map((u) => u.id)).toEqual([
      'cercle',
      'carre',
      'triangle',
      'losange',
      'pentagone',
      'hexagone',
      'cerfVolant',
      'chevron',
    ]);
    const total = Object.values(DEMO_COMPOSITION).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 6);
    expect([...DEMO_RANKS].sort()).toEqual(UNITS.map((u) => u.id).sort());
  });
});

describe('Géométrie des formes', () => {
  for (const def of UNITS) {
    it(`${def.nom} : maillage valide, dessus d'aire positive`, () => {
      const m = buildShapeMesh(def.id);
      const nv = m.vertices.length / VERTEX_FLOATS;
      expect(Number.isInteger(nv)).toBe(true);
      expect(m.indices.length % 3).toBe(0);
      expect(m.capIndexCount).toBeGreaterThan(0);
      expect(m.capIndexCount).toBeLessThan(m.indices.length);
      for (const i of m.indices) expect(i).toBeLessThan(nv);
      // Chaque triangle du dessus est orienté dans le sens trigonométrique (éventail valide,
      // y compris pour le chevron concave).
      for (let t = 0; t < m.capIndexCount; t += 3) {
        const p = (k: number): [number, number] => {
          const v = m.indices[t + k]! * VERTEX_FLOATS;
          return [m.vertices[v]!, m.vertices[v + 1]!];
        };
        const [a, b, c] = [p(0), p(1), p(2)];
        const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        expect(cross).toBeGreaterThan(0);
      }
    });
  }

  it('les formes ont des contours distincts', () => {
    const keys = new Set(UNITS.map((u) => JSON.stringify(buildShapeMesh(u.id).outline)));
    expect(keys.size).toBe(UNITS.length);
  });
});

describe('Caméra', () => {
  for (const mode of ['2d', '3d'] as const) {
    it(`${mode} : le centre de l'écran vise la cible et le zoom garde le point sous le curseur`, () => {
      const c = new Camera();
      c.setViewport(1280, 720);
      c.mode = mode;
      c.frame(-150, -80, 150, 80);
      c.update();
      const out = new Float64Array(2);
      expect(c.screenToGround(640, 360, out)).toBe(true);
      expect(out[0]).toBeCloseTo(c.targetX, 2);
      expect(out[1]).toBeCloseTo(c.targetY, 2);

      c.screenToGround(300, 500, out);
      const before: [number, number] = [out[0]!, out[1]!];
      c.zoomAt(1.7, 300, 500);
      c.update();
      c.screenToGround(300, 500, out);
      expect(out[0]).toBeCloseTo(before[0], 2);
      expect(out[1]).toBeCloseTo(before[1], 2);
    });

    it(`${mode} : glisser déplace le sol avec le curseur`, () => {
      const c = new Camera();
      c.setViewport(1000, 800);
      c.mode = mode;
      c.frame(-100, -100, 100, 100);
      c.update();
      const out = new Float64Array(2);
      c.screenToGround(400, 400, out);
      const grabbed: [number, number] = [out[0]!, out[1]!];
      c.dragGround(400, 400, 520, 330);
      c.update();
      c.screenToGround(520, 330, out);
      expect(out[0]).toBeCloseTo(grabbed[0], 2);
      expect(out[1]).toBeCloseTo(grabbed[1], 2);
    });
  }

  it('2D : le haut de l’écran correspond au haut de la carte (+y), la gauche à -x', () => {
    const c = new Camera();
    c.setViewport(800, 600);
    c.frame(-100, -100, 100, 100);
    c.update();
    const top = new Float64Array(2);
    const left = new Float64Array(2);
    c.screenToGround(400, 10, top);
    c.screenToGround(10, 300, left);
    expect(top[1]!).toBeGreaterThan(50);
    expect(left[0]!).toBeLessThan(-50);
  });
});
