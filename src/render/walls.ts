// Terrain (murs, portes, bâtiments, rochers, rivières, ponts) : des blocs instanciés (un seul appel de dessin). Le plan (position, type) est fixe
// pour une bataille ; seuls les PV restants arrivent avec chaque instantané.
import { TEAM_COLORS, WALL_COLORS, hexToRgb01 } from '../data/colors.ts';
import { TERRAIN, TERRAIN_TYPES, WALL_TYPES } from '../data/terrain.ts';
import { H_WALL_COUNT, H_WALL_OFFSET } from '../sim/protocol.ts';
import type { WallCell } from '../sim/walls.ts';
import type { Camera } from './camera.ts';

const WALL_VS = `#version 300 es
layout(location = 0) in vec3 a_pos;     // cube : x, y dans [-0,5 ; 0,5], z dans [0 ; 1]
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec4 i_cell;    // x, y, demi-côté, type (1 mur, 2 porte, 3 bâtiment, 4 rocher, 5 eau, 6 pont)
layout(location = 3) in float i_hp;     // PV restants / PV max (0 = détruit)
uniform mat4 u_viewProj;
uniform float u_height;
uniform float u_heights[6];
out vec3 v_normal;
out float v_type;
out float v_hp;
out float v_top;
out vec2 v_local;
void main() {
  v_local = a_pos.xy;
  int t = clamp(int(i_cell.w + 0.5) - 1, 0, 5);
  float h = i_hp > 0.0 ? max(0.004, u_height * u_heights[t] * (0.45 + 0.55 * i_hp)) : 0.05;
  vec3 world = vec3(i_cell.xy + a_pos.xy * 2.0 * i_cell.z * 0.98, a_pos.z * h);
  v_normal = a_normal;
  v_type = i_cell.w;
  v_hp = i_hp;
  v_top = step(0.5, a_normal.z);
  gl_Position = u_viewProj * vec4(world, 1.0);
}
`;

const WALL_FS = `#version 300 es
precision mediump float;
in vec3 v_normal;
in float v_type;
in float v_hp;
in float v_top;
in vec2 v_local;
uniform vec3 u_colors[6];
uniform vec3 u_gravats;
uniform vec3 u_owner;
uniform float u_rim;
uniform vec3 u_lightDir;
out vec4 o_color;
void main() {
  int t = clamp(int(v_type + 0.5) - 1, 0, 5);
  vec3 base = u_colors[t];
  if (v_hp <= 0.0) { o_color = vec4(u_gravats, 1.0); return; }
  // Usure : plus sombre à mesure que le bloc perd ses PV.
  base *= 0.55 + 0.45 * v_hp;
  float d = max(dot(normalize(v_normal), u_lightDir), 0.0);
  vec3 col = base * (0.45 + 0.6 * d);
  // Liseré du propriétaire : murs et portes seulement.
  float rim = t == 0 ? 1.0 : (t == 1 ? 3.0 : 0.0);
  col = mix(col, u_owner, v_top * u_rim * rim);
  // Joints entre blocs (dessus) : on lit chaque bloc, donc les brèches. L'eau reste continue.
  float edge = max(abs(v_local.x), abs(v_local.y));
  float joint = t == 4 ? 0.0 : (t == 5 ? 0.35 : 1.0);
  col *= mix(1.0, 0.6, v_top * joint * smoothstep(0.38, 0.5, edge));
  o_color = vec4(col, 1.0);
}
`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader des murs invalide : ${gl.getShaderInfoLog(s) ?? ''}`);
  return s;
}

/** Cube : 6 faces, 4 sommets chacune (position + normale). */
function cube(): { vertices: Float32Array; indices: Uint16Array } {
  const v: number[] = [];
  const idx: number[] = [];
  const faces: [number[], number[], number[]][] = [
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
    [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ];
  for (const [n, u, w] of faces) {
    const base = v.length / 6;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const x = 0.5 * n[0]! + 0.5 * (a * u[0]! + b * w[0]!);
      const y = 0.5 * n[1]! + 0.5 * (a * u[1]! + b * w[1]!);
      const z = 0.5 + 0.5 * n[2]! + 0.5 * (a * u[2]! + b * w[2]!);
      v.push(x, y, z, n[0]!, n[1]!, n[2]!);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { vertices: new Float32Array(v), indices: new Uint16Array(idx) };
}

export class WallRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly cellBuffer: WebGLBuffer;
  private readonly hpBuffer: WebGLBuffer;
  private readonly indexCount: number;
  private readonly uViewProj: WebGLUniformLocation | null;
  private readonly uHeight: WebGLUniformLocation | null;
  private count = 0;
  private hp = new Float32Array(0);
  private hpDirty = false;
  /** 1 pour les blocs destructibles (murs, portes) : seuls comptés dans `integrity`. */
  private breakable = new Uint8Array(0);
  /** Fraction moyenne de PV des blocs (tests, interface). */
  integrity = 1;

  constructor(gl: WebGL2RenderingContext, lightDir: readonly number[]) {
    this.gl = gl;
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, WALL_VS));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, WALL_FS));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Programme des murs invalide : ${gl.getProgramInfoLog(p) ?? ''}`);
    this.prog = p;
    this.uViewProj = gl.getUniformLocation(p, 'u_viewProj');
    this.uHeight = gl.getUniformLocation(p, 'u_height');
    gl.useProgram(p);
    const cols = WALL_TYPES.flatMap((t) => [...hexToRgb01(WALL_COLORS[t])]);
    gl.uniform3fv(gl.getUniformLocation(p, 'u_colors'), cols);
    gl.uniform1fv(gl.getUniformLocation(p, 'u_heights'), [...WALL_COLORS.hauteurs]);
    gl.uniform3fv(gl.getUniformLocation(p, 'u_gravats'), hexToRgb01(WALL_COLORS.gravats));
    gl.uniform3fv(gl.getUniformLocation(p, 'u_owner'), hexToRgb01(TEAM_COLORS[1]));
    gl.uniform1f(gl.getUniformLocation(p, 'u_rim'), WALL_COLORS.lisere);
    gl.uniform3f(gl.getUniformLocation(p, 'u_lightDir'), lightDir[0]!, lightDir[1]!, lightDir[2]!);

    const mesh = cube();
    this.indexCount = mesh.indices.length;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const eb = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    this.cellBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cellBuffer);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
    gl.vertexAttribDivisor(2, 1);
    this.hpBuffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hpBuffer);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 4, 0);
    gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
  }

  /** Plan des murs de la bataille (ordre de wallCells, identique à celui de la simulation). */
  setLayout(cells: readonly WallCell[], owner: number): void {
    const gl = this.gl;
    this.count = cells.length;
    const data = new Float32Array(cells.length * 4);
    cells.forEach((c, i) => data.set([c.x, c.y, TERRAIN.case / 2, c.type], i * 4));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cellBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.hp = new Float32Array(cells.length).fill(1);
    this.breakable = Uint8Array.from(cells, (c) => (TERRAIN_TYPES[WALL_TYPES[c.type - 1] ?? 'roc'].destructible ? 1 : 0));
    this.hpDirty = true;
    this.integrity = 1;
    gl.useProgram(this.prog);
    gl.uniform3fv(gl.getUniformLocation(this.prog, 'u_owner'), hexToRgb01(TEAM_COLORS[owner === 0 ? 0 : 1]));
  }

  /** PV des blocs depuis un instantané du worker. */
  ingest(snapshot: Float32Array): void {
    const n = snapshot[H_WALL_COUNT]! | 0;
    if (n !== this.count || n === 0) return;
    const off = snapshot[H_WALL_OFFSET]! | 0;
    let sum = 0;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const v = snapshot[off + i]!;
      this.hp[i] = v;
      if (this.breakable[i] === 1) {
        sum += v;
        m++;
      }
    }
    this.integrity = m > 0 ? sum / m : 1;
    this.hpDirty = true;
  }

  render(camera: Camera): number {
    if (this.count === 0) return 0;
    const gl = this.gl;
    if (this.hpDirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.hpBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.hp, gl.DYNAMIC_DRAW);
      this.hpDirty = false;
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.uViewProj, false, camera.viewProj);
    gl.uniform1f(this.uHeight, camera.perspective ? WALL_COLORS.hauteur : 0.02);
    gl.bindVertexArray(this.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0, this.count);
    gl.bindVertexArray(null);
    return 1;
  }
}
