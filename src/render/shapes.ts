import type { ShapeId } from '../data/units.ts';

/**
 * Géométrie des 8 formes : prismes de rayon ~1 et de hauteur 1, pointe vers +x (avant).
 * Mis à l'échelle dans le shader par le rayon et la hauteur de src/data/units.ts.
 *
 * Sommets : x, y, z, nx, ny, nz, bord (0 = centre du dessus, 1 = contour du dessus, 2 = flanc).
 * Indices : d'abord le dessus (seul dessiné en vue 2D), puis les flancs.
 */
export interface ShapeMesh {
  readonly id: ShapeId;
  readonly vertices: Float32Array;
  readonly indices: Uint16Array;
  /** Nombre d'indices du dessus seul. */
  readonly capIndexCount: number;
  /** Contour 2D (sens trigonométrique), utile aux tests. */
  readonly outline: readonly (readonly [number, number])[];
}

export const VERTEX_FLOATS = 7;

function regular(sides: number, radius: number, phase: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < sides; i++) {
    const a = phase + (i / sides) * Math.PI * 2;
    pts.push([Math.cos(a) * radius, Math.sin(a) * radius]);
  }
  return pts;
}

interface ShapeOutline {
  readonly points: [number, number][];
  /** Point depuis lequel tout le contour est visible (éventail du dessus). */
  readonly center: [number, number];
}

/** Contours de chaque forme (création originale RIP2). */
function outlineOf(id: ShapeId): ShapeOutline {
  switch (id) {
    case 'cercle':
      return { points: regular(28, 1, 0), center: [0, 0] };
    case 'carre':
      return { points: regular(4, 1.18, Math.PI / 4), center: [0, 0] };
    case 'triangle':
      return { points: [[1.15, 0], [-0.65, 0.9], [-0.65, -0.9]], center: [0, 0] };
    case 'losange':
      return { points: [[1.25, 0], [0, 0.72], [-1.25, 0], [0, -0.72]], center: [0, 0] };
    case 'pentagone':
      return { points: regular(5, 1.05, 0), center: [0, 0] };
    case 'hexagone':
      return { points: regular(6, 1.05, Math.PI / 6), center: [0, 0] };
    case 'cerfVolant':
      // Large à l'avant, longue queue : distinct du losange symétrique.
      return { points: [[1.15, 0], [0.35, 0.8], [-1.25, 0], [0.35, -0.8]], center: [0.2, 0] };
    case 'chevron':
      // Pointe de flèche concave ; éventail depuis un point du noyau.
      return {
        points: [[1.1, 0], [-0.15, 0.95], [-0.75, 0.95], [0.25, 0], [-0.75, -0.95], [-0.15, -0.95]],
        center: [0.45, 0],
      };
  }
}

/** Contour 2D d'une forme (pointe vers +x), pour les icônes de l'interface. */
export function shapeOutline(id: ShapeId): readonly (readonly [number, number])[] {
  return outlineOf(id).points;
}

export function buildShapeMesh(id: ShapeId): ShapeMesh {
  const { points, center } = outlineOf(id);
  const n = points.length;
  const verts: number[] = [];
  const idx: number[] = [];
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, e: number): number => {
    verts.push(x, y, z, nx, ny, nz, e);
    return verts.length / VERTEX_FLOATS - 1;
  };

  // Dessus : éventail depuis le centre.
  const c = push(center[0], center[1], 1, 0, 0, 1, 0);
  const rim: number[] = [];
  for (const [x, y] of points) rim.push(push(x, y, 1, 0, 0, 1, 1));
  for (let i = 0; i < n; i++) idx.push(c, rim[i]!, rim[(i + 1) % n]!);
  const capIndexCount = idx.length;

  // Flancs : un quadrilatère par arête, normale sortante.
  for (let i = 0; i < n; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[(i + 1) % n]!;
    let nx = y1 - y0;
    let ny = -(x1 - x0);
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const a = push(x0, y0, 0, nx, ny, 0, 2);
    const b = push(x1, y1, 0, nx, ny, 0, 2);
    const t1 = push(x1, y1, 1, nx, ny, 0, 2);
    const t0 = push(x0, y0, 1, nx, ny, 0, 2);
    idx.push(a, b, t1, a, t1, t0);
  }

  return {
    id,
    vertices: new Float32Array(verts),
    indices: new Uint16Array(idx),
    capIndexCount,
    outline: points,
  };
}
